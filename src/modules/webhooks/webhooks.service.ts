import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import { User, UserDocument } from '../users/schemas/user.schema';
import { MessagesService } from '../messages/messages.service';
import { MessageStatus } from '../messages/schemas/message.schema';
import { ChatbotService } from '../chatbot/chatbot.service';
import { ContactsService } from '../contacts/contacts.service';

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    private contactsService: ContactsService,
    private messagesService: MessagesService,
    private configService: ConfigService,
    private chatbotService: ChatbotService,
  ) {}

  verifyWebhook(mode: string, token: string, challenge: string): string | null {
    const verifyToken = this.configService.get<string>(
      'meta.webhookVerifyToken',
    );
    if (mode === 'subscribe' && token === verifyToken) {
      return challenge;
    }
    return null;
  }

  async handleWebhook(body: Record<string, unknown>): Promise<void> {
    if (body.object !== 'whatsapp_business_account') return;

    const entries = body.entry as unknown[] | undefined;
    for (const entry of entries ?? []) {
      const entryObj = entry as { changes?: unknown[] };
      for (const change of entryObj.changes ?? []) {
        const changeObj = change as {
          field?: string;
          value?: Record<string, unknown>;
        };
        const field = changeObj.field;
        const value = changeObj.value;
        if (!value) continue;

        const metadata = value.metadata as
          | { phone_number_id?: string }
          | undefined;
        const phoneNumberId = metadata?.phone_number_id;
        const user = phoneNumberId
          ? await this.userModel.findOne({ metaPhoneNumberId: phoneNumberId })
          : null;

        switch (field) {
          case 'messages':
            if (!user) continue;
            await this.handleMessagesValue(user, value);
            break;
          case 'history':
            if (!user) {
              this.logger.warn(`history webhook: unknown phone ${phoneNumberId}`);
              continue;
            }
            await this.handleHistoryWebhook(user, value);
            break;
          case 'smb_app_state_sync':
            if (!user) {
              this.logger.warn(
                `smb_app_state_sync: unknown phone ${phoneNumberId}`,
              );
              continue;
            }
            await this.handleSmbAppStateSync(user, value);
            break;
          case 'smb_message_echoes':
            if (!user) {
              this.logger.warn(
                `smb_message_echoes: unknown phone ${phoneNumberId}`,
              );
              continue;
            }
            await this.handleSmbMessageEchoes(user, value);
            break;
          default:
            if (
              !field &&
              (value.messages !== undefined || value.statuses !== undefined)
            ) {
              if (!phoneNumberId || !user) continue;
              await this.handleMessagesValue(user, value);
            }
            break;
        }
      }
    }
  }

  private async handleMessagesValue(
    user: UserDocument,
    value: Record<string, unknown>,
  ) {
    const messages = value.messages as unknown[] | undefined;
    for (const message of messages ?? []) {
      await this.handleIncomingMessage(user, message);
    }

    const statuses = value.statuses as unknown[] | undefined;
    for (const status of statuses ?? []) {
      await this.handleStatusUpdate(status);
    }
  }

  private async handleHistoryWebhook(
    user: UserDocument,
    value: Record<string, unknown>,
  ) {
    const history = value.history as unknown[] | undefined;
    const flat: unknown[] = [];
    const collect = (chunk: unknown) => {
      if (!chunk || typeof chunk !== 'object') return;
      const o = chunk as Record<string, unknown>;
      if (Array.isArray(o.messages)) {
        for (const m of o.messages) flat.push(m);
      }
      if (Array.isArray(o.history)) {
        for (const h of o.history) collect(h);
      }
    };
    for (const h of history ?? []) collect(h);

    this.logger.log(
      `history webhook user=${user._id.toString()} chunks=${history?.length ?? 0} messages=${flat.length}`,
    );

    for (const message of flat) {
      await this.handleIncomingMessage(user, message, {
        skipChatbot: true,
        metadata: { source: 'history_sync' },
      });
    }
  }

  private async handleSmbAppStateSync(
    user: UserDocument,
    value: Record<string, unknown>,
  ) {
    // Meta delivers contacts from the WA Business App in state_sync chunks.
    // Each chunk may contain a contacts array with { wa_id, profile: { name } }.
    const sync = value.state_sync as unknown[] | undefined;
    this.logger.log(
      `smb_app_state_sync user=${user._id.toString()} chunks=${sync?.length ?? 0}`,
    );

    const normalized: Array<{ phone: string; name: string | null }> = [];
    for (const chunk of sync ?? []) {
      const c = chunk as { contacts?: unknown[] };
      for (const item of c.contacts ?? []) {
        const contact = item as {
          wa_id?: string;
          profile?: { name?: string };
        };
        const phone = contact.wa_id?.trim();
        if (!phone) continue;
        normalized.push({ phone, name: contact.profile?.name?.trim() || null });
      }
    }

    const { imported, skipped } =
      await this.contactsService.upsertFromCoexistenceSync(
        user._id.toString(),
        normalized,
      );

    this.logger.log(
      `smb_app_state_sync contacts upserted=${imported} skipped=${skipped} user=${user._id.toString()}`,
    );
  }

  private async handleSmbMessageEchoes(
    user: UserDocument,
    value: Record<string, unknown>,
  ) {
    const echoes = value.message_echoes as unknown[] | undefined;
    for (const echo of echoes ?? []) {
      const msg = echo as {
        id?: string;
        to?: string;
        type?: string;
        text?: { body?: string };
      };
      const to = msg.to ?? '';
      const metaMessageId = msg.id ?? '';
      let text = '';
      if (msg.type === 'text') {
        text = msg.text?.body ?? '';
      } else {
        text = `[${msg.type ?? 'unknown'}]`;
      }
      if (to && metaMessageId) {
        await this.messagesService.saveBusinessAppEcho(
          user._id.toString(),
          to,
          text,
          metaMessageId,
        );
      }
    }
  }

  private async handleIncomingMessage(
    user: UserDocument,
    message: unknown,
    options?: { skipChatbot?: boolean; metadata?: Record<string, unknown> },
  ) {
    const msg = message as {
      from?: string;
      id?: string;
      type?: string;
      text?: { body?: string };
    };
    const from = msg.from ?? '';
    const metaMessageId = msg.id ?? '';
    let text = '';

    if (msg.type === 'text') {
      text = msg.text?.body ?? '';
    } else {
      text = `[${msg.type ?? 'unknown'} received]`;
    }

    const saved = await this.messagesService.saveInbound(
      user._id.toString(),
      from,
      text,
      metaMessageId,
      options?.metadata ? { metadata: options.metadata } : undefined,
    );

    if (options?.skipChatbot) return;
    if (msg.type === 'text' && text && saved) {
      await this.chatbotService.processIncomingMessage(
        user._id.toString(),
        from,
        text,
      );
    }
  }

  private async handleStatusUpdate(status: unknown) {
    const st = status as { id?: string; status?: string };
    const statusMap: Record<string, MessageStatus> = {
      sent: MessageStatus.SENT,
      delivered: MessageStatus.DELIVERED,
      read: MessageStatus.READ,
      failed: MessageStatus.FAILED,
    };

    const mappedStatus = st.status ? statusMap[st.status] : undefined;
    if (mappedStatus && st.id) {
      await this.messagesService.updateStatus(st.id, mappedStatus);
    }
  }
}
