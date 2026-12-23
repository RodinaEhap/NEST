import 'reflect-metadata';
jest.mock('@nestjs/jwt', () => ({
  JwtService: class {},
}));
import {
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { ThrottlerModule } from '@nestjs/throttler';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'fs';
import { join } from 'path';
import request = require('supertest');
import { AuthController } from '../src/auth/auth.controller';
import { AuthGuard } from '../src/auth/auth.guard';
import { AuthService } from '../src/auth/auth.service';
import { RolesGuard } from '../src/auth/roles.guard';
import { CommentController } from '../src/comments/comment.controller';
import { CommentRepository } from '../src/comments/comment.repository';
import { CommentService } from '../src/comments/comment.service';
import { Post } from '../src/posts/post.schema';
import { PostController } from '../src/posts/post.controller';
import { PostRepository } from '../src/posts/post.repository';
import { PostService } from '../src/posts/post.service';
import { GraphqlService } from '../src/graphql/graphql.service';
import { NotificationService } from '../src/notifications/notification.service';
import { UserController } from '../src/users/user.controller';
import { UserRepository } from '../src/users/user.repository';
import { UserService } from '../src/users/user.service';
import { validateEnvironment } from '../src/config/env.validation';

const userId = '507f1f77bcf86cd799439011';
const postId = '507f1f77bcf86cd799439012';
const commentId = '507f1f77bcf86cd799439013';

describe('startup environment validation', () => {
  it('names every missing required environment key', () => {
    expect(() =>
      validateEnvironment({ DB_URI: 'mongodb://localhost/test' }),
    ).toThrow(
      'Missing required environment variables: JWT_SECRET, JWT_REFRESH_SECRET, REDIS_URI, SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, EMAIL_FROM, AVATAR_UPLOAD_PATH',
    );
  });
});

describe('avatar upload verification', () => {
  const uploadPath = join('test', 'uploads', 'avatars');
  let app: INestApplication;
  const updateAvatar = jest.fn();

  beforeAll(async () => {
    process.env.AVATAR_UPLOAD_PATH = uploadPath;
    const moduleRef = await Test.createTestingModule({
      controllers: [UserController],
      providers: [
        { provide: UserService, useValue: { updateAvatar } },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({
        canActivate(context: { switchToHttp(): { getRequest(): unknown } }) {
          const request = context.switchToHttp().getRequest() as {
            user: { sub: string; role: string };
          };
          request.user = { sub: userId, role: 'user' };
          return true;
        },
      })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    rmSync(join(process.cwd(), uploadPath), { recursive: true, force: true });
    delete process.env.AVATAR_UPLOAD_PATH;
  });

  it('rejects x.html sent as image/png and deletes it', async () => {
    updateAvatar.mockResolvedValue({ id: userId });
    await request(app.getHttpServer())
      .post('/users/me/avatar')
      .attach('avatar', Buffer.from('<html>not an image</html>'), {
        filename: 'x.html',
        contentType: 'image/png',
      })
      .expect(400);

    expect(updateAvatar).not.toHaveBeenCalled();
    const directory = join(process.cwd(), uploadPath);
    expect(existsSync(directory)).toBe(true);
    expect(readdirSync(directory)).toHaveLength(0);
  });

  it('derives a png extension from the allowed type', async () => {
    updateAvatar.mockResolvedValue({ id: userId });
    const png = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    await request(app.getHttpServer())
      .post('/users/me/avatar')
      .attach('avatar', png, {
        filename: 'x.html',
        contentType: 'image/png',
      })
      .expect(201);

    expect(updateAvatar).toHaveBeenCalledWith(
      userId,
      expect.stringMatching(/^\/uploads\/avatars\/.+\.png$/),
    );
  });
});

describe('auth throttling and OTP attempts', () => {
  let app: INestApplication;
  const register = jest.fn();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 10 }]),
      ],
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: { register } },
        { provide: UserService, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rate-limits public register requests', async () => {
    register.mockResolvedValue({ message: 'ok' });
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Test',
          email: `test${attempt}@example.com`,
          password: 'password123',
        })
        .expect(201);
    }
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Test',
        email: 'test5@example.com',
        password: 'password123',
      })
      .expect(429);
  });

  it('records wrong OTP attempts and invalidates at five', async () => {
    let attempts = 0;
    const userService = {
      findByEmailForOtp: jest.fn().mockResolvedValue({
        id: userId,
        otpHash: 'hash',
        otpExpiresAt: new Date(Date.now() + 60_000),
        isDeleted: false,
      }),
      recordFailedOtp: jest.fn().mockImplementation(() => {
        attempts += 1;
        if (attempts === 5) {
          userService.findByEmailForOtp.mockResolvedValue({
            id: userId,
            isDeleted: false,
          });
        }
        return attempts;
      }),
    };
    const authService = new AuthService(
      userService as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { verify: () => false, generate: () => '123456', hash: () => 'hash' } as never,
      {} as never,
    );

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(
        authService.confirmEmail({
          email: 'test@example.com',
          otp: '123456',
        }),
      ).rejects.toThrow('OTP is invalid or expired');
    }
    expect(userService.recordFailedOtp).toHaveBeenCalledTimes(5);
    await expect(
      authService.confirmEmail({
        email: 'test@example.com',
        otp: '123456',
      }),
    ).rejects.toThrow('OTP is invalid or expired');
  });
});

describe('comment validation and deleted posts', () => {
  let app: INestApplication;
  const commentService = {
    create: jest.fn(),
    findMain: jest.fn(),
    findReplies: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [CommentController],
      providers: [
        { provide: CommentService, useValue: commentService },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({
        canActivate(context: { switchToHttp(): { getRequest(): unknown } }) {
          const request = context.switchToHttp().getRequest() as {
            user: { sub: string; role: string };
          };
          request.user = { sub: userId, role: 'user' };
          return true;
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects blank content and invalid comment ObjectIds', async () => {
    await request(app.getHttpServer())
      .patch(`/comments/${commentId}`)
      .send({ content: '   ' })
      .expect(400);
    await request(app.getHttpServer())
      .patch('/comments/not-an-id')
      .send({ content: 'valid' })
      .expect(400);
  });

  it('rejects invalid post ObjectIds', async () => {
    await request(app.getHttpServer())
      .post('/comments')
      .send({ post_id: 'not-an-id', content: 'valid' })
      .expect(400);
  });

  it('returns 404 when creating on a soft-deleted post', async () => {
    const postModel = {
      findById: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue(null),
          }),
        }),
      }),
    };
    const moduleRef = await Test.createTestingModule({
      providers: [
        CommentService,
        { provide: CommentRepository, useValue: {} },
        { provide: NotificationService, useValue: {} },
        { provide: getModelToken(Post.name), useValue: postModel },
      ],
    }).compile();
    const service = moduleRef.get(CommentService);
    await expect(
      service.create(userId, postId, 'valid'),
    ).rejects.toThrow('Post not found');
  });
});

describe('GraphQL comment validation and arrays', () => {
  it('rejects blank content and invalid ObjectIds', async () => {
    const authService = {
      verifyAccessToken: jest.fn().mockResolvedValue({
        sub: userId,
        role: 'user',
      }),
    };
    const commentService = {
      update: jest.fn(),
      findReplies: jest.fn(),
    };
    const service = new GraphqlService(
      authService as never,
      {} as never,
      commentService as never,
      {} as never,
    );

    const blank = await service.execute(
      `mutation { updateComment(id: "${commentId}", content: "   ") { id } }`,
      undefined,
      'Bearer token',
    );
    expect(blank.errors).toBeDefined();

    const invalid = await service.execute(
      `mutation { updateComment(id: "bad", content: "valid") { id } }`,
      undefined,
      'Bearer token',
    );
    expect(invalid.errors).toBeDefined();
  });

  it('always returns an array for nested replies', async () => {
    const authService = {
      verifyAccessToken: jest.fn().mockResolvedValue({
        sub: userId,
        role: 'user',
      }),
    };
    const commentService = {
      findReplies: jest.fn().mockResolvedValue([
        {
          id: commentId,
          post_id: postId,
          sender_id: userId,
          content: 'reply',
          parent_id: commentId,
          replies: [],
        },
      ]),
    };
    const service = new GraphqlService(
      authService as never,
      {} as never,
      commentService as never,
      {} as never,
    );
    const result = await service.execute(
      `query { replies(comment_id: "${commentId}") { replies { id } } }`,
      undefined,
      'Bearer token',
    );

    expect(result.errors).toBeUndefined();
    expect(result.data?.replies).toEqual([{ replies: [] }]);
  });
});

describe('posts API', () => {
  let app: INestApplication;
  const repository = {
    create: jest.fn(),
    findAll: jest.fn(),
    findById: jest.fn(),
    softDelete: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PostController],
      providers: [
        PostService,
        { provide: PostRepository, useValue: repository },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({
        canActivate(context: { switchToHttp(): { getRequest(): unknown } }) {
          const request = context.switchToHttp().getRequest() as {
            user: { sub: string; role: string };
            headers: { 'x-role': string };
          };
          request.user = {
            sub: userId,
            role: request.headers['x-role'] === 'admin' ? 'admin' : 'user',
          };
          return true;
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates, lists, gets, and soft-deletes posts', async () => {
    const post = {
      id: postId,
      content: 'hello',
      owner_id: { toString: () => userId },
      createdAt: new Date(),
    };
    repository.create.mockResolvedValue(post);
    repository.findAll.mockResolvedValue([post]);
    repository.findById.mockResolvedValue(post);
    repository.softDelete.mockResolvedValue(post);

    await request(app.getHttpServer())
      .post('/posts')
      .send({ content: 'hello' })
      .expect(201);
    await request(app.getHttpServer()).get('/posts').expect(200);
    await request(app.getHttpServer()).get(`/posts/${postId}`).expect(200);
    await request(app.getHttpServer())
      .delete(`/posts/${postId}`)
      .expect(204);
    expect(repository.softDelete).toHaveBeenCalledWith(postId);
  });

  it('allows an admin to soft-delete another owner post', async () => {
    repository.findById.mockResolvedValue({
      owner_id: { toString: () => '507f1f77bcf86cd799439099' },
    });
    repository.softDelete.mockResolvedValue({});
    await request(app.getHttpServer())
      .delete(`/posts/${postId}`)
      .set('x-role', 'admin')
      .expect(204);
  });
});

describe('user authorization and deletion', () => {
  it('uses the current database role', async () => {
    const jwtService = {
      verifyAsync: jest.fn().mockResolvedValue({
        sub: userId,
        email: 'test@example.com',
        role: 'admin',
        jti: 'jti',
        type: 'access',
        iat: 1,
      }),
    };
    const userService = {
      findAuthState: jest.fn().mockResolvedValue({
        isDeleted: false,
        isFrozen: false,
        role: 'user',
      }),
    };
    const authService = new AuthService(
      userService as never,
      {} as never,
      jwtService as never,
      { getOrThrow: () => 'secret' } as never,
      {} as never,
      {} as never,
      { isRevoked: () => false } as never,
    );
    const payload = await authService.verifyAccessToken('token');
    expect(payload.role).toBe('user');
  });

  it('sets credentialsChangedAt for an admin password update', async () => {
    const saved = jest.fn();
    const user = {
      password: 'old',
      credentialsChangedAt: undefined,
      save: saved,
    };
    saved.mockImplementation(async () => user);
    const model = {
      findById: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(user),
      }),
    };
    const repository = new UserRepository(model as never);
    await repository.update(userId, { password: 'new' });
    expect(user.credentialsChangedAt).toBeInstanceOf(Date);
  });

  it('soft-deletes users for DELETE /users/:id', async () => {
    const repository = {
      softDelete: jest.fn().mockResolvedValue({ id: userId }),
      delete: jest.fn(),
    };
    const service = new UserService(repository as never, {} as never);
    await service.remove(userId);
    expect(repository.softDelete).toHaveBeenCalledWith(userId);
    expect(repository.delete).not.toHaveBeenCalled();
  });

  it('has no public POST /users route', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UserController],
      providers: [{ provide: UserService, useValue: {} }],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();
    const app = moduleRef.createNestApplication();
    await app.init();
    await request(app.getHttpServer()).post('/users').send({}).expect(404);
    await app.close();
  });
});
