import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from '../auth/auth.guard';
import { JwtPayload } from '../auth/auth.service';
import { User } from '../auth/decorators/user.decorator';
import { ZodValidationPipe } from '../users/validation/zod-validation.pipe';
import {
  NotificationResponse,
  NotificationService,
} from './notification.service';

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');

@Controller('notifications')
export class NotificationController {
  constructor(
    private readonly notificationService: NotificationService,
  ) {}

  @Get()
  @UseGuards(AuthGuard)
  findAll(
    @User() user: JwtPayload,
  ): Promise<NotificationResponse[]> {
    return this.notificationService.findByUser(user.sub);
  }

  @Get('unseen-count')
  @UseGuards(AuthGuard)
  countUnseen(@User() user: JwtPayload): Promise<{ count: number }> {
    return this.notificationService
      .countUnseen(user.sub)
      .then((count) => ({ count }));
  }

  @Patch('seen-all')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  markAllSeen(
    @User() user: JwtPayload,
  ): Promise<{ message: string }> {
    return this.notificationService
      .markAllSeen(user.sub)
      .then(() => ({ message: 'Notifications marked as seen' }));
  }

  @Patch(':id/seen')
  @UseGuards(AuthGuard)
  markSeen(
    @User() user: JwtPayload,
    @Param('id', new ZodValidationPipe(objectIdSchema)) id: string,
  ): Promise<NotificationResponse> {
    return this.notificationService.markSeen(id, user.sub);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthGuard)
  delete(
    @User() user: JwtPayload,
    @Param('id', new ZodValidationPipe(objectIdSchema)) id: string,
  ): Promise<void> {
    return this.notificationService.delete(id, user.sub);
  }
}
