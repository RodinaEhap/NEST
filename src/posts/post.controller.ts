import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from '../auth/auth.guard';
import { JwtPayload } from '../auth/auth.service';
import { User } from '../auth/decorators/user.decorator';
import { ZodValidationPipe } from '../users/validation/zod-validation.pipe';
import { CreatePostDto } from './dto/create-post.dto';
import { PostResponse, PostService } from './post.service';

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid post id');

@Controller('posts')
export class PostController {
  constructor(private readonly postService: PostService) {}

  @Post()
  @UseGuards(AuthGuard)
  create(
    @User() user: JwtPayload,
    @Body() body: CreatePostDto,
  ): Promise<PostResponse> {
    return this.postService.create(user.sub, body.content);
  }

  @Get()
  findAll(): Promise<PostResponse[]> {
    return this.postService.findAll();
  }

  @Get(':id')
  findById(
    @Param('id', new ZodValidationPipe(objectIdSchema)) id: string,
  ): Promise<PostResponse> {
    return this.postService.findById(id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthGuard)
  softDelete(
    @User() user: JwtPayload,
    @Param('id', new ZodValidationPipe(objectIdSchema)) id: string,
  ): Promise<void> {
    return this.postService.softDelete(id, user.sub, user.role);
  }
}
