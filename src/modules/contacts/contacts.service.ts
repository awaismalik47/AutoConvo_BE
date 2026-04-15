import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { Contact, ContactDocument } from './schemas/contact.schema';
import { CreateContactDto } from './dto/create-contact.dto';
import csvParser from 'csv-parser';
import { Readable } from 'stream';

@Injectable()
export class ContactsService {
  constructor(
    @InjectModel(Contact.name)
    private contactModel: Model<ContactDocument>,
  ) {}

  async create(userId: string, dto: CreateContactDto) {
    const exists = await this.contactModel.findOne({
      userId: new Types.ObjectId(userId),
      phone: dto.phone,
    });
    if (exists)
      throw new ConflictException('Contact with this phone already exists');

    return this.contactModel.create({
      userId: new Types.ObjectId(userId),
      ...dto,
    });
  }

  async findAll(
    userId: string,
    page = 1,
    limit = 20,
    tag?: string,
    search?: string,
  ) {
    const skip = (page - 1) * limit;
    const query: FilterQuery<ContactDocument> = {
      userId: new Types.ObjectId(userId),
    };

    if (tag) query.tags = tag;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }

    const [contacts, total] = await Promise.all([
      this.contactModel
        .find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      this.contactModel.countDocuments(query),
    ]);

    return {
      contacts,
      total,
      page,
      pages: Math.ceil(total / limit),
    };
  }

  async findOne(userId: string, contactId: string) {
    const contact = await this.contactModel.findOne({
      _id: new Types.ObjectId(contactId),
      userId: new Types.ObjectId(userId),
    });
    if (!contact) throw new NotFoundException('Contact not found');
    return contact;
  }

  async findByPhone(userId: string, phone: string) {
    return this.contactModel.findOne({
      userId: new Types.ObjectId(userId),
      phone,
    });
  }

  async update(
    userId: string,
    contactId: string,
    dto: Partial<CreateContactDto>,
  ) {
    await this.findOne(userId, contactId);
    const updated = await this.contactModel.findByIdAndUpdate(
      contactId,
      { $set: dto },
      { new: true },
    );
    if (!updated) throw new NotFoundException('Contact not found');
    return updated;
  }

  async delete(userId: string, contactId: string) {
    await this.findOne(userId, contactId);
    await this.contactModel.findByIdAndDelete(contactId);
    return { message: 'Contact deleted successfully' };
  }

  async importFromCsv(
    userId: string,
    fileBuffer: Buffer,
  ): Promise<{
    imported: number;
    skipped: number;
    errors: string[];
  }> {
    const results: CreateContactDto[] = [];
    const errors: string[] = [];

    await new Promise<void>((resolve, reject) => {
      const stream = Readable.from(fileBuffer);
      stream
        .pipe(csvParser())
        .on('data', (row: Record<string, string>) => {
          const phone = row.phone || row.Phone || row.PHONE;
          if (!phone) {
            errors.push(`Row missing phone: ${JSON.stringify(row)}`);
            return;
          }
          results.push({
            phone: phone.toString().trim(),
            name: (row.name || row.Name || row.NAME || '').trim() || undefined,
            email:
              (row.email || row.Email || row.EMAIL || '').trim() || undefined,
            tags: row.tags
              ? row.tags.split(',').map((t: string) => t.trim())
              : [],
          });
        })
        .on('end', resolve)
        .on('error', reject);
    });

    let imported = 0;
    let skipped = 0;

    for (const contact of results) {
      try {
        await this.contactModel.findOneAndUpdate(
          {
            userId: new Types.ObjectId(userId),
            phone: contact.phone,
          },
          {
            $setOnInsert: {
              userId: new Types.ObjectId(userId),
              ...contact,
            },
          },
          { upsert: true, new: true },
        );
        imported++;
      } catch {
        skipped++;
      }
    }

    return { imported, skipped, errors };
  }

  /**
   * Upsert contacts arriving from the coexistence smb_app_state_sync webhook.
   * Inserts new contacts tagged 'wa_synced'; updates name on existing ones if we now have it.
   * Returns counts for logging.
   */
  async upsertFromCoexistenceSync(
    userId: string,
    contacts: Array<{ phone: string; name: string | null }>,
  ): Promise<{ imported: number; skipped: number }> {
    const userObjectId = new Types.ObjectId(userId);
    let imported = 0;
    let skipped = 0;

    for (const { phone, name } of contacts) {
      try {
        await this.contactModel.findOneAndUpdate(
          { userId: userObjectId, phone },
          {
            $setOnInsert: { userId: userObjectId, phone, name, tags: ['wa_synced'] },
            ...(name ? { $set: { name } } : {}),
          },
          { upsert: true },
        );
        imported++;
      } catch {
        skipped++;
      }
    }

    return { imported, skipped };
  }

  async getAllTags(userId: string): Promise<string[]> {
    const result = await this.contactModel.aggregate([
      { $match: { userId: new Types.ObjectId(userId) } },
      { $unwind: '$tags' },
      { $group: { _id: '$tags' } },
      { $sort: { _id: 1 } },
    ]);
    return result.map((r: { _id: string }) => r._id);
  }

  async getByTag(userId: string, tag: string) {
    return this.contactModel
      .find({
        userId: new Types.ObjectId(userId),
        tags: tag,
        isActive: true,
        isBlocked: false,
      })
      .exec();
  }
}
