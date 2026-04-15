import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  UseGuards,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { MessagesService } from './messages.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { UserDocument } from '../users/schemas/user.schema';
import { IsString, IsArray, IsOptional } from 'class-validator';
import { DEFAULT_WHATSAPP_TEMPLATES } from './default-whatsapp-templates';

class SendTextDto {
  @IsString()
  to: string;

  @IsString()
  text: string;
}

class SendTemplateDto {
  @IsString()
  to: string;

  @IsString()
  templateName: string;

  @IsString()
  languageCode: string;

  @IsArray()
  @IsOptional()
  components?: unknown[];
}

@UseGuards(JwtAuthGuard)
@Controller('messages')
export class MessagesController {
  constructor(private messagesService: MessagesService) {}

  /**
   * Suggested template names for dropdowns. Real templates must exist & be approved in Meta.
   */
  @Get('templates/defaults')
  getDefaultTemplates() {
    return { templates: DEFAULT_WHATSAPP_TEMPLATES };
  }

  @Post('send/text')
  sendText(@CurrentUser() user: UserDocument, @Body() body: SendTextDto) {
    return this.messagesService.sendText(
      user._id.toString(),
      body.to,
      body.text,
    );
  }

  @Post('send/template')
  sendTemplate(
    @CurrentUser() user: UserDocument,
    @Body() body: SendTemplateDto,
  ) {
    return this.messagesService.sendTemplate(
      user._id.toString(),
      body.to,
      body.templateName,
      body.languageCode,
      body.components ?? [],
    );
  }

  @Get('conversations')
  getConversations(@CurrentUser() user: UserDocument) {
    return this.messagesService.getConversations(user._id.toString());
  }

  @Get('conversation')
  getConversation(
    @CurrentUser() user: UserDocument,
    @Query('phone') phone: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.messagesService.getConversation(
      user._id.toString(),
      phone,
      page,
      limit,
    );
  }
}
