import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { WebhooksService } from './webhooks.service';
import { WebhooksController } from './webhooks.controller';
import { User, UserSchema } from '../users/schemas/user.schema';
import { MessagesModule } from '../messages/messages.module';
import { ChatbotModule } from '../chatbot/chatbot.module';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
    MessagesModule,
    ChatbotModule,
  ],
  controllers: [WebhooksController],
  providers: [WebhooksService],
})
export class WebhooksModule {}
