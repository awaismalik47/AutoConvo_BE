import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BullModule } from '@nestjs/bull';
import { BroadcastsService } from './broadcasts.service';
import { BroadcastsController } from './broadcasts.controller';
import { BroadcastsProcessor } from './broadcasts.processor';
import { Broadcast, BroadcastSchema } from './schemas/broadcast.schema';
import { MessagesModule } from '../messages/messages.module';
import { ContactsModule } from '../contacts/contacts.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Broadcast.name, schema: BroadcastSchema },
    ]),
    BullModule.registerQueue({ name: 'broadcasts' }),
    MessagesModule,
    ContactsModule,
  ],
  controllers: [BroadcastsController],
  providers: [BroadcastsService, BroadcastsProcessor],
  exports: [BroadcastsService],
})
export class BroadcastsModule {}
