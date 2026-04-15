import { Process, Processor } from '@nestjs/bull';
import type { Job } from 'bull';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  Broadcast,
  BroadcastDocument,
  BroadcastStatus,
} from './schemas/broadcast.schema';
import { MessagesService } from '../messages/messages.service';
import { ContactsService } from '../contacts/contacts.service';

@Processor('broadcasts')
export class BroadcastsProcessor {
  constructor(
    @InjectModel(Broadcast.name)
    private broadcastModel: Model<BroadcastDocument>,
    private messagesService: MessagesService,
    private contactsService: ContactsService,
  ) {}

  @Process('send-broadcast')
  async handleBroadcast(job: Job<{ broadcastId: string; userId: string }>) {
    const { broadcastId, userId } = job.data;

    const broadcast = await this.broadcastModel.findById(broadcastId);
    if (!broadcast) return;

    await this.broadcastModel.findByIdAndUpdate(broadcastId, {
      status: BroadcastStatus.RUNNING,
    });

    let phones: string[] = [];
    if (broadcast.targetTag) {
      const contacts = await this.contactsService.getByTag(
        userId,
        broadcast.targetTag,
      );
      phones = contacts.map((c) => c.phone);
    } else {
      phones = broadcast.targetPhones;
    }

    await this.broadcastModel.findByIdAndUpdate(broadcastId, {
      totalRecipients: phones.length,
    });

    let sent = 0;
    let failed = 0;
    const total = phones.length || 1;

    for (const phone of phones) {
      try {
        await this.delay(1000);

        if (broadcast.templateName) {
          await this.messagesService.sendTemplate(
            userId,
            phone,
            broadcast.templateName,
            broadcast.templateLanguage,
            broadcast.templateComponents ?? [],
          );
        } else if (broadcast.textMessage) {
          await this.messagesService.sendText(
            userId,
            phone,
            broadcast.textMessage,
          );
        }

        sent++;
        await this.broadcastModel.findByIdAndUpdate(broadcastId, {
          $inc: { sent: 1 },
        });

        await job.progress(Math.round((sent / total) * 100));
      } catch {
        failed++;
        await this.broadcastModel.findByIdAndUpdate(broadcastId, {
          $inc: { failed: 1 },
        });
      }
    }

    await this.broadcastModel.findByIdAndUpdate(broadcastId, {
      status: BroadcastStatus.COMPLETED,
      completedAt: new Date(),
    });
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
