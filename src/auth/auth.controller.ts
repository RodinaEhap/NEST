import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { UserResponse, UserService } from '../users/user.service';
import { AuthGuard } from './auth.guard';
import {
  AuthResponse,
  AuthService,
  JwtPayload,
  MessageResponse,
} from './auth.service';
import { User } from './decorators/user.decorator';
import { ConfirmEmailDto } from './dto/confirm-email.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { LogoutDto } from './dto/logout.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdatePasswordDto } from './dto/update-password.dto';
import { CreateUserDto } from '../users/dto/create-user.dto';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly userService: UserService,
  ) {}

  @Post('register')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  register(@Body() user: CreateUserDto): Promise<MessageResponse> {
    return this.authService.register(user);
  }

  @Post('confirm-email')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  confirmEmail(
    @Body() credentials: ConfirmEmailDto,
  ): Promise<AuthResponse> {
    return this.authService.confirmEmail(credentials);
  }

  @Post('login')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  login(@Body() credentials: LoginDto): Promise<AuthResponse> {
    return this.authService.login(credentials);
  }

  @Post('refresh')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  refresh(@Body() credentials: RefreshTokenDto): Promise<AuthResponse> {
    return this.authService.refreshToken(credentials.refresh_token);
  }

  @Post('forgot-password')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  forgotPassword(
    @Body() credentials: ForgotPasswordDto,
  ): Promise<MessageResponse> {
    return this.authService.forgotPassword(credentials);
  }

  @Post('reset-password')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  resetPassword(
    @Body() credentials: ResetPasswordDto,
  ): Promise<MessageResponse> {
    return this.authService.resetPassword(credentials);
  }

  @Post('resend-confirmation')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  resendConfirmation(
    @Body() credentials: ForgotPasswordDto,
  ): Promise<MessageResponse> {
    return this.authService.resendConfirmation(credentials.email);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  logout(
    @User() user: JwtPayload,
    @Body() credentials?: LogoutDto,
  ): Promise<MessageResponse> {
    return this.authService.logout(user, credentials?.refresh_token);
  }

  @Get(['profile', 'me'])
  @UseGuards(AuthGuard)
  profile(@User() user: JwtPayload): Promise<UserResponse> {
    return this.userService.findById(user.sub);
  }

  @Post('update-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  updatePassword(
    @User() user: JwtPayload,
    @Body() credentials: UpdatePasswordDto,
  ): Promise<UserResponse> {
    return this.authService.updatePassword(user.sub, credentials);
  }
}
