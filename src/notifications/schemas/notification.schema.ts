import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type NotificationDocument = HydratedDocument<Notification>;

@Schema({ timestamps: true })
export class Notification {
  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    required: true,
  })
  recipient_id!: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    required: true,
  })
  sender_id!: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: 'Comment',
    required: true,
  })
  comment_id!: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: 'Post',
    required: true,
  })
  post_id!: Types.ObjectId;

  @Prop({
    type: String,
    enum: ['comment', 'reply'],
    required: true,
  })
  type!: 'comment' | 'reply';

  @Prop({ default: false })
  is_seen!: boolean;

  createdAt!: Date;
  updatedAt!: Date;
}

export const NotificationSchema =
  SchemaFactory.createForClass(Notification);
