import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ContactDocument = Contact & Document;

@Schema({ timestamps: true })
export class Contact {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  phone: string;

  @Prop({ trim: true, type: String, default: null })
  name: string | null;

  @Prop({ trim: true, type: String, default: null })
  email: string | null;

  @Prop({ type: [String], default: [] })
  tags: string[];

  @Prop({ type: Object, default: {} })
  customFields: Record<string, string>;

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: false })
  isBlocked: boolean;

  @Prop({ default: null })
  lastMessageAt: Date;

  @Prop({ default: 0 })
  totalMessages: number;
}

export const ContactSchema = SchemaFactory.createForClass(Contact);
ContactSchema.index({ userId: 1, phone: 1 }, { unique: true });
ContactSchema.index({ userId: 1, tags: 1 });
