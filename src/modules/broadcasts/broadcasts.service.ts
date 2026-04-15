import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { InjectQueue } from '@nestjs/bull';
import { Model, Types } from 'mongoose';
import type { Queue } from 'bull';
import {
  Broadcast,
  BroadcastDocument,
  BroadcastStatus,
} from './schemas/broadcast.schema';

export class CreateBroadcastDto {
  name: string;
  targetTag?: string;
  targetPhones?: string[];
  templateName?: string;
  templateLanguage?: string;
  templateComponents?: unknown[];
  textMessage?: string;
  scheduledAt?: Date;
}

@Injectable()
export class BroadcastsService {
  constructor(
    @InjectModel(Broadcast.name)
    private broadcastModel: Model<BroadcastDocument>,
    @InjectQueue('broadcasts') private broadcastQueue: Queue,
  ) {}

  async create(userId: string, dto: CreateBroadcastDto) {
    if (!dto.templateName && !dto.textMessage) {
      throw new BadRequestException(
        'Either templateName or textMessage is required',
      );
    }
    if (
      !dto.targetTag &&
      (!dto.targetPhones || dto.targetPhones.length === 0)
    ) {
      throw new BadRequestException(
        'Either targetTag or targetPhones is required',
      );
    }

    const broadcast = await this.broadcastModel.create({
      userId: new Types.ObjectId(userId),
      ...dto,
      status: dto.scheduledAt
        ? BroadcastStatus.SCHEDULED
        : BroadcastStatus.DRAFT,
    });

    if (dto.scheduledAt) {
      const delay = new Date(dto.scheduledAt).getTime() - Date.now();
      await this.broadcastQueue.add(
        'send-broadcast',
        { broadcastId: broadcast._id.toString(), userId },
        { delay: Math.max(delay, 0) },
      );
    }

    return broadcast;
  }

  async send(userId: string, broadcastId: string) {
    const broadcast = await this.findOne(userId, broadcastId);
    if (broadcast.status === BroadcastStatus.RUNNING) {
      throw new BadRequestException('Broadcast is already running');
    }
    if (broadcast.status === BroadcastStatus.COMPLETED) {
      throw new BadRequestException('Broadcast already completed');
    }

    await this.broadcastQueue.add('send-broadcast', {
      broadcastId,
      userId,
    });

    return { message: 'Broadcast queued successfully' };
  }

  async findAll(userId: string) {
    return this.broadcastModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .exec();
  }

  async findOne(userId: string, broadcastId: string) {
    const broadcast = await this.broadcastModel.findOne({
      _id: new Types.ObjectId(broadcastId),
      userId: new Types.ObjectId(userId),
    });
    if (!broadcast) throw new NotFoundException('Broadcast not found');
    return broadcast;
  }

  async cancel(userId: string, broadcastId: string) {
    const broadcast = await this.findOne(userId, broadcastId);
    if (broadcast.status === BroadcastStatus.COMPLETED) {
      throw new BadRequestException('Cannot cancel a completed broadcast');
    }
    const updated = await this.broadcastModel.findByIdAndUpdate(
      broadcastId,
      { status: BroadcastStatus.CANCELLED },
      { new: true },
    );
    if (!updated) throw new NotFoundException('Broadcast not found');
    return updated;
  }

  async delete(userId: string, broadcastId: string) {
    await this.findOne(userId, broadcastId);
    await this.broadcastModel.findByIdAndDelete(broadcastId);
    return { message: 'Broadcast deleted' };
  }
}
