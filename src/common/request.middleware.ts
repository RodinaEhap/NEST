import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('Request');

  use(request: Request, _response: Response, next: NextFunction): void {
    this.logger.log(`${request.method} ${request.originalUrl}`);
    next();
  }
}
