import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type UserDocument = User & Document;

export enum UserPlan {
  FREE = 'free',
  GROWTH = 'growth',
  BUSINESS = 'business',
  ENTERPRISE = 'enterprise',
}

export enum UserRole {
  OWNER = 'owner',
  ADMIN = 'admin',
  AGENT = 'agent',
}

/** How WhatsApp was linked: standard Embedded Signup vs Coexistence (existing Business App + Cloud API). */
export enum WhatsappConnectionMode {
  STANDARD = 'standard',
  COEXISTENCE = 'coexistence',
}

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true, select: false })
  password: string;

  @Prop({ default: UserRole.OWNER, enum: Object.values(UserRole) })
  role: UserRole;

  @Prop({ default: UserPlan.FREE, enum: Object.values(UserPlan) })
  plan: UserPlan;

  @Prop({ default: null })
  metaPhoneNumberId: string;

  @Prop({ default: null })
  metaWabaId: string;

  @Prop({ default: null, select: false })
  metaAccessToken: string;

  @Prop({ default: null })
  whatsappPhoneNumber: string;

  @Prop({ default: false })
  isWhatsappConnected: boolean;

  @Prop({ type: String, default: null })
  whatsappConnectionMode: WhatsappConnectionMode | null;

  /** Set after successful POST .../smb_app_data (contacts); Meta allows one request per type. */
  @Prop({ type: Date, default: null })
  coexistenceContactsSyncAt: Date | null;

  /** Set after successful POST .../smb_app_data (history). */
  @Prop({ type: Date, default: null })
  coexistenceHistorySyncAt: Date | null;

  @Prop({ type: String, default: null })
  coexistenceContactsSyncRequestId: string | null;

  @Prop({ type: String, default: null })
  coexistenceHistorySyncRequestId: string | null;

  /** Meta recommends completing initial sync within 24h of onboarding (informational). */
  @Prop({ type: Date, default: null })
  coexistenceSyncDeadlineAt: Date | null;

  @Prop({ default: null })
  stripeCustomerId: string;

  @Prop({ default: null })
  stripeSubscriptionId: string;

  @Prop({ default: 0 })
  messagesUsedThisMonth: number;

  @Prop({ default: 1000 })
  messagesLimit: number;

  @Prop({ default: true })
  isActive: boolean;
}

export const UserSchema = SchemaFactory.createForClass(User);
