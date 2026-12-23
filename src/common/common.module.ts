import { Global, Module } from '@nestjs/common';
import { LanguageInterceptor } from './language.interceptor';
import { LoggingInterceptor } from './logging.interceptor';
import { ResponseInterceptor } from './response.interceptor';

@Global()
@Module({
  providers: [LoggingInterceptor, LanguageInterceptor, ResponseInterceptor],
  exports: [LoggingInterceptor, LanguageInterceptor, ResponseInterceptor],
})
export class CommonModule {}
