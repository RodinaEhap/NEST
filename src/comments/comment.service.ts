import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { NotificationService } from '../notifications/notification.service';
import { Post } from '../posts/post.schema';
import { UserRole } from '../users/user-role';
import { CommentRepository } from './comment.repository';
import {
  CommentDocument,
} from './schemas/comment.schema';

export type CommentResponse = {
  id: string;
  post_id: string;
  sender_id: string;
  content: string;
  parent_id: string | null;
  createdAt?: Date;
  replies: CommentResponse[];
};

@Injectable()
export class CommentService {
  constructor(
    private readonly commentRepository: CommentRepository,
    private readonly notificationService: NotificationService,
    @InjectModel(Post.name)
    private readonly postModel: Model<Post>,
  ) {}

  async create(
    userId: string,
    post_id: string,
    content: string,
    parent_id?: string,
  ): Promise<CommentResponse> {
    const post = await this.postModel
      .findById(post_id)
      .select('owner_id')
      .lean()
      .exec();
    if (!post) {
      throw new NotFoundException('Post not found');
    }

    let recipientId = post.owner_id.toString();
    let type: 'comment' | 'reply' = 'comment';
    if (parent_id) {
      const parent = await this.commentRepository.findById(parent_id);
      if (
        !parent ||
        parent.post_id.toString() !== post_id ||
        parent.parent_id
      ) {
        throw new BadRequestException(
          'Parent comment is invalid or does not belong to this post',
        );
      }
      recipientId = parent.sender_id.toString();
      type = 'reply';
    }

    const comment = await this.commentRepository.create({
      post_id,
      sender_id: userId,
      content,
      parent_id: parent_id ?? null,
    });

    if (recipientId !== userId) {
      try {
        await this.notificationService.createForComment({
          recipient_id: recipientId,
          sender_id: userId,
          comment_id: comment.id,
          post_id,
          type,
        });
      } catch (error) {
        await this.commentRepository.softDeleteMany([comment.id]);
        throw error;
      }
    }

    return this.toResponse(comment);
  }

  async findMain(post_id: string): Promise<CommentResponse[]> {
    const comments = await this.commentRepository.findMain(post_id);
    return Promise.all(
      comments.map(async (comment) => ({
        ...this.toResponse(comment),
        replies: await this.findReplies(comment.id),
      })),
    );
  }

  async findReplies(comment_id: string): Promise<CommentResponse[]> {
    const comment = await this.commentRepository.findById(comment_id);
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }
    const replies = await this.commentRepository.findReplies(comment_id);
    return replies.map((reply) => this.toResponse(reply));
  }

  async update(
    userId: string,
    commentId: string,
    content: string,
  ): Promise<CommentResponse> {
    const comment = await this.commentRepository.findById(commentId);
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }
    if (comment.sender_id.toString() !== userId) {
      throw new ForbiddenException('You can only update your own comment');
    }

    const updated = await this.commentRepository.update(commentId, content);
    if (!updated) {
      throw new NotFoundException('Comment not found');
    }
    return this.toResponse(updated);
  }

  async delete(
    userId: string,
    role: UserRole,
    commentId: string,
  ): Promise<void> {
    const comment = await this.commentRepository.findById(commentId);
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    const post = await this.postModel
      .findById(comment.post_id)
      .select('owner_id')
      .lean()
      .exec();
    const isOwner = comment.sender_id.toString() === userId;
    const isPostOwner = post?.owner_id.toString() === userId;
    if (!isOwner && !isPostOwner && role !== 'admin') {
      throw new ForbiddenException('You cannot delete this comment');
    }

    const ids = await this.findCascadeIds(commentId);
    await this.commentRepository.softDeleteMany(ids);
    await this.notificationService.deleteByCommentIds(ids);
  }

  private async findCascadeIds(commentId: string): Promise<string[]> {
    const ids = [commentId];
    let parents = [commentId];
    while (parents.length > 0) {
      const children = await this.commentRepository.findChildren(parents);
      parents = children.map((child) => child.id);
      ids.push(...parents);
    }
    return ids;
  }

  private toResponse(comment: CommentDocument): CommentResponse {
    return {
      id: comment.id,
      post_id: comment.post_id.toString(),
      sender_id: comment.sender_id.toString(),
      content: comment.content,
      parent_id: comment.parent_id?.toString() ?? null,
      createdAt: comment.createdAt,
      replies: [],
    };
  }
}
