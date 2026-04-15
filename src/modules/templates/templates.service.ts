import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  Template,
  TemplateDocument,
  TemplateStatus,
  TemplateCategory,
} from './schemas/template.schema';
import { UsersService } from '../users/users.service';
import { CreateTemplateDto } from './dto/create-template.dto';
import { TEMPLATE_EXAMPLES } from './template-examples.constants';

@Injectable()
export class TemplatesService {
  private readonly baseUrl: string;
  private readonly apiVersion: string;

  constructor(
    @InjectModel(Template.name) private templateModel: Model<TemplateDocument>,
    private configService: ConfigService,
    private usersService: UsersService,
  ) {
    this.baseUrl =
      configService.get<string>('meta.baseUrl') ?? 'https://graph.facebook.com';
    this.apiVersion = configService.get<string>('meta.apiVersion') ?? 'v19.0';
  }

  getTemplateExamples() {
    return { examples: TEMPLATE_EXAMPLES };
  }

  async findApproved(userId: string) {
    return this.templateModel
      .find({
        userId: new Types.ObjectId(userId),
        status: TemplateStatus.APPROVED,
      })
      .sort({ name: 1 })
      .exec();
  }

  async create(userId: string, dto: CreateTemplateDto) {
    const user = await this.usersService.findByIdWithToken(userId);
    if (!user) throw new NotFoundException('User not found');
    if (!user.isWhatsappConnected) {
      throw new BadRequestException('WhatsApp not connected');
    }

    const templateName = dto.name
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '_')
      .replace(/[^a-z0-9_]/g, '');

    if (!templateName.length) {
      throw new BadRequestException(
        'Template name must contain letters or numbers after normalization',
      );
    }

    const duplicate = await this.templateModel.findOne({
      userId: new Types.ObjectId(userId),
      name: templateName,
    });
    if (duplicate) {
      throw new BadRequestException(
        'A template with this name already exists for your account',
      );
    }

    this.validateComponents(dto.components);

    try {
      const res = await axios.post(
        `${this.baseUrl}/${this.apiVersion}/${user.metaWabaId}/message_templates`,
        {
          name: templateName,
          category: dto.category,
          language: dto.language || 'en_US',
          components: dto.components,
        },
        {
          headers: {
            Authorization: `Bearer ${user.metaAccessToken}`,
            'Content-Type': 'application/json',
          },
        },
      );

      const template = await this.templateModel.create({
        userId: new Types.ObjectId(userId),
        name: templateName,
        category: dto.category,
        language: dto.language || 'en_US',
        components: dto.components as Template['components'],
        metaTemplateId: res.data?.id,
        status: TemplateStatus.PENDING,
      });

      return {
        template,
        message:
          'Template submitted to Meta. Approval often takes up to 24–48 hours; use GET /templates/sync to refresh status.',
      };
    } catch (error) {
      const errData = axios.isAxiosError(error)
        ? (error.response?.data as { error?: Record<string, unknown> })
        : undefined;
      const fb = errData?.error;
      const detail = this.formatMetaTemplateError(fb);
      const code = typeof fb?.code === 'number' ? fb.code : undefined;
      if (code === 100) {
        throw new BadRequestException(
          detail ||
            'Invalid template format. Check components, language code, and examples for variables (Meta error 100).',
        );
      }
      if (code === 368) {
        throw new BadRequestException(
          detail ||
            'WhatsApp Business Account may be restricted. Check Meta Business settings.',
        );
      }
      throw new BadRequestException(detail || 'Failed to create template');
    }
  }

  /** Meta often returns generic "Invalid parameter"; user-facing details sit in error_user_msg / blame_field_specs. */
  private formatMetaTemplateError(fb: Record<string, unknown> | undefined): string {
    if (!fb) return '';
    const parts: string[] = [];
    if (typeof fb.message === 'string') parts.push(fb.message);
    if (typeof fb.error_user_msg === 'string') parts.push(fb.error_user_msg);
    if (typeof fb.error_user_title === 'string' && !parts.some((p) => p.includes(String(fb.error_user_title)))) {
      parts.push(fb.error_user_title);
    }
    if (typeof fb.error_subcode === 'number') {
      parts.push(`(subcode ${fb.error_subcode})`);
    }
    if (fb.blame_field_specs != null) {
      parts.push(JSON.stringify(fb.blame_field_specs));
    }
    if (typeof fb.fbtrace_id === 'string') {
      parts.push(`fbtrace_id: ${fb.fbtrace_id}`);
    }
    return parts.filter(Boolean).join(' — ');
  }

  private validateComponents(components: unknown) {
    if (!Array.isArray(components) || components.length === 0) {
      throw new BadRequestException('components must be a non-empty array');
    }
    const list = components as { type?: string; text?: string; buttons?: unknown[] }[];
    const hasBody = list.some((c) => c.type === 'BODY');
    if (!hasBody) {
      throw new BadRequestException('Template must include a BODY component');
    }
    const body = list.find((c) => c.type === 'BODY');
    if (!body?.text?.trim()) {
      throw new BadRequestException('BODY text cannot be empty');
    }
    if (body.text.length > 1024) {
      throw new BadRequestException('BODY text cannot exceed 1024 characters');
    }
    const buttons = list.find((c) => c.type === 'BUTTONS');
    const btnList = buttons?.buttons;
    if (Array.isArray(btnList) && btnList.length > 3) {
      throw new BadRequestException('Maximum 3 buttons allowed');
    }
  }

  async findAll(userId: string) {
    return this.templateModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .exec();
  }

  async findOne(userId: string, templateId: string) {
    const template = await this.templateModel.findOne({
      _id: new Types.ObjectId(templateId),
      userId: new Types.ObjectId(userId),
    });
    if (!template) throw new NotFoundException('Template not found');
    return template;
  }

  async delete(userId: string, templateId: string) {
    const template = await this.findOne(userId, templateId);
    const user = await this.usersService.findByIdWithToken(userId);
    if (!user) throw new NotFoundException('User not found');

    try {
      await axios.delete(
        `${this.baseUrl}/${this.apiVersion}/${user.metaWabaId}/message_templates`,
        {
          params: { name: template.name },
          headers: { Authorization: `Bearer ${user.metaAccessToken}` },
        },
      );
    } catch {
      // Continue even if Meta delete fails
    }

    await this.templateModel.findByIdAndDelete(templateId);
    return { message: 'Template deleted successfully' };
  }

  async syncFromMeta(userId: string) {
    const user = await this.usersService.findByIdWithToken(userId);
    if (!user) throw new NotFoundException('User not found');
    if (!user.isWhatsappConnected) {
      throw new BadRequestException('WhatsApp not connected');
    }

    const res = await axios.get(
      `${this.baseUrl}/${this.apiVersion}/${user.metaWabaId}/message_templates`,
      {
        params: {
          fields: 'id,name,status,category,language,components,rejected_reason',
          limit: 100,
        },
        headers: { Authorization: `Bearer ${user.metaAccessToken}` },
      },
    );

    const metaTemplates = res.data?.data || [];

    for (const mt of metaTemplates) {
      const row = mt as {
        name?: string;
        id?: string;
        status?: string;
        category?: string;
        language?: string;
        components?: unknown;
        rejected_reason?: string;
      };
      const rawStatus = row.status?.toLowerCase();
      const status =
        rawStatus === TemplateStatus.APPROVED ||
        rawStatus === TemplateStatus.REJECTED ||
        rawStatus === TemplateStatus.PENDING
          ? rawStatus
          : TemplateStatus.PENDING;

      const category =
        row.category &&
        (Object.values(TemplateCategory) as string[]).includes(row.category)
          ? (row.category as TemplateCategory)
          : TemplateCategory.UTILITY;

      await this.templateModel.findOneAndUpdate(
        { userId: new Types.ObjectId(userId), name: row.name },
        {
          $set: {
            status,
            metaTemplateId: row.id,
            rejectedReason: row.rejected_reason || null,
            components: Array.isArray(row.components) ? row.components : [],
            category,
            language: row.language || 'en_US',
          },
        },
        { upsert: true, new: true },
      );
    }

    return {
      message: 'Templates synced successfully',
      count: metaTemplates.length,
    };
  }
}
