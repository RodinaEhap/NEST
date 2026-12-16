import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CreateUserDto } from './dto/create-user.dto';
import { UserRole } from './user-role';
import { UserService, UserResponse } from './user.service';
import { ZodValidationPipe } from './validation/zod-validation.pipe';

const userRoleSchema = z.enum(['user', 'admin']).optional();

@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post()
  create(@Body() user: CreateUserDto): Promise<UserResponse> {
    return this.userService.create(user);
  }

  @Get()
  findAll(
    @Query('role', new ZodValidationPipe(userRoleSchema)) role?: UserRole,
  ): Promise<UserResponse[]> {
    return this.userService.findAll(role);
  }
}
