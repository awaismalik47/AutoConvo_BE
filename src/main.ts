import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';

function normalizeOrigin(url: string): string {
  return url.trim().replace(/\/$/, '');
}

/** Fail fast with a clear Render/log message instead of obscure exit codes. */
function assertRequiredEnv(): void {
  const missing: string[] = [];
  if (!process.env.MONGODB_URI?.trim()) {
    missing.push('MONGODB_URI');
  }
  if (!process.env.JWT_SECRET?.trim()) {
    missing.push('JWT_SECRET');
  }
  if (missing.length > 0) {
    console.error(
      `[FATAL] Missing required environment variables: ${missing.join(', ')}`,
    );
    process.exit(1);
  }
  if (
    process.env.NODE_ENV === 'production' &&
    !process.env.REDIS_URL?.trim() &&
    (process.env.REDIS_HOST === '127.0.0.1' || !process.env.REDIS_HOST)
  ) {
    console.warn(
      '[WARN] No REDIS_URL set; Bull will use localhost Redis. On Render, create a Redis instance and set REDIS_URL (internal URL), or queues will fail.',
    );
  }
}

/**
 * Respond to CORS preflight before anything else; echoes Access-Control-Request-Headers
 * so custom headers (e.g. ngrok, Authorization) always pass the browser check.
 */
function preflightCorsMiddleware(
  allowedOrigins: Set<string>,
  allowAnyOrigin: boolean,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'OPTIONS') {
      next();
      return;
    }
    const origin = req.headers.origin;
    if (!origin || typeof origin !== 'string') {
      next();
      return;
    }
    const ok = allowAnyOrigin || allowedOrigins.has(normalizeOrigin(origin));
    if (!ok) {
      next();
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD',
    );
    const requested = req.headers['access-control-request-headers'];
    if (typeof requested === 'string' && requested.length > 0) {
      res.setHeader('Access-Control-Allow-Headers', requested);
    } else {
      res.setHeader(
        'Access-Control-Allow-Headers',
        [
          'Content-Type',
          'Authorization',
          'ngrok-skip-browser-warning',
          'Accept',
          'Origin',
          'X-Requested-With',
        ].join(', '),
      );
    }
    res.setHeader('Access-Control-Max-Age', '86400');
    res.sendStatus(204);
  };
}

async function bootstrap() {
  assertRequiredEnv();
  const app = await NestFactory.create(AppModule, { rawBody: true });
  const configService = app.get(ConfigService);

  const frontendUrl = normalizeOrigin(
    configService.get<string>('frontendUrl') ?? 'http://localhost:4200',
  );
  const extraOrigins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((s) => normalizeOrigin(s))
    .filter(Boolean);

  /**
   * CORS allowlist (backend / infra — change here or via env, then restart/redeploy):
   * - `FRONTEND_URL` (from Config) and `CORS_ORIGINS` (comma-separated) are merged in.
   * - Use the exact SPA origin: scheme + host; trailing slashes are stripped by `normalizeOrigin`.
   * - `enableCors` + `preflightCorsMiddleware` apply to all routes, including OPTIONS for
   *   `POST /api/v1/auth/login` and every other `/api/v1/*` path (Nest does not need per-route CORS).
   * - If ngrok returns HTML for OPTIONS, fix the tunnel / ngrok header; the allowlist alone cannot fix that.
   */
  const allowedOrigins = new Set<string>([
    'https://autoconvo-lgpj.onrender.com',
    'http://localhost:4200',
    'https://localhost:4200',
    frontendUrl,
    ...extraOrigins,
  ]);

  /** Dev/ngrok only: reflect any Origin. Do not set in production. */
  const corsAllowAll = process.env.CORS_ALLOW_ALL === 'true';
  if (corsAllowAll) {
    console.warn(
      'CORS_ALLOW_ALL is enabled — any website can call this API with credentials. Use only for local/ngrok.',
    );
  }

  app.use(preflightCorsMiddleware(allowedOrigins, corsAllowAll));

  app.enableCors({
    origin: corsAllowAll
      ? true
      : (
          origin: string | undefined,
          callback: (err: Error | null, allow?: boolean) => void,
        ) => {
          if (!origin) {
            callback(null, true);
            return;
          }
          if (allowedOrigins.has(normalizeOrigin(origin))) {
            callback(null, true);
            return;
          }
          callback(null, false);
        },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'ngrok-skip-browser-warning',
      'Accept',
      'Origin',
      'X-Requested-With',
    ],
    preflightContinue: false,
    optionsSuccessStatus: 204,
  });

  /** Hint for debugging; ngrok free still requires the *client* to send `ngrok-skip-browser-warning` on requests. */
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('ngrok-skip-browser-warning', 'true');
    next();
  });

  app.setGlobalPrefix('api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`🚀 Backend running on http://localhost:${port}/api/v1`);
}

void bootstrap().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
