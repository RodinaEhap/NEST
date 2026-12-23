# NestJS Social Backend

NestJS 11, Mongoose, Redis, REST, and GraphQL backend.

## Architecture and plan

The repository's [PLAN.md](./PLAN.md) is tracked and documents the four
project sections:

1. **Schema Design** - User, Post, Comment, Notification, OTP, freeze, and
   soft-delete persistence.
2. **Endpoints & Roles** - REST and GraphQL routes, authentication, and
   owner/admin authorization.
3. **DTOs & Validation** - class-validator, Zod route validation,
   normalization, ObjectId checks, and nonblank text.
4. **Business Logic & Edge Cases** - OTP locking, token revocation, rate
   limiting, uploads, comment/post lifecycle, and GraphQL behavior.

`PLAN.md` is intended to remain tracked because it is the public architecture
and behavior summary. It contains no personal notes or environment secrets.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env`.

3. Add these required keys to `.env`:

   - `DB_URI`
   - `JWT_SECRET`
   - `JWT_REFRESH_SECRET`
   - `REDIS_URI`
   - `SMTP_HOST`
   - `SMTP_PORT`
   - `SMTP_SECURE`
   - `SMTP_USER`
   - `SMTP_PASS`
   - `EMAIL_FROM`
   - `AVATAR_UPLOAD_PATH`

   `PORT` and `CORS_ORIGIN` are optional and have application defaults.

   The environment validation uses these exact names. Do not concatenate keys
   or add spaces around the `=` character.

4. Start MongoDB and Redis. Configure the SMTP account used by
   `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS`.

5. Build and run:

   ```bash
   npm run build
   npm run start
   ```

   For development:

   ```bash
   npm run start:dev
   ```

6. Run the e2e tests:

   ```bash
   npm run test:e2e
   ```

## API notes

- Signup is `POST /auth/register`; `POST /users` is not public.
- Create posts with `POST /posts`, then use the returned post ID for comments.
- Auth endpoints are rate-limited.
- Avatar uploads must be JPEG, PNG, or WebP and are content-verified.
- Post and user deletion is soft deletion.
- Import `postman_collection.json` for the REST and GraphQL request examples.

## Storage support

`AVATAR_STORAGE` and S3 variables are intentionally removed. Avatar uploads
use local disk storage only, controlled by `AVATAR_UPLOAD_PATH`. The code does
not provide S3 or other object-storage support.
