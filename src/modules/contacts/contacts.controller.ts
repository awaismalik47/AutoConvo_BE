import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  ParseIntPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ContactsService } from './contacts.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { UserDocument } from '../users/schemas/user.schema';
import { CreateContactDto } from './dto/create-contact.dto';

@UseGuards(JwtAuthGuard)
@Controller('contacts')
export class ContactsController {
  constructor(private contactsService: ContactsService) {}

  @Post()
  create(@CurrentUser() user: UserDocument, @Body() dto: CreateContactDto) {
    return this.contactsService.create(user._id.toString(), dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: UserDocument,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('tag') tag?: string,
    @Query('search') search?: string,
  ) {
    return this.contactsService.findAll(
      user._id.toString(),
      page,
      limit,
      tag,
      search,
    );
  }

  @Get('tags')
  getTags(@CurrentUser() user: UserDocument) {
    return this.contactsService.getAllTags(user._id.toString());
  }

  @Post('import')
  @UseInterceptors(FileInterceptor('file'))
  importCsv(
    @CurrentUser() user: UserDocument,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.contactsService.importFromCsv(user._id.toString(), file.buffer);
  }

  @Get(':id')
  findOne(@CurrentUser() user: UserDocument, @Param('id') id: string) {
    return this.contactsService.findOne(user._id.toString(), id);
  }

  @Put(':id')
  update(
    @CurrentUser() user: UserDocument,
    @Param('id') id: string,
    @Body() dto: Partial<CreateContactDto>,
  ) {
    return this.contactsService.update(user._id.toString(), id, dto);
  }

  @Delete(':id')
  delete(@CurrentUser() user: UserDocument, @Param('id') id: string) {
    return this.contactsService.delete(user._id.toString(), id);
  }
}
