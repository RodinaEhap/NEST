import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Query, Types } from 'mongoose';

export type CommentDocument = HydratedDocument<Comment>;

@Schema({ timestamps: true })
export class Comment {
  @Prop({
    type: Types.ObjectId,
    ref: 'Post',
    required: true,
  })
  post_id!: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    required: true,
  })
  sender_id!: Types.ObjectId;

  @Prop({ required: true, trim: true })
  content!: string;

  @Prop({
    type: Types.ObjectId,
    ref: 'Comment',
    default: null,
  })
  parent_id?: Types.ObjectId | null;

  @Prop({ default: false })
  isDeleted!: boolean;

  @Prop()
  deletedAt?: Date;

  createdAt!: Date;
  updatedAt!: Date;
}

export const CommentSchema = SchemaFactory.createForClass(Comment);

CommentSchema.pre(/^find/, function (
  this: Query<CommentDocument, CommentDocument>,
) {
  if (!this.getOptions().includeDeleted) {
    this.where({ isDeleted: { $ne: true } });
  }
});
