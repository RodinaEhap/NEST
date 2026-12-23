import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';
import { EmailService } from '../email/email.service';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { SecurityService } from '../users/security/security.service';
import { UserResponse, UserService } from '../users/user.service';
import { ConfirmEmailDto } from './dto/confirm-email.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdatePasswordDto } from './dto/update-password.dto';
import { OtpService } from './otp.service';
import { TokenBlacklistService } from './token-blacklist.service';

export type JwtPayload = {
  sub: string;
  email: string;
  role: UserResponse['role'];
  jti: string;
  type: 'access' | 'refresh';
  iat?: number;
  exp?: number;
};

export type AuthResponse = {
  access_token: string;
  refresh_token: string;
  user: UserResponse;
};

export type MessageResponse = {
  message: string;
};

const OTP_LIFETIME_MS = 10 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private readonly userService: UserService,
    private readonly securityService: SecurityService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
    private readonly otpService: OtpService,
    private readonly tokenBlacklistService: TokenBlacklistService,
  ) {}

  async register(user: CreateUserDto): Promise<MessageResponse> {
    const createdUser = await this.userService.create({
      ...user,
      role: 'user',
    });
    try {
      await this.sendEmailVerificationOtp(createdUser.id, createdUser.email);
    } catch (error) {
      await this.userService.hardDelete(createdUser.id);
      throw error;
    }
    return {
      message:
        'Registration successful. Check your email for a confirmation OTP.',
    };
  }

  async confirmEmail(credentials: ConfirmEmailDto): Promise<AuthResponse> {
    const user = await this.findOtp(
      credentials.email,
      'email-verification',
      credentials.otp,
    );
    const confirmed = await this.userService.confirmEmail(user.id);
    return this.createResponse(confirmed);
  }

  async login(credentials: LoginDto): Promise<AuthResponse> {
    const storedCredentials = await this.userService.findByEmailForAuth(
      credentials.email,
    );
    if (
      !storedCredentials ||
      !(await this.securityService.comparePassword(
        credentials.password,
        storedCredentials.password,
      ))
    ) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (storedCredentials.isDeleted) {
      throw new UnauthorizedException('Account is unavailable');
    }
    if (storedCredentials.isFrozen) {
      throw new ForbiddenException('Account is frozen');
    }
    if (!storedCredentials.emailVerified) {
      throw new ForbiddenException('Email is not confirmed');
    }

    return this.createResponse(storedCredentials.user);
  }

  async verifyAccessToken(token: string): Promise<JwtPayload> {
    const secret = this.configService.getOrThrow<string>('JWT_SECRET');
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret,
      });
    } catch {
      throw new UnauthorizedException('Authentication token is invalid');
    }

    if (
      payload.type !== 'access' ||
      (await this.tokenBlacklistService.isRevoked(payload.jti))
    ) {
      throw new UnauthorizedException('Authentication token is invalid');
    }

    const authState = await this.userService.findAuthState(payload.sub);
    if (
      !authState ||
      authState.isDeleted ||
      authState.isFrozen ||
      this.isTokenOlderThanCredentials(
        payload,
        authState.credentialsChangedAt,
      )
    ) {
      throw new UnauthorizedException('Authentication token is invalid');
    }

    return { ...payload, role: authState.role };
  }

  async refreshToken(token: string): Promise<AuthResponse> {
    const payload = await this.verifyRefreshToken(token);
    if (!(await this.consumePayload(payload))) {
      throw new UnauthorizedException('Refresh token has been revoked');
    }

    const authState = await this.userService.findAuthState(payload.sub);
    if (
      !authState ||
      authState.isDeleted ||
      authState.isFrozen ||
      this.isTokenOlderThanCredentials(
        payload,
        authState.credentialsChangedAt,
      )
    ) {
      throw new UnauthorizedException('Refresh token is invalid');
    }

    const user = await this.userService.findById(payload.sub);
    if (!user.emailVerified) {
      throw new ForbiddenException('Email is not confirmed');
    }
    if (user.isFrozen) {
      throw new ForbiddenException('Account is frozen');
    }

    return this.createResponse(user);
  }

  async forgotPassword(
    credentials: ForgotPasswordDto,
  ): Promise<MessageResponse> {
    const user = await this.userService.findByEmailForOtp(
      credentials.email,
      'password-reset',
    );
    if (user?.emailVerified && !user.isDeleted) {
      const otp = this.otpService.generate();
      await this.userService.setPasswordResetOtp(
        user.id,
        this.otpService.hash(otp),
        this.expiry(),
      );
      await this.emailService.sendPasswordResetOtp(credentials.email, otp);
    }

    return {
      message:
        'If an eligible account exists, a password reset OTP has been sent.',
    };
  }

  async resetPassword(
    credentials: ResetPasswordDto,
  ): Promise<MessageResponse> {
    const user = await this.findOtp(
      credentials.email,
      'password-reset',
      credentials.otp,
    );
    await this.userService.resetPassword(user.id, credentials.newPassword);
    return { message: 'Password reset successful.' };
  }

  async resendConfirmation(email: string): Promise<MessageResponse> {
    const user = await this.userService.findByEmailForOtp(
      email,
      'email-verification',
    );
    if (user && !user.emailVerified && !user.isDeleted) {
      await this.sendEmailVerificationOtp(user.id, email);
    }

    return {
      message:
        'If an unconfirmed account exists, a confirmation OTP has been sent.',
    };
  }

  async updatePassword(
    userId: string,
    credentials: UpdatePasswordDto,
  ): Promise<UserResponse> {
    return this.userService.changePassword(
      userId,
      credentials.currentPassword,
      credentials.newPassword,
    );
  }

  async logout(
    accessPayload: JwtPayload,
    refreshToken?: string,
  ): Promise<MessageResponse> {
    await this.revokePayload(accessPayload);
    if (refreshToken) {
      const refreshPayload = await this.verifyRefreshToken(refreshToken);
      if (!(await this.consumePayload(refreshPayload))) {
        throw new UnauthorizedException('Refresh token has been revoked');
      }
    }
    return { message: 'Logout successful.' };
  }

  private async sendEmailVerificationOtp(
    userId: string,
    email: string,
  ): Promise<void> {
    const otp = this.otpService.generate();
    await this.userService.setEmailVerificationOtp(
      userId,
      this.otpService.hash(otp),
      this.expiry(),
    );
    await this.emailService.sendEmailVerificationOtp(email, otp);
  }

  private async findOtp(
    email: string,
    kind: 'email-verification' | 'password-reset',
    otp: string,
  ): Promise<{ id: string }> {
    const user = await this.userService.findByEmailForOtp(email, kind);
    if (
      !user?.otpHash ||
      !user.otpExpiresAt ||
      user.isDeleted ||
      user.otpExpiresAt.getTime() <= Date.now()
    ) {
      throw new BadRequestException('OTP is invalid or expired');
    }
    if (!this.otpService.verify(otp, user.otpHash)) {
      await this.userService.recordFailedOtp(user.id, kind);
      throw new BadRequestException('OTP is invalid or expired');
    }
    return { id: user.id };
  }

  private createResponse(user: UserResponse): AuthResponse {
    const accessPayload = this.createPayload(user, 'access');
    const refreshPayload = this.createPayload(user, 'refresh');
    return {
      access_token: this.jwtService.sign(accessPayload, {
        secret: this.configService.getOrThrow<string>('JWT_SECRET'),
        expiresIn: '15m',
      }),
      refresh_token: this.jwtService.sign(refreshPayload, {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: '7d',
      }),
      user,
    };
  }

  private createPayload(
    user: UserResponse,
    type: JwtPayload['type'],
  ): JwtPayload {
    return {
      sub: user.id,
      email: user.email,
      role: user.role,
      jti: randomUUID(),
      type,
    };
  }

  private async verifyRefreshToken(token: string): Promise<JwtPayload> {
    const secret =
      this.configService.getOrThrow<string>('JWT_REFRESH_SECRET');
    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret,
      });
      if (payload.type !== 'refresh') {
        throw new UnauthorizedException('Refresh token is invalid');
      }
      return payload;
    } catch (error) {
      throw new UnauthorizedException('Refresh token is invalid');
    }
  }

  private async consumePayload(payload: JwtPayload): Promise<boolean> {
    if (!payload.exp) {
      throw new UnauthorizedException('Token expiration is missing');
    }
    return this.tokenBlacklistService.consume(
      payload.jti,
      payload.exp - Math.floor(Date.now() / 1000),
    );
  }

  private isTokenOlderThanCredentials(
    payload: JwtPayload,
    credentialsChangedAt?: Date,
  ): boolean {
    return (
      !!credentialsChangedAt &&
      !!payload.iat &&
      payload.iat < Math.floor(credentialsChangedAt.getTime() / 1000)
    );
  }

  private async revokePayload(payload: JwtPayload): Promise<void> {
    if (!payload.exp) {
      throw new UnauthorizedException('Token expiration is missing');
    }
    await this.tokenBlacklistService.revoke(
      payload.jti,
      payload.exp - Math.floor(Date.now() / 1000),
    );
  }

  private expiry(): Date {
    return new Date(Date.now() + OTP_LIFETIME_MS);
  }
}
