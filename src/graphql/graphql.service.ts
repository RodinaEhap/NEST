import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  buildSchema,
  ExecutionResult,
  graphql,
  GraphQLSchema,
} from 'graphql';
import { AuthService, JwtPayload } from '../auth/auth.service';
import {
  CommentResponse,
  CommentService,
} from '../comments/comment.service';
import {
  NotificationResponse,
  NotificationService,
} from '../notifications/notification.service';
import { UserResponse, UserService } from '../users/user.service';
import { z } from 'zod';

type GraphQLContext = {
  user?: JwtPayload;
};

type GraphQLArgs = Record<string, unknown>;

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/);
const nonBlankSchema = z.string().trim().min(1);

const schema: GraphQLSchema = buildSchema(`
  type User {
    id: ID!
    name: String!
    email: String!
    role: String!
    emailVerified: Boolean!
    avatarUrl: String
  }

  type Comment {
    id: ID!
    post_id: ID!
    sender_id: ID!
    content: String!
    parent_id: ID
    createdAt: String
    replies: [Comment!]!
  }

  type Notification {
    id: ID!
    recipient_id: ID!
    sender_id: ID!
    comment_id: ID!
    post_id: ID!
    type: String!
    is_seen: Boolean!
    createdAt: String
  }

  type NotificationList {
    notifications: [Notification!]!
    unseenCount: Int!
  }

  type Query {
    me: User!
    comments(post_id: ID!): [Comment!]!
    replies(comment_id: ID!): [Comment!]!
    notifications: NotificationList!
  }

  type Mutation {
    createComment(post_id: ID!, content: String!, parent_id: ID): Comment!
    updateComment(id: ID!, content: String!): Comment!
    deleteComment(id: ID!): Boolean!
    markNotificationSeen(id: ID!): Notification!
    markAllNotificationsSeen: Boolean!
    deleteNotification(id: ID!): Boolean!
  }
`);

@Injectable()
export class GraphqlService {
  constructor(
    private readonly authService: AuthService,
    private readonly userService: UserService,
    private readonly commentService: CommentService,
    private readonly notificationService: NotificationService,
  ) {}

  async execute(
    source: string,
    variables: Record<string, unknown> | undefined,
    authorization?: string,
  ): Promise<ExecutionResult> {
    const context = await this.createContext(authorization);
    const rootValue = {
      me: (): Promise<UserResponse> =>
        this.userService.findById(this.requireAuth(context).sub),
      comments: (args: GraphQLArgs): Promise<CommentResponse[]> =>
        this.commentService.findMain(this.requireObjectId(args.post_id, 'post_id')),
      replies: (args: GraphQLArgs): Promise<CommentResponse[]> =>
        this.commentService.findReplies(
          this.requireObjectId(args.comment_id, 'comment_id'),
        ),
      notifications: async (): Promise<{
        notifications: NotificationResponse[];
        unseenCount: number;
      }> => {
        const userId = this.requireAuth(context).sub;
        const [notifications, unseenCount] = await Promise.all([
          this.notificationService.findByUser(userId),
          this.notificationService.countUnseen(userId),
        ]);
        return { notifications, unseenCount };
      },
      createComment: (args: GraphQLArgs): Promise<CommentResponse> =>
        this.commentService.create(
          this.requireAuth(context).sub,
          this.requireObjectId(args.post_id, 'post_id'),
          this.requireNonBlank(args.content, 'content'),
          args.parent_id
            ? this.requireObjectId(args.parent_id, 'parent_id')
            : undefined,
        ),
      updateComment: (args: GraphQLArgs): Promise<CommentResponse> =>
        this.commentService.update(
          this.requireAuth(context).sub,
          this.requireObjectId(args.id, 'id'),
          this.requireNonBlank(args.content, 'content'),
        ),
      deleteComment: async (args: GraphQLArgs): Promise<boolean> => {
        const user = this.requireAuth(context);
        await this.commentService.delete(
          user.sub,
          user.role,
          this.requireObjectId(args.id, 'id'),
        );
        return true;
      },
      markNotificationSeen: (
        args: GraphQLArgs,
      ): Promise<NotificationResponse> =>
        this.notificationService.markSeen(
          String(args.id),
          this.requireAuth(context).sub,
        ),
      markAllNotificationsSeen: async (): Promise<boolean> => {
        await this.notificationService.markAllSeen(
          this.requireAuth(context).sub,
        );
        return true;
      },
      deleteNotification: async (
        args: GraphQLArgs,
      ): Promise<boolean> => {
        await this.notificationService.delete(
          String(args.id),
          this.requireAuth(context).sub,
        );
        return true;
      },
    };

    return graphql({
      schema,
      source,
      variableValues: variables,
      contextValue: context,
      rootValue,
    });
  }

  private async createContext(
    authorization?: string,
  ): Promise<GraphQLContext> {
    if (!authorization) {
      return {};
    }
    const [scheme, token] = authorization.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      throw new UnauthorizedException('Authentication token is invalid');
    }
    return {
      user: await this.authService.verifyAccessToken(token),
    };
  }

  private requireAuth(context: GraphQLContext): JwtPayload {
    if (!context.user) {
      throw new UnauthorizedException('Authentication required');
    }
    return context.user;
  }

  private requireObjectId(value: unknown, field: string): string {
    const result = objectIdSchema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException(`${field} must be a valid ObjectId`);
    }
    return result.data;
  }

  private requireNonBlank(value: unknown, field: string): string {
    const result = nonBlankSchema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException(`${field} must not be blank`);
    }
    return result.data;
  }
}
