import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CommentsModule } from '../comments/comments.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { UsersModule } from '../users/users.module';
import { GraphqlController } from './graphql.controller';
import { GraphqlService } from './graphql.service';

@Module({
  imports: [
    AuthModule,
    CommentsModule,
    NotificationsModule,
    UsersModule,
  ],
  controllers: [GraphqlController],
  providers: [GraphqlService],
})
export class GraphqlModule {}
