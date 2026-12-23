import {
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
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from '../auth/auth.guard';
import { JwtPayload } from '../auth/auth.service';
import { User } from '../auth/decorators/user.decorator';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';
import {
  CommentResponse,
  CommentService,
} from './comment.service';
import { ZodValidationPipe } from '../users/validation/zod-validation.pipe';

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');

@Controller('comments')
export class CommentController {
  constructor(private readonly commentService: CommentService) {}

  @Post()
  @UseGuards(AuthGuard)
  create(
    @User() user: JwtPayload,
    @Body() body: CreateCommentDto,
  ): Promise<CommentResponse> {
    return this.commentService.create(
      user.sub,
      body.post_id,
      body.content,
      body.parent_id,
    );
  }

  @Get()
  findMain(
    @Query('post_id', new ZodValidationPipe(objectIdSchema))
    post_id: string,
  ): Promise<CommentResponse[]> {
    return this.commentService.findMain(post_id);
  }

  @Get(':id/replies')
  findReplies(
    @Param('id', new ZodValidationPipe(objectIdSchema)) id: string,
  ): Promise<CommentResponse[]> {
    return this.commentService.findReplies(id);
  }

  @Patch(':id')
  @UseGuards(AuthGuard)
  update(
    @User() user: JwtPayload,
    @Param('id', new ZodValidationPipe(objectIdSchema)) id: string,
    @Body() body: UpdateCommentDto,
  ): Promise<CommentResponse> {
    return this.commentService.update(user.sub, id, body.content);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthGuard)
  delete(
    @User() user: JwtPayload,
    @Param('id', new ZodValidationPipe(objectIdSchema)) id: string,
  ): Promise<void> {
    return this.commentService.delete(user.sub, user.role, id);
  }
}
