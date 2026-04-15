import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { TemplatesService } from './templates.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { UserDocument } from '../users/schemas/user.schema';
import { CreateTemplateDto } from './dto/create-template.dto';

@UseGuards(JwtAuthGuard)
@Controller('templates')
export class TemplatesController {
  constructor(private templatesService: TemplatesService) {}

  /** Pre-built component payloads to prefill the create form (not registered with Meta until POST /templates). */
  @Get('examples')
  getExamples() {
    return this.templatesService.getTemplateExamples();
  }

  /** Only Meta-approved templates — for broadcast / send-template pickers. */
  @Get('approved')
  getApproved(@CurrentUser() user: UserDocument) {
    return this.templatesService.findApproved(user._id.toString());
  }

  @Get('sync')
  sync(@CurrentUser() user: UserDocument) {
    return this.templatesService.syncFromMeta(user._id.toString());
  }

  @Get()
  findAll(@CurrentUser() user: UserDocument) {
    return this.templatesService.findAll(user._id.toString());
  }

  @Post()
  create(@CurrentUser() user: UserDocument, @Body() dto: CreateTemplateDto) {
    return this.templatesService.create(user._id.toString(), dto);
  }

  @Get(':id')
  findOne(@CurrentUser() user: UserDocument, @Param('id') id: string) {
    return this.templatesService.findOne(user._id.toString(), id);
  }

  @Delete(':id')
  delete(@CurrentUser() user: UserDocument, @Param('id') id: string) {
    return this.templatesService.delete(user._id.toString(), id);
  }
}
