import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import { WhatsappConnectionMode } from '../users/schemas/user.schema';
import axios from 'axios';

const META_OAUTH_STATE_PURPOSE = 'meta_oauth_state' as const;

@Injectable()
export class MetaService {
  private readonly baseUrl: string;
  private readonly apiVersion: string;
  private readonly appId: string;
  private readonly appSecret: string;

  constructor(
    private configService: ConfigService,
    private usersService: UsersService,
    private jwtService: JwtService,
  ) {
    this.baseUrl =
      configService.get<string>('meta.baseUrl') ?? 'https://graph.facebook.com';
    this.apiVersion = configService.get<string>('meta.apiVersion') ?? 'v19.0';
    this.appId = configService.get<string>('meta.appId') ?? '';
    this.appSecret = configService.get<string>('meta.appSecret') ?? '';
  }

  private ensureMetaAppCredentials() {
    if (!this.appId.length || !this.appSecret.length) {
      throw new BadRequestException(
        'Meta app is not configured. Set META_APP_ID and META_APP_SECRET on the server.',
      );
    }
  }

  createOAuthStateToken(userId: string): string {
    return this.jwtService.sign(
      { sub: userId, purpose: META_OAUTH_STATE_PURPOSE },
      { expiresIn: '15m' },
    );
  }

  verifyOAuthStateToken(state: string): { userId: string } {
    try {
      const payload = this.jwtService.verify<{
        sub: string;
        purpose?: string;
      }>(state);
      if (payload.purpose !== META_OAUTH_STATE_PURPOSE || !payload.sub) {
        throw new UnauthorizedException('Invalid OAuth state');
      }
      return { userId: payload.sub };
    } catch {
      throw new UnauthorizedException('Invalid or expired OAuth state');
    }
  }

  /**
   * Coexistence-only: links an existing WhatsApp Business App number to Cloud API (Embedded Signup).
   * @param options.wabaId - Optional WABA id from Embedded Signup; skips Graph business discovery when set.
   */
  async connectWhatsApp(
    userId: string,
    code: string,
    redirectUri?: string,
    options?: {
      connectionMode?: WhatsappConnectionMode;
      wabaId?: string;
      phoneNumberId?: string;
    },
  ) {
    this.ensureMetaAppCredentials();
    try {
      // redirect_uri must be included only for the full-page OAuth redirect flow.
      // The JS SDK / Embedded Signup postMessage code is issued without a redirect_uri,
      // so including one causes Meta to return "redirect_uri mismatch".
      const params: Record<string, string> = {
        client_id: this.appId,
        client_secret: this.appSecret,
        code,
      };
      if (redirectUri?.length) {
        params.redirect_uri = redirectUri;
      }
      const shortTokenRes = await axios.get(
        `${this.baseUrl}/oauth/access_token`,
        {
          params,
        },
      );
      const shortToken = shortTokenRes.data.access_token;

      const longTokenRes = await axios.get(
        `${this.baseUrl}/oauth/access_token`,
        {
          params: {
            grant_type: 'fb_exchange_token',
            client_id: this.appId,
            client_secret: this.appSecret,
            fb_exchange_token: shortToken,
          },
        },
      );
      const longToken = longTokenRes.data.access_token;

      if (options?.connectionMode === WhatsappConnectionMode.STANDARD) {
        throw new BadRequestException(
          'Standard onboarding is disabled. Use WhatsApp Coexistence only (existing WhatsApp Business App number + Embedded Signup).',
        );
      }

      const connectionMode =
        options?.connectionMode ?? WhatsappConnectionMode.COEXISTENCE;
      let resolvedWabaId: string | undefined;

      if (options?.wabaId?.length) {
        resolvedWabaId = options.wabaId;
      } else {
        const wabaRes = await axios.get(
          `${this.baseUrl}/${this.apiVersion}/me/businesses`,
          {
            params: {
              access_token: longToken,
              fields: 'name,owned_whatsapp_business_accounts{id,name}',
            },
          },
        );

        const businesses = wabaRes.data?.data as
          | Array<{
              owned_whatsapp_business_accounts?: {
                data?: Array<{ id: string }>;
              };
            }>
          | undefined;

        let waba: { id: string } | undefined;
        if (businesses?.length) {
          for (const b of businesses) {
            const owned = b.owned_whatsapp_business_accounts?.data ?? [];
            if (owned.length > 0) {
              waba = owned[0];
              break;
            }
          }
        }
        if (!waba?.id) {
          throw new BadRequestException(
            'No WhatsApp Business Account found for this user. Ensure Embedded Signup completed and scopes include whatsapp_business_management. Pass wabaId from the Embedded Signup payload if Meta provides it.',
          );
        }
        resolvedWabaId = waba.id;
      }

      // Subscribe the app to this WABA's webhooks so Meta delivers events to our webhook URL.
      // Required for receiving messages, status updates, and coexistence sync webhooks.
      try {
        await axios.post(
          `${this.baseUrl}/${this.apiVersion}/${resolvedWabaId}/subscribed_apps`,
          {},
          { headers: { Authorization: `Bearer ${longToken}` } },
        );
      } catch (subErr) {
        // Non-fatal — log but continue. Webhooks may already be subscribed.
        const subMsg = axios.isAxiosError(subErr)
          ? (subErr.response?.data as { error?: { message?: string } })?.error
              ?.message
          : undefined;
        console.warn(`WABA webhook subscription warning: ${subMsg ?? 'unknown'}`);
      }

      // If phone_number_id came directly from the Embedded Signup postMessage, use it.
      // Otherwise fetch it from the WABA to avoid an extra round-trip.
      let phone: { id: string; display_phone_number: string; verified_name: string };

      if (options?.phoneNumberId?.length) {
        const phoneRes = await axios.get(
          `${this.baseUrl}/${this.apiVersion}/${options.phoneNumberId}`,
          {
            params: {
              access_token: longToken,
              fields: 'id,display_phone_number,verified_name,status',
            },
          },
        );
        phone = phoneRes.data;
      } else {
        const phoneRes = await axios.get(
          `${this.baseUrl}/${this.apiVersion}/${resolvedWabaId}/phone_numbers`,
          {
            params: {
              access_token: longToken,
              fields: 'id,display_phone_number,verified_name,status',
            },
          },
        );
        const phoneList = phoneRes.data?.data;
        if (!phoneList || phoneList.length === 0) {
          throw new BadRequestException('No phone number found on WABA');
        }
        phone = phoneList[0];
      }

      const nowPlus24h = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await this.usersService.updateMetaCredentials(userId, {
        metaWabaId: resolvedWabaId,
        metaPhoneNumberId: phone.id,
        metaAccessToken: longToken,
        whatsappPhoneNumber: phone.display_phone_number,
        isWhatsappConnected: true,
        whatsappConnectionMode: connectionMode,
        coexistenceSyncDeadlineAt:
          connectionMode === WhatsappConnectionMode.COEXISTENCE
            ? nowPlus24h
            : null,
        coexistenceContactsSyncAt: null,
        coexistenceHistorySyncAt: null,
        coexistenceContactsSyncRequestId: null,
        coexistenceHistorySyncRequestId: null,
      });

      let coexistenceSync:
        | {
            contacts: { ok: boolean; error?: string; requestId?: string };
            history: { ok: boolean; error?: string; requestId?: string };
          }
        | undefined;

      if (connectionMode === WhatsappConnectionMode.COEXISTENCE) {
        coexistenceSync = await this.initiateCoexistenceSmbAppData(
          userId,
          phone.id,
          longToken,
        );
      }

      return {
        message: 'WhatsApp connected successfully',
        phoneNumber: phone.display_phone_number,
        verifiedName: phone.verified_name,
        wabaId: resolvedWabaId,
        connectionMode,
        coexistenceSync,
      };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      const message = axios.isAxiosError(error)
        ? (error.response?.data as { error?: { message?: string } })?.error
            ?.message
        : undefined;
      throw new BadRequestException(
        message || 'Failed to connect WhatsApp. Please try again.',
      );
    }
  }

  async disconnectWhatsApp(userId: string) {
    await this.usersService.updateMetaCredentials(userId, {
      metaWabaId: null,
      metaPhoneNumberId: null,
      metaAccessToken: null,
      whatsappPhoneNumber: null,
      isWhatsappConnected: false,
      whatsappConnectionMode: null,
      coexistenceContactsSyncAt: null,
      coexistenceHistorySyncAt: null,
      coexistenceContactsSyncRequestId: null,
      coexistenceHistorySyncRequestId: null,
      coexistenceSyncDeadlineAt: null,
    });
    return { message: 'WhatsApp disconnected successfully' };
  }

  async getConnectionStatus(userId: string) {
    const user = await this.usersService.findById(userId);
    const mode = user.whatsappConnectionMode;
    const coexistence = mode === WhatsappConnectionMode.COEXISTENCE;
    return {
      connected: user.isWhatsappConnected,
      phoneNumber: user.whatsappPhoneNumber || null,
      wabaId: user.metaWabaId || null,
      connectionMode: mode ?? null,
      coexistence: {
        syncDeadlineAt: user.coexistenceSyncDeadlineAt ?? null,
        contactsSyncAt: user.coexistenceContactsSyncAt ?? null,
        historySyncAt: user.coexistenceHistorySyncAt ?? null,
      },
      integration: {
        outbound: 'whatsapp_cloud_api',
        inbound: 'whatsapp_business_webhook',
        sharedBusinessNumberModel: true,
        coexistence,
        policy: 'coexistence_only',
        summary: !user.isWhatsappConnected
          ? 'Connect with WhatsApp Embedded Signup using Coexistence (existing WhatsApp Business App number on this Meta account).'
          : mode === WhatsappConnectionMode.STANDARD
            ? 'Legacy standard link. Disconnect and reconnect via Embedded Signup (Coexistence only).'
            : 'Coexistence: WhatsApp Business App and Cloud API share this business number. See Meta for country limits and disabled features.',
      },
    };
  }

  async getPhoneNumberInfo(userId: string) {
    const user = await this.usersService.findByIdWithToken(userId);
    if (!user?.isWhatsappConnected) {
      throw new BadRequestException('WhatsApp not connected');
    }

    const res = await axios.get(
      `${this.baseUrl}/${this.apiVersion}/${user.metaPhoneNumberId}`,
      {
        params: {
          access_token: user.metaAccessToken,
          fields:
            'id,display_phone_number,verified_name,status,quality_rating,is_on_biz_app,platform_type',
        },
      },
    );
    return res.data;
  }

  /**
   * Coexistence: public retry endpoint — re-fires only the sync types that previously failed
   * (i.e. syncAt is still null). Already-succeeded types are skipped because Meta only allows
   * one successful smb_app_data call per sync_type per phone registration.
   */
  async retryCoexistenceSync(userId: string) {
    const user = await this.usersService.findByIdWithToken(userId);
    if (!user?.isWhatsappConnected) {
      throw new BadRequestException('WhatsApp not connected');
    }
    if (!user.metaPhoneNumberId || !user.metaAccessToken) {
      throw new BadRequestException('Meta credentials missing — reconnect WhatsApp');
    }
    const result = await this.initiateCoexistenceSmbAppData(
      userId,
      user.metaPhoneNumberId,
      user.metaAccessToken,
    );
    return {
      message: 'Coexistence sync re-attempted for any previously failed types',
      coexistenceSync: result,
    };
  }

  /**
   * Coexistence: one-shot POST per sync_type to trigger contact + history delivery via webhooks.
   * Skips a type if we already recorded a successful request for this connection.
   */
  private async initiateCoexistenceSmbAppData(
    userId: string,
    phoneNumberId: string,
    accessToken: string,
  ): Promise<{
    contacts: { ok: boolean; error?: string; requestId?: string };
    history: { ok: boolean; error?: string; requestId?: string };
  }> {
    const user = await this.usersService.findById(userId);
    const contactsDone = !!user.coexistenceContactsSyncAt;
    const historyDone = !!user.coexistenceHistorySyncAt;

    const run = async (
      syncType: 'smb_app_state_sync' | 'history',
    ): Promise<{ ok: boolean; error?: string; requestId?: string }> => {
      try {
        const res = await axios.post<{
          request_id?: string;
          data?: { request_id?: string };
        }>(
          `${this.baseUrl}/${this.apiVersion}/${phoneNumberId}/smb_app_data`,
          {
            messaging_product: 'whatsapp',
            sync_type: syncType,
          },
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
          },
        );
        const requestId =
          res.data?.request_id ?? res.data?.data?.request_id ?? undefined;
        return { ok: true, requestId };
      } catch (error) {
        const fb = axios.isAxiosError(error)
          ? (error.response?.data as {
              error?: { message?: string; code?: number };
            })?.error
          : undefined;
        let errMsg = fb?.message || 'smb_app_data request failed';
        if (typeof fb?.code === 'number') {
          errMsg = `${errMsg} (#${fb.code})`;
        }
        // Meta: phone not registered on Cloud API for this token/WABA — fix in Business Manager / registration, not in this app.
        if (fb?.code === 133010) {
          errMsg +=
            ' — Finish WhatsApp Cloud API phone registration for this number (Meta Business settings / POST phone register per Meta docs). Coexistence sync only works once the number is active on Cloud API.';
        }
        return { ok: false, error: errMsg };
      }
    };

    let contacts: { ok: boolean; error?: string; requestId?: string };
    if (contactsDone) {
      contacts = { ok: true };
    } else {
      contacts = await run('smb_app_state_sync');
      if (contacts.ok) {
        await this.usersService.updateMetaCredentials(userId, {
          coexistenceContactsSyncAt: new Date(),
          coexistenceContactsSyncRequestId: contacts.requestId ?? null,
        });
      }
    }

    let history: { ok: boolean; error?: string; requestId?: string };
    if (historyDone) {
      history = { ok: true };
    } else {
      history = await run('history');
      if (history.ok) {
        await this.usersService.updateMetaCredentials(userId, {
          coexistenceHistorySyncAt: new Date(),
          coexistenceHistorySyncRequestId: history.requestId ?? null,
        });
      }
    }

    return { contacts, history };
  }
}
