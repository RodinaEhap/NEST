import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  Comment,
  CommentDocument,
} from './schemas/comment.schema';

@Injectable()
export class CommentRepository {
  constructor(
    @InjectModel(Comment.name)
    private readonly commentModel: Model<Comment>,
  ) {}

  create(data: {
    post_id: string;
    sender_id: string;
    content: string;
    parent_id?: string | null;
  }): Promise<CommentDocument> {
    return new this.commentModel(data).save();
  }

  findById(id: string): Promise<CommentDocument | null> {
    return this.commentModel.findById(id).exec();
  }

  findMain(post_id: string): Promise<CommentDocument[]> {
    return this.commentModel
      .find({ post_id, parent_id: null })
      .sort({ createdAt: -1 })
      .exec();
  }

  findReplies(comment_id: string): Promise<CommentDocument[]> {
    return this.commentModel
      .find({ parent_id: comment_id })
      .sort({ createdAt: 1 })
      .exec();
  }

  findChildren(parentIds: string[]): Promise<CommentDocument[]> {
    return this.commentModel
      .find({ parent_id: { $in: parentIds } })
      .select('_id')
      .exec();
  }

  async update(
    id: string,
    content: string,
  ): Promise<CommentDocument | null> {
    return this.commentModel
      .findByIdAndUpdate(id, { content }, { new: true })
      .exec();
  }

  async softDeleteMany(ids: string[]): Promise<void> {
    await this.commentModel.updateMany(
      { _id: { $in: ids } },
      { isDeleted: true, deletedAt: new Date() },
    ).exec();
  }
}
