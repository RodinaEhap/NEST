# NestJS Social Backend Plan

This document is the tracked architecture and behavior plan. It contains no
personal/internal notes or secrets.

## 1. Schema Design

### User

- `name`: required trimmed string.
- `email`: required unique lowercase trimmed string.
- `password`: required hashed string, excluded from normal queries.
- `role`: `user` or `admin`, default `user`.
- `emailVerified`: boolean, default `false`.
- `isFrozen`: boolean, default `false`.
- `frozenAt`: optional date.
- `isDeleted`: boolean, default `false`.
- `deletedAt`: optional date.
- `avatarUrl`: optional string.
- `credentialsChangedAt`: optional timestamp used to invalidate older tokens.
- `createdAt` / `updatedAt`: Mongoose timestamps.

### Post

- `content`: required trimmed string.
- `owner_id`: required ObjectId reference to `User`.
- `isDeleted`: boolean, default `false`.
- `deletedAt`: optional date.
- `createdAt` / `updatedAt`: Mongoose timestamps.
- Normal find hooks exclude soft-deleted posts.

### Comment / Reply

Comments and replies use one `Comment` collection:

- `post_id`: required ObjectId.
- `sender_id`: required ObjectId reference to `User`.
- `content`: required trimmed string.
- `parent_id`: optional ObjectId reference to `Comment`; `null` means a main
  comment.
- `isDeleted`: boolean, default `false`.
- `deletedAt`: optional date.
- `createdAt` / `updatedAt`: timestamps.

Main comments have `parent_id: null`. Replies have `parent_id` set to the
comment ID. Replies may not be nested under replies.

### Notification

- `recipient_id`: required ObjectId reference to `User`.
- `sender_id`: required ObjectId reference to `User`.
- `comment_id`: required ObjectId reference to `Comment`.
- `post_id`: required ObjectId.
- `type`: `comment` or `reply`.
- `is_seen`: boolean, default `false`.
- `createdAt` / `updatedAt`: timestamps.

Notifications are created only when `sender_id !== recipient_id`.

### OTP / Reset State

- `emailVerificationOtpHash`: hashed 6-digit OTP, hidden by default.
- `emailVerificationOtpExpiresAt`: expiration date, hidden by default.
- `emailVerificationOtpAttempts`: failed attempt count, hidden by default.
- `passwordResetOtpHash`: hashed 6-digit OTP, hidden by default.
- `passwordResetOtpExpiresAt`: expiration date, hidden by default.
- `passwordResetOtpAttempts`: failed attempt count, hidden by default.
- OTPs are hashed with SHA-256 and compared safely.
- OTP lifetime is 10 minutes.
- Each OTP is invalidated after 5 wrong attempts.

### Freeze / Soft Delete

- Freeze is a reversible `isFrozen` flag with `frozenAt`.
- Soft delete is `isDeleted` with `deletedAt`.
- Normal find hooks exclude soft-deleted users.
- Existing active sessions are revoked when an account is frozen or deleted.

## 2. Endpoints & Roles

### Auth

- `POST /auth/register`: public signup; creates a user and sends OTP.
- `POST /auth/confirm-email`: public OTP confirmation.
- `POST /auth/resend-confirmation`: public resend.
- `POST /auth/login`: public login; returns access + refresh JWT.
- `POST /auth/refresh`: public refresh-token rotation.
- `POST /auth/forgot-password`: public, generic response.
- `POST /auth/reset-password`: public OTP reset.
- `POST /auth/logout`: authenticated; revokes access and optional refresh
  token.
- `POST /auth/update-password`: authenticated password change.

### User

- `GET /users/me`: authenticated profile.
- `PATCH /users/me`: authenticated profile update.
- `PATCH /users/me/password`: authenticated password change.
- `POST /users/me/avatar`: authenticated avatar upload.
- `DELETE /users/me`: authenticated soft delete.
- `GET /users`: admin only.
- `GET /users/:id`: admin only.
- `PATCH /users/:id`: admin only.
- `DELETE /users/:id`: admin only.
- `PATCH /users/:id/freeze`: admin only.

No public `POST /users` route exists; signup is only
`POST /auth/register`.

### Post

- `POST /posts`: authenticated create.
- `GET /posts`: public list of active posts.
- `GET /posts/:id`: public active-post lookup.
- `DELETE /posts/:id`: post owner or admin; soft delete.

### Comment & Reply

- `POST /comments`: authenticated; create main comment or reply.
- `GET /comments?post_id=...`: public or authenticated read of main comments.
- `GET /comments/:id/replies`: public or authenticated replies.
- `PATCH /comments/:id`: comment owner only.
- `DELETE /comments/:id`: comment owner, post owner, or admin.

Deleting a main comment cascade-deletes its replies and associated
notifications. Deleting a reply deletes its notification only.

### Notification

- `GET /notifications`: authenticated current-user notifications.
- `GET /notifications/unseen-count`: authenticated unseen count.
- `PATCH /notifications/:id/seen`: authenticated owner only.
- `PATCH /notifications/seen-all`: authenticated current user.
- `DELETE /notifications/:id`: authenticated owner only.

### GraphQL

The GraphQL layer uses the same services and authorization rules:

- `me`: current user profile.
- `comments(post_id)`: main comments.
- `replies(comment_id)`: replies.
- `notifications`: current-user notifications.
- `createComment(input)`: authenticated.
- `updateComment(id, input)`: owner only.
- `deleteComment(id)`: owner/post owner/admin.
- `markNotificationSeen(id)`: owner only.

GraphQL `Comment.replies` is a non-null array and is always `[]` when a
comment has no replies.

## 3. DTOs & Validation

- Use `class-validator` DTO classes with `ValidationPipe`.
- `whitelist: true`, `forbidNonWhitelisted: true`, and `transform: true`.
- Use custom `IsNotBlank` decorator for required text.
- Use a custom Zod pipe for route params and query values.
- Validate ObjectIds before repository calls.
- Use `@Transform()` for email normalization.
- Validate OTP as exactly 6 digits.
- Validate password length and reject weak/blank values.
- Reject unknown fields and invalid enum values.
- `CreateCommentDto` requires `post_id` and `content`, with optional
  `parent_id`.
- `UpdateCommentDto` requires nonblank `content`.
- GraphQL arguments validate ObjectIds and nonblank content before service
  calls.
- Notification update uses no request body for seen actions.
- GraphQL inputs use the same validation conventions where supported.

## 4. Business Logic & Edge Cases

1. Signup always creates a user with `role: user`, hashes the password via
   Mongoose pre-save hook, and sends a confirmation OTP.
2. Unverified users cannot log in. Confirmation OTPs are single-use and expire
   after 10 minutes.
3. Invalid or expired OTP returns `400`; a missing user is handled with a
   generic response for forgot-password/resend flows.
4. Login rejects invalid credentials, frozen accounts, deleted accounts, and
   unverified email.
5. Access and refresh tokens have separate secrets and token types.
6. Refresh tokens are rotated and reused tokens are revoked.
7. Redis stores revoked JWT IDs with TTL. If Redis is unavailable, auth
   revocation fails explicitly rather than silently succeeding.
8. Logout revokes access and optional refresh token.
9. Frozen/deleted users cannot authenticate or refresh.
10. Access-token role checks use the current database role, so demotion takes
    effect before token expiry.
11. Admin password changes set `credentialsChangedAt`, invalidating older
    tokens.
12. `DELETE /users/:id` and `DELETE /users/me` both soft-delete.
13. Post deletion is soft deletion and comments cannot be created on a
    soft-deleted post.
14. Avatar uploads are MIME-filtered, content-verified with magic bytes,
    assigned extensions from the allowed MIME type, and rejected files are
    deleted.
15. Public auth endpoints are rate-limited with `@nestjs/throttler`.
16. Startup validates required environment variables and reports all missing
    names.
17. `AVATAR_STORAGE` and S3 variables are intentionally unsupported; avatars
    use local disk storage only.
18. Comment updates require ownership.
19. Comment deletion requires comment ownership, post ownership, or admin.
20. Replies cannot be nested under another reply.
21. Deleting a main comment cascade-deletes replies and their notifications.
22. Notification creation skips self-notifications.
23. Notification reads are scoped to the authenticated user.
24. Seen updates are owner-only and `seen-all` updates only current-user rows.
25. Cascade delete removes notifications tied to deleted comments.
26. GraphQL resolves through the same services and authorization behavior as
    REST.
