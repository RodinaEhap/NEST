import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserRole } from '../users/user-role';
import { PostDocument } from './post.schema';
import { PostRepository } from './post.repository';

export type PostResponse = {
  id: string;
  content: string;
  owner_id: string;
  createdAt?: Date;
};

@Injectable()
export class PostService {
  constructor(private readonly postRepository: PostRepository) {}

  async create(ownerId: string, content: string): Promise<PostResponse> {
    return this.toResponse(
      await this.postRepository.create(ownerId, content),
    );
  }

  async findAll(): Promise<PostResponse[]> {
    const posts = await this.postRepository.findAll();
    return posts.map((post) => this.toResponse(post));
  }

  async findById(id: string): Promise<PostResponse> {
    const post = await this.postRepository.findById(id);
    if (!post) {
      throw new NotFoundException('Post not found');
    }
    return this.toResponse(post);
  }

  async softDelete(
    id: string,
    userId: string,
    role: UserRole,
  ): Promise<void> {
    const post = await this.postRepository.findById(id);
    if (!post) {
      throw new NotFoundException('Post not found');
    }
    if (post.owner_id.toString() !== userId && role !== 'admin') {
      throw new ForbiddenException('You cannot delete this post');
    }
    await this.postRepository.softDelete(id);
  }

  private toResponse(post: PostDocument): PostResponse {
    return {
      id: post.id,
      content: post.content,
      owner_id: post.owner_id.toString(),
      createdAt: post.createdAt,
    };
  }
}
