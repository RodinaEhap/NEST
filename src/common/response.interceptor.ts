import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((data: unknown) => {
        if (Array.isArray(data) || data == null) {
          return data;
        }
        if (typeof data === 'object' && 'message' in data) {
          return data;
        }
        if (typeof data === 'object') {
          return {
            message: 'Success',
            ...(data as Record<string, unknown>),
          };
        }
        return data;
      }),
    );
  }
}
