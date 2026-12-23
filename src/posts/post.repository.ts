import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Post, PostDocument } from './post.schema';

@Injectable()
export class PostRepository {
  constructor(
    @InjectModel(Post.name) private readonly postModel: Model<Post>,
  ) {}

  create(ownerId: string, content: string): Promise<PostDocument> {
    return new this.postModel({ owner_id: ownerId, content }).save();
  }

  findAll(): Promise<PostDocument[]> {
    return this.postModel.find().sort({ createdAt: -1 }).exec();
  }

  findById(id: string): Promise<PostDocument | null> {
    return this.postModel.findById(id).exec();
  }

  softDelete(id: string): Promise<PostDocument | null> {
    return this.postModel
      .findByIdAndUpdate(
        id,
        { isDeleted: true, deletedAt: new Date() },
        { new: true },
      )
      .exec();
  }
}
