import {
  Controller,
  Get,
  Post,
  Delete,
  Patch,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { BroadcastsService, CreateBroadcastDto } from './broadcasts.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { UserDocument } from '../users/schemas/user.schema';

@UseGuards(JwtAuthGuard)
@Controller('broadcasts')
export class BroadcastsController {
  constructor(private broadcastsService: BroadcastsService) {}

  @Post()
  create(@CurrentUser() user: UserDocument, @Body() dto: CreateBroadcastDto) {
    return this.broadcastsService.create(user._id.toString(), dto);
  }

  @Post(':id/send')
  send(@CurrentUser() user: UserDocument, @Param('id') id: string) {
    return this.broadcastsService.send(user._id.toString(), id);
  }

  @Get()
  findAll(@CurrentUser() user: UserDocument) {
    return this.broadcastsService.findAll(user._id.toString());
  }

  @Get(':id')
  findOne(@CurrentUser() user: UserDocument, @Param('id') id: string) {
    return this.broadcastsService.findOne(user._id.toString(), id);
  }

  @Patch(':id/cancel')
  cancel(@CurrentUser() user: UserDocument, @Param('id') id: string) {
    return this.broadcastsService.cancel(user._id.toString(), id);
  }

  @Delete(':id')
  delete(@CurrentUser() user: UserDocument, @Param('id') id: string) {
    return this.broadcastsService.delete(user._id.toString(), id);
  }
}
