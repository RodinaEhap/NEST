import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  Notification,
  NotificationDocument,
} from './schemas/notification.schema';

@Injectable()
export class NotificationRepository {
  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<Notification>,
  ) {}

  create(data: {
    recipient_id: string;
    sender_id: string;
    comment_id: string;
    post_id: string;
    type: 'comment' | 'reply';
  }): Promise<NotificationDocument> {
    return new this.notificationModel(data).save();
  }

  findByUser(userId: string): Promise<NotificationDocument[]> {
    return this.notificationModel
      .find({ recipient_id: userId })
      .sort({ createdAt: -1 })
      .exec();
  }

  countUnseen(userId: string): Promise<number> {
    return this.notificationModel.countDocuments({
      recipient_id: userId,
      is_seen: false,
    }).exec();
  }

  markSeen(
    id: string,
    userId: string,
  ): Promise<NotificationDocument | null> {
    return this.notificationModel
      .findOneAndUpdate(
        { _id: id, recipient_id: userId },
        { is_seen: true },
        { new: true },
      )
      .exec();
  }

  markAllSeen(userId: string): Promise<void> {
    return this.notificationModel
      .updateMany(
        { recipient_id: userId, is_seen: false },
        { is_seen: true },
      )
      .exec()
      .then(() => undefined);
  }

  delete(
    id: string,
    userId: string,
  ): Promise<NotificationDocument | null> {
    return this.notificationModel
      .findOneAndDelete({ _id: id, recipient_id: userId })
      .exec();
  }

  deleteByCommentIds(commentIds: string[]): Promise<void> {
    return this.notificationModel
      .deleteMany({ comment_id: { $in: commentIds } })
      .exec()
      .then(() => undefined);
  }
}
