export default () => ({
  port: parseInt(process.env.PORT ?? '3000', 10) || 3000,
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:4200',
  database: {
    uri: process.env.MONGODB_URI,
  },
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  meta: {
    appId: process.env.META_APP_ID,
    appSecret: process.env.META_APP_SECRET,
    systemToken: process.env.META_SYSTEM_USER_TOKEN,
    webhookVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN,
    apiVersion: process.env.META_API_VERSION || 'v19.0',
    baseUrl: process.env.META_BASE_URL || 'https://graph.facebook.com',
    /** Must match Meta “Valid OAuth Redirect URIs” exactly when using GET /meta/oauth/callback */
    oauthRedirectUri: process.env.META_OAUTH_REDIRECT_URI,
  },
  redis: {
    /** Full URL from Render Redis, Upstash, etc. (preferred on PaaS) */
    url: process.env.REDIS_URL,
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: parseInt(process.env.REDIS_PORT ?? '6379', 10) || 6379,
  },
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
  },
});
