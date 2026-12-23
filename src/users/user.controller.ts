import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { existsSync, mkdirSync } from 'fs';
import { readFile, unlink } from 'fs/promises';
import { join } from 'path';
import { z } from 'zod';
import { AuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { User } from '../auth/decorators/user.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { JwtPayload } from '../auth/auth.service';
import { UpdatePasswordDto } from '../auth/dto/update-password.dto';
import { FreezeUserDto } from './dto/freeze-user.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserRole } from './user-role';
import { UserService, UserResponse } from './user.service';
import { ZodValidationPipe } from './validation/zod-validation.pipe';

const userRoleSchema = z.enum(['user', 'admin']).optional();
const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid user id');

const avatarExtensions: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const avatarStorage = diskStorage({
  destination: (_request, _file, callback) => {
    const destination = join(
      process.cwd(),
      process.env.AVATAR_UPLOAD_PATH ?? 'uploads/avatars',
    );
    if (!existsSync(destination)) {
      mkdirSync(destination, { recursive: true });
    }
    callback(null, destination);
  },
  filename: (_request, file, callback) => {
    const suffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    callback(null, `${suffix}${avatarExtensions[file.mimetype] ?? '.bin'}`);
  },
});

@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('admin')
  findAll(
    @Query('role', new ZodValidationPipe(userRoleSchema)) role?: UserRole,
  ): Promise<UserResponse[]> {
    return this.userService.findAll(role);
  }

  @Get('me')
  @UseGuards(AuthGuard)
  getProfile(@User() user: JwtPayload): Promise<UserResponse> {
    return this.userService.findById(user.sub);
  }

  @Get(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('admin')
  findById(
    @Param('id', new ZodValidationPipe(objectIdSchema)) id: string,
  ): Promise<UserResponse> {
    return this.userService.findById(id);
  }

  @Patch('me')
  @UseGuards(AuthGuard)
  updateProfile(
    @User() user: JwtPayload,
    @Body() updates: UpdateProfileDto,
  ): Promise<UserResponse> {
    return this.userService.updateProfile(user.sub, updates);
  }

  @Patch(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('admin')
  update(
    @Param('id', new ZodValidationPipe(objectIdSchema)) id: string,
    @Body() updates: UpdateUserDto,
  ): Promise<UserResponse> {
    return this.userService.update(id, updates);
  }

  @Delete('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthGuard)
  softDeleteMe(@User() user: JwtPayload): Promise<void> {
    return this.userService.softDelete(user.sub);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('admin')
  remove(
    @Param('id', new ZodValidationPipe(objectIdSchema)) id: string,
  ): Promise<void> {
    return this.userService.remove(id);
  }

  @Patch('me/password')
  @UseGuards(AuthGuard)
  changePassword(
    @User() user: JwtPayload,
    @Body() password: UpdatePasswordDto,
  ): Promise<UserResponse> {
    return this.userService.changePassword(
      user.sub,
      password.currentPassword,
      password.newPassword,
    );
  }

  @Post('me/avatar')
  @UseGuards(AuthGuard)
  @UseInterceptors(
    FileInterceptor('avatar', {
      storage: avatarStorage,
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_request, file, callback) =>
        callback(
          null,
          ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype),
        ),
    }),
  )
  async updateAvatar(
    @User() user: JwtPayload,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<UserResponse> {
    if (!file) {
      throw new BadRequestException(
        'Avatar is required and must be a JPEG, PNG, or WebP image',
      );
    }
    await this.verifyAvatarFile(file);
    try {
      return await this.userService.updateAvatar(
        user.sub,
        `/uploads/avatars/${file.filename}`,
      );
    } catch (error) {
      await unlink(file.path);
      throw error;
    }
  }

  @Patch(':id/freeze')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('admin')
  freeze(
    @Param('id', new ZodValidationPipe(objectIdSchema)) id: string,
    @Body() body: FreezeUserDto,
  ): Promise<UserResponse> {
    return this.userService.freeze(id, body.isFrozen);
  }

  private async verifyAvatarFile(file: Express.Multer.File): Promise<void> {
    const content = await readFile(file.path);

    const valid =
      (file.mimetype === 'image/jpeg' &&
        content.length >= 3 &&
        content[0] === 0xff &&
        content[1] === 0xd8 &&
        content[2] === 0xff) ||
      (file.mimetype === 'image/png' &&
        content.length >= 8 &&
        content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) ||
      (file.mimetype === 'image/webp' &&
        content.length >= 12 &&
        content.subarray(0, 4).toString('ascii') === 'RIFF' &&
        content.subarray(8, 12).toString('ascii') === 'WEBP');

    if (!valid) {
      await unlink(file.path);
      throw new BadRequestException('Avatar content is not a valid image');
    }
  }
}
