import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type MessageDocument = Message & Document;

export enum MessageStatus {
  PENDING = 'pending',
  SENT = 'sent',
  DELIVERED = 'delivered',
  READ = 'read',
  FAILED = 'failed',
}

export enum MessageType {
  TEXT = 'text',
  TEMPLATE = 'template',
  IMAGE = 'image',
  DOCUMENT = 'document',
}

export enum MessageDirection {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
}

@Schema({ timestamps: true })
export class Message {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  /** Outbound: recipient; inbound: null or business number */
  @Prop({ type: String, default: null })
  to: string | null;

  @Prop({ default: null })
  from: string;

  @Prop({ default: MessageType.TEXT, enum: Object.values(MessageType) })
  type: MessageType;

  @Prop({
    default: MessageDirection.OUTBOUND,
    enum: Object.values(MessageDirection),
  })
  direction: MessageDirection;

  @Prop({ default: null })
  text: string;

  @Prop({ type: Object, default: null })
  template: {
    name: string;
    language: string;
    components: unknown[];
  };

  @Prop({ default: MessageStatus.PENDING, enum: Object.values(MessageStatus) })
  status: MessageStatus;

  @Prop({ default: null })
  metaMessageId: string;

  @Prop({ default: null })
  errorMessage: string;

  @Prop({ type: Object, default: null })
  metadata: Record<string, unknown>;
}

export const MessageSchema = SchemaFactory.createForClass(Message);
MessageSchema.index({ userId: 1, to: 1 });
MessageSchema.index({ userId: 1, createdAt: -1 });
