import { Injectable } from '@nestjs/common';
import { createHash, randomInt, timingSafeEqual } from 'crypto';

@Injectable()
export class OtpService {
  generate(): string {
    return randomInt(100_000, 1_000_000).toString();
  }

  hash(otp: string): string {
    return createHash('sha256').update(otp).digest('hex');
  }

  verify(otp: string, hash: string): boolean {
    const actual = Buffer.from(this.hash(otp), 'hex');
    const expected = Buffer.from(hash, 'hex');
    return (
      actual.length === expected.length &&
      timingSafeEqual(actual, expected)
    );
  }
}
