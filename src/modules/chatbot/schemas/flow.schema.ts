import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type FlowDocument = Flow & Document;

export enum TriggerType {
  KEYWORD = 'keyword',
  ANY_MESSAGE = 'any_message',
  FIRST_MESSAGE = 'first_message',
}

export enum ActionType {
  REPLY_TEXT = 'reply_text',
  REPLY_TEMPLATE = 'reply_template',
  ADD_TAG = 'add_tag',
  ASSIGN_AGENT = 'assign_agent',
}

@Schema({ timestamps: true })
export class Flow {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ required: true, enum: Object.values(TriggerType) })
  triggerType: TriggerType;

  @Prop({ type: [String], default: [] })
  keywords: string[];

  @Prop({ default: false })
  exactMatch: boolean;

  @Prop({ required: true, enum: Object.values(ActionType) })
  actionType: ActionType;

  @Prop({ default: null })
  replyText: string;

  @Prop({ default: null })
  replyTemplateName: string;

  @Prop({ default: 'en_US' })
  replyTemplateLanguage: string;

  @Prop({ type: [Object], default: [] })
  replyTemplateComponents: unknown[];

  @Prop({ default: null })
  addTag: string;

  @Prop({ default: 0 })
  priority: number;

  @Prop({ default: 0 })
  triggeredCount: number;
}

export const FlowSchema = SchemaFactory.createForClass(Flow);
FlowSchema.index({ userId: 1, isActive: 1, priority: -1 });
