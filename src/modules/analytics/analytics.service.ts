import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  Message,
  MessageDocument,
  MessageDirection,
  MessageStatus,
} from '../messages/schemas/message.schema';
import { Contact, ContactDocument } from '../contacts/schemas/contact.schema';
import {
  Broadcast,
  BroadcastDocument,
} from '../broadcasts/schemas/broadcast.schema';

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectModel(Message.name) private messageModel: Model<MessageDocument>,
    @InjectModel(Contact.name) private contactModel: Model<ContactDocument>,
    @InjectModel(Broadcast.name)
    private broadcastModel: Model<BroadcastDocument>,
  ) {}

  async getDashboardStats(userId: string) {
    const uid = new Types.ObjectId(userId);
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const [
      totalContacts,
      totalMessages,
      messagesSentThisMonth,
      messagesReceivedThisMonth,
      totalBroadcasts,
      deliveryRate,
      readRate,
    ] = await Promise.all([
      this.contactModel.countDocuments({ userId: uid }),
      this.messageModel.countDocuments({ userId: uid }),
      this.messageModel.countDocuments({
        userId: uid,
        direction: MessageDirection.OUTBOUND,
        createdAt: { $gte: startOfMonth },
      }),
      this.messageModel.countDocuments({
        userId: uid,
        direction: MessageDirection.INBOUND,
        createdAt: { $gte: startOfMonth },
      }),
      this.broadcastModel.countDocuments({ userId: uid }),
      this.getDeliveryRate(uid),
      this.getReadRate(uid),
    ]);

    return {
      totalContacts,
      totalMessages,
      messagesSentThisMonth,
      messagesReceivedThisMonth,
      totalBroadcasts,
      deliveryRate,
      readRate,
    };
  }

  async getMessageChart(userId: string, days = 7) {
    const uid = new Types.ObjectId(userId);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const result = await this.messageModel.aggregate([
      {
        $match: {
          userId: uid,
          createdAt: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: {
            date: {
              $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
            },
            direction: '$direction',
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.date': 1 } },
    ]);

    return result;
  }

  async getTopContacts(userId: string, limit = 10) {
    return this.messageModel.aggregate([
      {
        $match: {
          userId: new Types.ObjectId(userId),
          direction: MessageDirection.INBOUND,
        },
      },
      {
        $group: {
          _id: '$from',
          messageCount: { $sum: 1 },
          lastMessage: { $max: '$createdAt' },
        },
      },
      { $sort: { messageCount: -1 } },
      { $limit: limit },
    ]);
  }

  async getBroadcastStats(userId: string) {
    return this.broadcastModel.aggregate([
      { $match: { userId: new Types.ObjectId(userId) } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalSent: { $sum: '$sent' },
          totalDelivered: { $sum: '$delivered' },
          totalRead: { $sum: '$read' },
          totalFailed: { $sum: '$failed' },
        },
      },
    ]);
  }

  private async getDeliveryRate(uid: Types.ObjectId): Promise<number> {
    const [sent, delivered] = await Promise.all([
      this.messageModel.countDocuments({
        userId: uid,
        direction: MessageDirection.OUTBOUND,
      }),
      this.messageModel.countDocuments({
        userId: uid,
        direction: MessageDirection.OUTBOUND,
        status: { $in: [MessageStatus.DELIVERED, MessageStatus.READ] },
      }),
    ]);
    return sent > 0 ? Math.round((delivered / sent) * 100) : 0;
  }

  private async getReadRate(uid: Types.ObjectId): Promise<number> {
    const [sent, read] = await Promise.all([
      this.messageModel.countDocuments({
        userId: uid,
        direction: MessageDirection.OUTBOUND,
      }),
      this.messageModel.countDocuments({
        userId: uid,
        direction: MessageDirection.OUTBOUND,
        status: MessageStatus.READ,
      }),
    ]);
    return sent > 0 ? Math.round((read / sent) * 100) : 0;
  }
}
