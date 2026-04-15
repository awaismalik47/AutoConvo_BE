import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  UseGuards,
  Query,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import type { Response } from 'express';
import { MetaService } from './meta.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  type UserDocument,
  WhatsappConnectionMode,
} from '../users/schemas/user.schema';

class ConnectWhatsAppDto {
  @IsString()
  @IsNotEmpty()
  code: string;

  /**
   * Only required for the full-page OAuth redirect flow.
   * Omit when using the JS SDK / Embedded Signup postMessage flow — Meta does not
   * use a redirect_uri internally for that code and including one causes a mismatch error.
   */
  @IsOptional()
  @IsString()
  redirectUri?: string;

  /** Omit or `coexistence` only — this product supports WhatsApp Coexistence (existing Business App number) only. */
  @IsOptional()
  @IsIn([WhatsappConnectionMode.COEXISTENCE])
  connectionMode?: WhatsappConnectionMode;

  /** WABA id from Embedded Signup postMessage event — avoids extra Graph discovery when provided. */
  @IsOptional()
  @IsString()
  wabaId?: string;

  /** Phone number id from Embedded Signup postMessage event — avoids WABA phone lookup when provided. */
  @IsOptional()
  @IsString()
  phoneNumberId?: string;
}

@Controller('meta')
export class MetaController {
  constructor(
    private metaService: MetaService,
    private configService: ConfigService,
  ) {}

  /** Call while logged in, then pass returned `state` into the Meta / Facebook OAuth dialog. */
  @Get('oauth/state')
  @UseGuards(JwtAuthGuard)
  oauthState(@CurrentUser() user: UserDocument) {
    return {
      state: this.metaService.createOAuthStateToken(user._id.toString()),
    };
  }

  /**
   * Set Meta “Valid OAuth Redirect URIs” to this URL (with your API host).
   * Ex: https://YOUR-API.onrender.com/api/v1/meta/oauth/callback
   */
  @Get('oauth/callback')
  async oauthCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') oauthError: string | undefined,
    @Query('error_description') errorDescription: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const frontend =
      this.configService.get<string>('frontendUrl') ?? 'http://localhost:4200';
    const redirectErr = (msg: string) => {
      res.redirect(302, `${frontend}/?meta_error=${encodeURIComponent(msg)}`);
    };
    if (oauthError) {
      redirectErr(errorDescription || oauthError);
      return;
    }
    if (!code?.length || !state?.length) {
      redirectErr('Missing OAuth code or state');
      return;
    }
    const oauthRedirectUri = this.configService.get<string>(
      'meta.oauthRedirectUri',
    );
    if (!oauthRedirectUri?.length) {
      redirectErr(
        'Server META_OAUTH_REDIRECT_URI is not configured; set it to this callback URL',
      );
      return;
    }
    try {
      const { userId } = this.metaService.verifyOAuthStateToken(state);
      await this.metaService.connectWhatsApp(userId, code, oauthRedirectUri, {
        connectionMode: WhatsappConnectionMode.COEXISTENCE,
      });
      res.redirect(302, `${frontend}/?meta_connected=1`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'WhatsApp connection failed';
      redirectErr(msg);
    }
  }

  @Post('connect')
  @UseGuards(JwtAuthGuard)
  connect(@CurrentUser() user: UserDocument, @Body() body: ConnectWhatsAppDto) {
    return this.metaService.connectWhatsApp(
      user._id.toString(),
      body.code,
      body.redirectUri,
      {
        connectionMode: body.connectionMode,
        wabaId: body.wabaId,
        phoneNumberId: body.phoneNumberId,
      },
    );
  }

  @Delete('disconnect')
  @UseGuards(JwtAuthGuard)
  disconnect(@CurrentUser() user: UserDocument) {
    return this.metaService.disconnectWhatsApp(user._id.toString());
  }

  @Get('status')
  @UseGuards(JwtAuthGuard)
  status(@CurrentUser() user: UserDocument) {
    return this.metaService.getConnectionStatus(user._id.toString());
  }

  @Get('phone-info')
  @UseGuards(JwtAuthGuard)
  phoneInfo(@CurrentUser() user: UserDocument) {
    return this.metaService.getPhoneNumberInfo(user._id.toString());
  }

  /**
   * Re-fires coexistence smb_app_data for any sync type that previously failed.
   * Already-succeeded syncs (contactsSyncAt / historySyncAt are set) are skipped —
   * Meta only allows one successful call per type per phone registration.
   */
  @Post('sync')
  @UseGuards(JwtAuthGuard)
  retrySync(@CurrentUser() user: UserDocument) {
    return this.metaService.retryCoexistenceSync(user._id.toString());
  }
}
