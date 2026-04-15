import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  Message,
  MessageDocument,
  MessageStatus,
  MessageType,
  MessageDirection,
} from './schemas/message.schema';
import { UsersService } from '../users/users.service';
import type { UserDocument } from '../users/schemas/user.schema';

@Injectable()
export class MessagesService {
  private readonly baseUrl: string;
  private readonly apiVersion: string;

  constructor(
    @InjectModel(Message.name) private messageModel: Model<MessageDocument>,
    private configService: ConfigService,
    private usersService: UsersService,
  ) {
    this.baseUrl =
      configService.get<string>('meta.baseUrl') ?? 'https://graph.facebook.com';
    this.apiVersion = configService.get<string>('meta.apiVersion') ?? 'v19.0';
  }

  async sendText(userId: string, to: string, text: string) {
    const user = await this.usersService.findByIdWithToken(userId);
    if (!user) throw new NotFoundException('User not found');
    this.checkConnected(user);
    this.checkMessageLimit(user);

    const messageRecord = await this.messageModel.create({
      userId: new Types.ObjectId(userId),
      to,
      type: MessageType.TEXT,
      direction: MessageDirection.OUTBOUND,
      text,
      status: MessageStatus.PENDING,
    });

    try {
      const res = await axios.post(
        `${this.baseUrl}/${this.apiVersion}/${user.metaPhoneNumberId}/messages`,
        {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to,
          type: 'text',
          text: { body: text },
        },
        {
          headers: {
            Authorization: `Bearer ${user.metaAccessToken}`,
            'Content-Type': 'application/json',
          },
        },
      );

      const metaMessageId = res.data?.messages?.[0]?.id;
      await this.messageModel.findByIdAndUpdate(messageRecord._id, {
        status: MessageStatus.SENT,
        metaMessageId,
      });

      await this.usersService.incrementMessageCount(userId);

      return { success: true, messageId: metaMessageId };
    } catch (error) {
      const errMsg = axios.isAxiosError(error)
        ? (error.response?.data as { error?: { message?: string } })?.error
            ?.message
        : undefined;
      await this.messageModel.findByIdAndUpdate(messageRecord._id, {
        status: MessageStatus.FAILED,
        errorMessage: errMsg || 'Send failed',
      });
      throw new BadRequestException(errMsg || 'Failed to send message');
    }
  }

  async sendTemplate(
    userId: string,
    to: string,
    templateName: string,
    languageCode: string,
    components: unknown[] = [],
  ) {
    const user = await this.usersService.findByIdWithToken(userId);
    if (!user) throw new NotFoundException('User not found');
    this.checkConnected(user);
    this.checkMessageLimit(user);

    const messageRecord = await this.messageModel.create({
      userId: new Types.ObjectId(userId),
      to,
      type: MessageType.TEMPLATE,
      direction: MessageDirection.OUTBOUND,
      template: { name: templateName, language: languageCode, components },
      status: MessageStatus.PENDING,
    });

    try {
      const res = await axios.post(
        `${this.baseUrl}/${this.apiVersion}/${user.metaPhoneNumberId}/messages`,
        {
          messaging_product: 'whatsapp',
          to,
          type: 'template',
          template: {
            name: templateName,
            language: { code: languageCode },
            components,
          },
        },
        {
          headers: {
            Authorization: `Bearer ${user.metaAccessToken}`,
            'Content-Type': 'application/json',
          },
        },
      );

      const metaMessageId = res.data?.messages?.[0]?.id;
      await this.messageModel.findByIdAndUpdate(messageRecord._id, {
        status: MessageStatus.SENT,
        metaMessageId,
      });

      await this.usersService.incrementMessageCount(userId);

      return { success: true, messageId: metaMessageId };
    } catch (error) {
      const errMsg = axios.isAxiosError(error)
        ? (error.response?.data as { error?: { message?: string } })?.error
            ?.message
        : undefined;
      await this.messageModel.findByIdAndUpdate(messageRecord._id, {
        status: MessageStatus.FAILED,
        errorMessage: errMsg || 'Send failed',
      });
      throw new BadRequestException(errMsg || 'Failed to send template');
    }
  }

  async updateStatus(metaMessageId: string, status: MessageStatus) {
    await this.messageModel.findOneAndUpdate(
      { metaMessageId },
      { $set: { status } },
    );
  }

  async saveInbound(
    userId: string,
    from: string,
    text: string,
    metaMessageId: string,
    options?: { metadata?: Record<string, unknown> },
  ) {
    if (metaMessageId) {
      const dup = await this.messageModel
        .findOne({ metaMessageId })
        .lean()
        .exec();
      if (dup) return null;
    }
    return this.messageModel.create({
      userId: new Types.ObjectId(userId),
      to: null,
      from,
      type: MessageType.TEXT,
      direction: MessageDirection.INBOUND,
      text,
      metaMessageId,
      status: MessageStatus.DELIVERED,
      metadata: options?.metadata ?? null,
    });
  }

  /** Message sent from WhatsApp Business App (coexistence echo), not the Cloud API send endpoint. */
  async saveBusinessAppEcho(
    userId: string,
    to: string,
    text: string,
    metaMessageId: string,
  ) {
    if (metaMessageId) {
      const dup = await this.messageModel
        .findOne({ metaMessageId })
        .lean()
        .exec();
      if (dup) return null;
    }
    return this.messageModel.create({
      userId: new Types.ObjectId(userId),
      to,
      from: null,
      type: MessageType.TEXT,
      direction: MessageDirection.OUTBOUND,
      text,
      metaMessageId,
      status: MessageStatus.DELIVERED,
      metadata: { source: 'smb_message_echo' },
    });
  }

  async getConversation(userId: string, phone: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const messages = await this.messageModel
      .find({
        userId: new Types.ObjectId(userId),
        $or: [{ to: phone }, { from: phone }],
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .exec();

    return messages.reverse();
  }

  async getConversations(userId: string) {
    const conversations = await this.messageModel.aggregate([
      { $match: { userId: new Types.ObjectId(userId) } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: { $ifNull: ['$from', '$to'] },
          lastMessage: { $first: '$$ROOT' },
          unreadCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$direction', 'inbound'] },
                    { $ne: ['$status', 'read'] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
      { $sort: { 'lastMessage.createdAt': -1 } },
    ]);
    return conversations;
  }

  private checkConnected(user: UserDocument) {
    if (!user.isWhatsappConnected) {
      throw new ForbiddenException(
        'WhatsApp not connected. Please connect first.',
      );
    }
  }

  private checkMessageLimit(user: UserDocument) {
    if (user.messagesUsedThisMonth >= user.messagesLimit) {
      throw new ForbiddenException(
        'Monthly message limit reached. Please upgrade your plan.',
      );
    }
  }
}
