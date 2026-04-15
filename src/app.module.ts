import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerModule } from '@nestjs/throttler';
import { BullModule } from '@nestjs/bull';
import configuration from './config/configuration';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { MetaModule } from './modules/meta/meta.module';
import { WebhooksModule } from './modules/webhooks/webhooks.module';
import { MessagesModule } from './modules/messages/messages.module';
import { TemplatesModule } from './modules/templates/templates.module';
import { ContactsModule } from './modules/contacts/contacts.module';
import { BroadcastsModule } from './modules/broadcasts/broadcasts.module';
import { ChatbotModule } from './modules/chatbot/chatbot.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { BillingModule } from './modules/billing/billing.module';
import { HealthModule } from './health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.get<string>('database.uri'),
      }),
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const url = config.get<string>('redis.url');
        if (url?.length) {
          return { redis: url };
        }
        return {
          redis: {
            host: config.get<string>('redis.host'),
            port: config.get<number>('redis.port'),
            maxRetriesPerRequest: null,
          },
        };
      },
    }),
    AuthModule,
    UsersModule,
    MetaModule,
    WebhooksModule,
    MessagesModule,
    TemplatesModule,
    ContactsModule,
    BroadcastsModule,
    ChatbotModule,
    AnalyticsModule,
    BillingModule,
    HealthModule,
  ],
})
export class AppModule {}
