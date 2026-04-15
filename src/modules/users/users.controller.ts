import { Controller, Get, Patch, Body, UseGuards } from '@nestjs/common';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { UserDocument } from './schemas/user.schema';

@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private usersService: UsersService) {}

  @Get('me')
  getProfile(@CurrentUser() user: UserDocument) {
    return user;
  }

  @Patch('me')
  updateProfile(
    @CurrentUser() user: UserDocument,
    @Body() body: { name?: string },
  ) {
    return this.usersService.updateProfile(user._id.toString(), body);
  }
}
