import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable } from 'rxjs';

type LanguageRequest = Request & {
  language?: string;
};

@Injectable()
export class LanguageInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<LanguageRequest>();
    const response = context.switchToHttp().getResponse<Response>();
    const language = request.headers['x-language'];
    request.language =
      typeof language === 'string' ? language : 'en';
    response.setHeader('X-Language', request.language);
    return next.handle();
  }
}
