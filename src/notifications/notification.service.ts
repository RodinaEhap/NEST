import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NotificationDocument } from './schemas/notification.schema';
import { NotificationRepository } from './notification.repository';

export type NotificationResponse = {
  id: string;
  recipient_id: string;
  sender_id: string;
  comment_id: string;
  post_id: string;
  type: 'comment' | 'reply';
  is_seen: boolean;
  createdAt?: Date;
};

@Injectable()
export class NotificationService {
  constructor(
    private readonly notificationRepository: NotificationRepository,
  ) {}

  async createForComment(data: {
    recipient_id: string;
    sender_id: string;
    comment_id: string;
    post_id: string;
    type: 'comment' | 'reply';
  }): Promise<void> {
    if (data.recipient_id === data.sender_id) {
      return;
    }
    await this.notificationRepository.create(data);
  }

  async findByUser(userId: string): Promise<NotificationResponse[]> {
    const notifications =
      await this.notificationRepository.findByUser(userId);
    return notifications.map((notification) =>
      this.toResponse(notification),
    );
  }

  countUnseen(userId: string): Promise<number> {
    return this.notificationRepository.countUnseen(userId);
  }

  async markSeen(
    id: string,
    userId: string,
  ): Promise<NotificationResponse> {
    const notification =
      await this.notificationRepository.markSeen(id, userId);
    if (!notification) {
      throw new NotFoundException('Notification not found');
    }
    return this.toResponse(notification);
  }

  markAllSeen(userId: string): Promise<void> {
    return this.notificationRepository.markAllSeen(userId);
  }

  async delete(id: string, userId: string): Promise<void> {
    const deleted =
      await this.notificationRepository.delete(id, userId);
    if (!deleted) {
      throw new NotFoundException('Notification not found');
    }
  }

  deleteByCommentIds(commentIds: string[]): Promise<void> {
    return this.notificationRepository.deleteByCommentIds(commentIds);
  }

  private toResponse(
    notification: NotificationDocument,
  ): NotificationResponse {
    return {
      id: notification.id,
      recipient_id: notification.recipient_id.toString(),
      sender_id: notification.sender_id.toString(),
      comment_id: notification.comment_id.toString(),
      post_id: notification.post_id.toString(),
      type: notification.type,
      is_seen: notification.is_seen,
      createdAt: notification.createdAt,
    };
  }
}
