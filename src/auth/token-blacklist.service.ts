import {
  Injectable,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class TokenBlacklistService implements OnModuleDestroy {
  private redis: Redis | null = null;

  constructor(private readonly configService: ConfigService) {}

  async isRevoked(jti: string): Promise<boolean> {
    const redis = await this.getRedis();
    return (await redis.exists(this.key(jti))) === 1;
  }

  async revoke(jti: string, ttlSeconds: number): Promise<void> {
    if (ttlSeconds <= 0) {
      return;
    }

    const redis = await this.getRedis();
    await redis.set(this.key(jti), '1', 'EX', ttlSeconds);
  }

  async consume(jti: string, ttlSeconds: number): Promise<boolean> {
    if (ttlSeconds <= 0) {
      return false;
    }

    const redis = await this.getRedis();
    const result = await redis.set(
      this.key(jti),
      '1',
      'EX',
      ttlSeconds,
      'NX',
    );
    return result === 'OK';
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) {
      await this.redis.quit();
      this.redis = null;
    }
  }

  private async getRedis(): Promise<Redis> {
    if (this.redis) {
      return this.redis;
    }

    const uri = this.configService.get<string>('REDIS_URI');
    if (!uri) {
      throw new ServiceUnavailableException('Redis is not configured');
    }

    this.redis = new Redis(uri, { lazyConnect: true });
    await this.redis.connect();
    return this.redis;
  }

  private key(jti: string): string {
    return `revoked-token:${jti}`;
  }
}
