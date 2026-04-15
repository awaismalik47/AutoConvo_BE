import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type TemplateDocument = Template & Document;

export enum TemplateStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

export enum TemplateCategory {
  MARKETING = 'MARKETING',
  UTILITY = 'UTILITY',
  AUTHENTICATION = 'AUTHENTICATION',
}

@Schema({ timestamps: true })
export class Template {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, enum: Object.values(TemplateCategory) })
  category: TemplateCategory;

  @Prop({ required: true, default: 'en_US' })
  language: string;

  @Prop({
    default: TemplateStatus.PENDING,
    enum: Object.values(TemplateStatus),
  })
  status: TemplateStatus;

  @Prop({ type: [Object], default: [] })
  components: {
    type: string;
    format?: string;
    text?: string;
    buttons?: unknown[];
    example?: unknown;
  }[];

  @Prop({ default: null })
  metaTemplateId: string;

  @Prop({ default: null })
  rejectedReason: string;
}

export const TemplateSchema = SchemaFactory.createForClass(Template);
TemplateSchema.index({ userId: 1, name: 1 }, { unique: true });
