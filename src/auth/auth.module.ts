import { forwardRef, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { EmailModule } from '../email/email.module';
import { OtpService } from './otp.service';
import { RolesGuard } from './roles.guard';
import { TokenBlacklistService } from './token-blacklist.service';

@Module({
  imports: [
    forwardRef(() => UsersModule),
    EmailModule,
    ConfigModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: '1h' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthGuard,
    RolesGuard,
    OtpService,
    TokenBlacklistService,
  ],
  exports: [AuthGuard, RolesGuard, AuthService],
})
export class AuthModule {}
