import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type BroadcastDocument = Broadcast & Document;

export enum BroadcastStatus {
  DRAFT = 'draft',
  SCHEDULED = 'scheduled',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

@Schema({ timestamps: true })
export class Broadcast {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({
    default: BroadcastStatus.DRAFT,
    enum: Object.values(BroadcastStatus),
  })
  status: BroadcastStatus;

  @Prop({ default: null })
  targetTag: string;

  @Prop({ type: [String], default: [] })
  targetPhones: string[];

  @Prop({ default: null })
  templateName: string;

  @Prop({ default: 'en_US' })
  templateLanguage: string;

  @Prop({ type: [Object], default: [] })
  templateComponents: unknown[];

  @Prop({ default: null })
  textMessage: string;

  @Prop({ default: null })
  scheduledAt: Date;

  @Prop({ default: 0 })
  totalRecipients: number;

  @Prop({ default: 0 })
  sent: number;

  @Prop({ default: 0 })
  delivered: number;

  @Prop({ default: 0 })
  read: number;

  @Prop({ default: 0 })
  failed: number;

  @Prop({ default: null })
  completedAt: Date;

  @Prop({ default: null })
  errorMessage: string;
}

export const BroadcastSchema = SchemaFactory.createForClass(Broadcast);
