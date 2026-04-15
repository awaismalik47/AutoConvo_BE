import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AnalyticsService } from './analytics.service';
import { AnalyticsController } from './analytics.controller';
import { Message, MessageSchema } from '../messages/schemas/message.schema';
import { Contact, ContactSchema } from '../contacts/schemas/contact.schema';
import {
  Broadcast,
  BroadcastSchema,
} from '../broadcasts/schemas/broadcast.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Message.name, schema: MessageSchema },
      { name: Contact.name, schema: ContactSchema },
      { name: Broadcast.name, schema: BroadcastSchema },
    ]),
  ],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
})
export class AnalyticsModule {}
