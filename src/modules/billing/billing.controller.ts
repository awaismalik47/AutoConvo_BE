import {
  Controller,
  Get,
  Post,
  Body,
  Headers,
  Req,
  UseGuards,
  HttpCode,
  BadRequestException,
  type RawBodyRequest,
} from '@nestjs/common';
import type { Request } from 'express';
import { BillingService } from './billing.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { UserDocument } from '../users/schemas/user.schema';

@Controller('billing')
export class BillingController {
  constructor(private billingService: BillingService) {}

  @Get('plans')
  getPlans() {
    return this.billingService.getPlans();
  }

  @UseGuards(JwtAuthGuard)
  @Post('checkout')
  createCheckout(
    @CurrentUser() user: UserDocument,
    @Body('plan') plan: string,
  ) {
    return this.billingService.createCheckoutSession(
      user._id.toString(),
      plan,
      user.email,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('portal')
  createPortal(@CurrentUser() user: UserDocument) {
    return this.billingService.createPortalSession(user._id.toString());
  }

  @Post('webhook')
  @HttpCode(200)
  handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string,
  ) {
    const raw = req.rawBody;
    if (!raw) {
      throw new BadRequestException('Raw body required for Stripe webhook');
    }
    return this.billingService.handleWebhook(raw, signature);
  }
}
