import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { ChatbotService, CreateFlowDto } from './chatbot.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { UserDocument } from '../users/schemas/user.schema';

@UseGuards(JwtAuthGuard)
@Controller('chatbot/flows')
export class ChatbotController {
  constructor(private chatbotService: ChatbotService) {}

  @Post()
  create(@CurrentUser() user: UserDocument, @Body() dto: CreateFlowDto) {
    return this.chatbotService.create(user._id.toString(), dto);
  }

  @Get()
  findAll(@CurrentUser() user: UserDocument) {
    return this.chatbotService.findAll(user._id.toString());
  }

  @Get(':id')
  findOne(@CurrentUser() user: UserDocument, @Param('id') id: string) {
    return this.chatbotService.findOne(user._id.toString(), id);
  }

  @Put(':id')
  update(
    @CurrentUser() user: UserDocument,
    @Param('id') id: string,
    @Body() dto: Partial<CreateFlowDto>,
  ) {
    return this.chatbotService.update(user._id.toString(), id, dto);
  }

  @Patch(':id/toggle')
  toggle(@CurrentUser() user: UserDocument, @Param('id') id: string) {
    return this.chatbotService.toggleActive(user._id.toString(), id);
  }

  @Delete(':id')
  delete(@CurrentUser() user: UserDocument, @Param('id') id: string) {
    return this.chatbotService.delete(user._id.toString(), id);
  }
}
