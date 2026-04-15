import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  Flow,
  FlowDocument,
  TriggerType,
  ActionType,
} from './schemas/flow.schema';
import { MessagesService } from '../messages/messages.service';
import { ContactsService } from '../contacts/contacts.service';

export class CreateFlowDto {
  name: string;
  triggerType: TriggerType;
  keywords?: string[];
  exactMatch?: boolean;
  actionType: ActionType;
  replyText?: string;
  replyTemplateName?: string;
  replyTemplateLanguage?: string;
  replyTemplateComponents?: unknown[];
  addTag?: string;
  priority?: number;
}

@Injectable()
export class ChatbotService {
  constructor(
    @InjectModel(Flow.name) private flowModel: Model<FlowDocument>,
    private messagesService: MessagesService,
    private contactsService: ContactsService,
  ) {}

  async create(userId: string, dto: CreateFlowDto) {
    return this.flowModel.create({
      userId: new Types.ObjectId(userId),
      ...dto,
    });
  }

  async findAll(userId: string) {
    return this.flowModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ priority: -1, createdAt: -1 })
      .exec();
  }

  async findOne(userId: string, flowId: string) {
    const flow = await this.flowModel.findOne({
      _id: new Types.ObjectId(flowId),
      userId: new Types.ObjectId(userId),
    });
    if (!flow) throw new NotFoundException('Flow not found');
    return flow;
  }

  async update(userId: string, flowId: string, dto: Partial<CreateFlowDto>) {
    await this.findOne(userId, flowId);
    const updated = await this.flowModel.findByIdAndUpdate(
      flowId,
      { $set: dto },
      { new: true },
    );
    if (!updated) throw new NotFoundException('Flow not found');
    return updated;
  }

  async delete(userId: string, flowId: string) {
    await this.findOne(userId, flowId);
    await this.flowModel.findByIdAndDelete(flowId);
    return { message: 'Flow deleted successfully' };
  }

  async toggleActive(userId: string, flowId: string) {
    const flow = await this.findOne(userId, flowId);
    return this.flowModel.findByIdAndUpdate(
      flowId,
      { $set: { isActive: !flow.isActive } },
      { new: true },
    );
  }

  async processIncomingMessage(
    userId: string,
    from: string,
    messageText: string,
  ) {
    const flows = await this.flowModel
      .find({ userId: new Types.ObjectId(userId), isActive: true })
      .sort({ priority: -1 })
      .exec();

    for (const flow of flows) {
      const matched = this.matchesFlow(flow, messageText);
      if (!matched) continue;

      await this.executeAction(flow, userId, from);

      await this.flowModel.findByIdAndUpdate(flow._id, {
        $inc: { triggeredCount: 1 },
      });

      break;
    }
  }

  private matchesFlow(flow: FlowDocument, text: string): boolean {
    const normalized = text.trim().toLowerCase();

    if (flow.triggerType === TriggerType.ANY_MESSAGE) return true;

    if (flow.triggerType === TriggerType.KEYWORD && flow.keywords.length > 0) {
      return flow.keywords.some((kw) => {
        const keyword = kw.toLowerCase();
        return flow.exactMatch
          ? normalized === keyword
          : normalized.includes(keyword);
      });
    }

    return false;
  }

  private async executeAction(flow: FlowDocument, userId: string, to: string) {
    try {
      if (flow.actionType === ActionType.REPLY_TEXT && flow.replyText) {
        await this.messagesService.sendText(userId, to, flow.replyText);
      }

      if (
        flow.actionType === ActionType.REPLY_TEMPLATE &&
        flow.replyTemplateName
      ) {
        await this.messagesService.sendTemplate(
          userId,
          to,
          flow.replyTemplateName,
          flow.replyTemplateLanguage || 'en_US',
          flow.replyTemplateComponents || [],
        );
      }

      if (flow.actionType === ActionType.ADD_TAG && flow.addTag) {
        const contact = await this.contactsService.findByPhone(userId, to);
        if (contact) {
          await this.contactsService.update(userId, contact._id.toString(), {
            tags: [...new Set([...contact.tags, flow.addTag])],
          });
        }
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error(`Chatbot action failed for flow ${flow._id}:`, msg);
    }
  }
}
