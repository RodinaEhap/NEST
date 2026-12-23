import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app.module';
import { LanguageInterceptor } from './common/language.interceptor';
import { LoggingInterceptor } from './common/logging.interceptor';
import { ResponseInterceptor } from './common/response.interceptor';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useStaticAssets(join(process.cwd(), 'uploads'), {
    prefix: '/uploads',
  });
  app.useGlobalInterceptors(
    app.get(LoggingInterceptor),
    app.get(LanguageInterceptor),
    app.get(ResponseInterceptor),
  );
  const configService = app.get(ConfigService);
  app.enableCors({
    origin: configService.get<string>('CORS_ORIGIN') ?? '*',
  });
  const port = Number(configService.get('PORT') ?? 3000);
  await app.listen(port);
}

void bootstrap();
