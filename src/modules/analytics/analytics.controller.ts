import {
  Controller,
  Get,
  Query,
  UseGuards,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { UserDocument } from '../users/schemas/user.schema';

@UseGuards(JwtAuthGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(private analyticsService: AnalyticsService) {}

  @Get('dashboard')
  dashboard(@CurrentUser() user: UserDocument) {
    return this.analyticsService.getDashboardStats(user._id.toString());
  }

  @Get('messages/chart')
  messageChart(
    @CurrentUser() user: UserDocument,
    @Query('days', new DefaultValuePipe(7), ParseIntPipe) days: number,
  ) {
    return this.analyticsService.getMessageChart(user._id.toString(), days);
  }

  @Get('contacts/top')
  topContacts(@CurrentUser() user: UserDocument) {
    return this.analyticsService.getTopContacts(user._id.toString());
  }

  @Get('broadcasts')
  broadcastStats(@CurrentUser() user: UserDocument) {
    return this.analyticsService.getBroadcastStats(user._id.toString());
  }
}
