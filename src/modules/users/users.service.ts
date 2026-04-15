import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  User,
  UserDocument,
  WhatsappConnectionMode,
} from './schemas/user.schema';

@Injectable()
export class UsersService {
  constructor(@InjectModel(User.name) private userModel: Model<UserDocument>) {}

  async create(data: Partial<User>): Promise<UserDocument> {
    const user = new this.userModel(data);
    return user.save();
  }

  async findById(id: string): Promise<UserDocument> {
    const user = await this.userModel.findById(id).exec();
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async findByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email: email.toLowerCase() }).exec();
  }

  async findByEmailWithPassword(email: string): Promise<UserDocument | null> {
    return this.userModel
      .findOne({ email: email.toLowerCase() })
      .select('+password')
      .exec();
  }

  async findByIdWithToken(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).select('+metaAccessToken').exec();
  }

  async updateMetaCredentials(
    userId: string,
    data: {
      metaWabaId?: string | null;
      metaPhoneNumberId?: string | null;
      metaAccessToken?: string | null;
      whatsappPhoneNumber?: string | null;
      isWhatsappConnected?: boolean;
      whatsappConnectionMode?: WhatsappConnectionMode | null;
      coexistenceContactsSyncAt?: Date | null;
      coexistenceHistorySyncAt?: Date | null;
      coexistenceContactsSyncRequestId?: string | null;
      coexistenceHistorySyncRequestId?: string | null;
      coexistenceSyncDeadlineAt?: Date | null;
    },
  ): Promise<UserDocument> {
    const updated = await this.userModel
      .findByIdAndUpdate(userId, { $set: data }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('User not found');
    return updated;
  }

  async updateProfile(
    userId: string,
    data: Partial<User>,
  ): Promise<UserDocument> {
    const updated = await this.userModel
      .findByIdAndUpdate(userId, { $set: data }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('User not found');
    return updated;
  }

  async incrementMessageCount(userId: string): Promise<void> {
    await this.userModel
      .findByIdAndUpdate(userId, { $inc: { messagesUsedThisMonth: 1 } })
      .exec();
  }

  async resetMonthlyMessageCount(): Promise<void> {
    await this.userModel
      .updateMany({}, { $set: { messagesUsedThisMonth: 0 } })
      .exec();
  }
}
