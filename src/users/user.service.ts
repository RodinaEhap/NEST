import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserRepository } from './user.repository';
import { UserRole } from './user-role';
import { UserDocument } from './schemas/user.schema';
import { OtpKind } from './user.repository';
import { SecurityService } from './security/security.service';

export type UserResponse = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  emailVerified: boolean;
  isFrozen: boolean;
  isDeleted: boolean;
  avatarUrl: string | null;
};

export type UserCredentials = {
  user: UserResponse;
  password: string;
  emailVerified: boolean;
  isFrozen: boolean;
  isDeleted: boolean;
};

export type UserAuthState = {
  isDeleted: boolean;
  isFrozen: boolean;
  role: UserRole;
  credentialsChangedAt?: Date;
};

@Injectable()
export class UserService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly securityService: SecurityService,
  ) {}

  async create(user: CreateUserDto): Promise<UserResponse> {
    try {
      return this.toResponse(await this.userRepository.create(user));
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException('A user with this email already exists');
      }
      throw error;
    }
  }

  async findAll(role?: UserRole): Promise<UserResponse[]> {
    const users = await this.userRepository.findAll(role);
    return users.map((user) => this.toResponse(user));
  }

  async findById(id: string): Promise<UserResponse> {
    const user = await this.userRepository.findById(id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.toResponse(user);
  }

  async findAuthState(id: string): Promise<UserAuthState | null> {
    const user = await this.userRepository.findByIdForAuth(id);
    if (!user) {
      return null;
    }
    return {
      isDeleted: user.isDeleted,
      isFrozen: user.isFrozen,
      role: user.role,
      credentialsChangedAt: user.credentialsChangedAt,
    };
  }

  async update(id: string, updates: UpdateUserDto): Promise<UserResponse> {
    try {
      const user = await this.userRepository.update(id, updates);
      if (!user) {
        throw new NotFoundException('User not found');
      }
      return this.toResponse(user);
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException('A user with this email already exists');
      }
      throw error;
    }
  }

  async remove(id: string): Promise<void> {
    const deleted = await this.userRepository.softDelete(id);
    if (!deleted) {
      throw new NotFoundException('User not found');
    }
  }

  async hardDelete(id: string): Promise<void> {
    const deleted = await this.userRepository.delete(id);
    if (!deleted) {
      throw new NotFoundException('User not found');
    }
  }

  async findByEmailForAuth(email: string): Promise<UserCredentials | null> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.userRepository.findByEmail(normalizedEmail);
    if (!user) {
      return null;
    }

    return {
      user: this.toResponse(user),
      password: user.password,
      emailVerified: user.emailVerified,
      isFrozen: user.isFrozen,
      isDeleted: user.isDeleted,
    };
  }

  async findByEmailForOtp(
    email: string,
    kind: OtpKind,
  ): Promise<{
    id: string;
    emailVerified: boolean;
    isDeleted: boolean;
    otpHash?: string;
    otpExpiresAt?: Date;
    otpAttempts: number;
  } | null> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.userRepository.findByEmailForOtp(
      normalizedEmail,
      kind,
    );
    if (!user) {
      return null;
    }

    return {
      id: user.id,
      emailVerified: user.emailVerified,
      isDeleted: user.isDeleted,
      otpHash:
        kind === 'email-verification'
          ? user.emailVerificationOtpHash
          : user.passwordResetOtpHash,
      otpExpiresAt:
        kind === 'email-verification'
          ? user.emailVerificationOtpExpiresAt
          : user.passwordResetOtpExpiresAt,
      otpAttempts:
        kind === 'email-verification'
          ? user.emailVerificationOtpAttempts
          : user.passwordResetOtpAttempts,
    };
  }

  async setEmailVerificationOtp(
    id: string,
    otpHash: string,
    expiresAt: Date,
  ): Promise<void> {
    const user = await this.userRepository.setEmailVerificationOtp(
      id,
      otpHash,
      expiresAt,
    );
    if (!user) {
      throw new NotFoundException('User not found');
    }
  }

  async confirmEmail(id: string): Promise<UserResponse> {
    const user = await this.userRepository.confirmEmail(id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.toResponse(user);
  }

  async setPasswordResetOtp(
    id: string,
    otpHash: string,
    expiresAt: Date,
  ): Promise<void> {
    const user = await this.userRepository.setPasswordResetOtp(
      id,
      otpHash,
      expiresAt,
    );
    if (!user) {
      throw new NotFoundException('User not found');
    }
  }

  async recordFailedOtp(
    id: string,
    kind: OtpKind,
  ): Promise<number | null> {
    return this.userRepository.recordFailedOtp(id, kind);
  }

  async resetPassword(id: string, password: string): Promise<UserResponse> {
    const user = await this.userRepository.resetPassword(id, password);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.toResponse(user);
  }

  async findByIdForPassword(id: string): Promise<{
    password: string;
  } | null> {
    const user = await this.userRepository.findByIdForPassword(id);
    if (!user) {
      return null;
    }
    return { password: user.password };
  }

  async updatePassword(id: string, password: string): Promise<UserResponse> {
    const user = await this.userRepository.updatePassword(id, password);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.toResponse(user);
  }

  async changePassword(
    id: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<UserResponse> {
    const credentials = await this.findByIdForPassword(id);
    if (
      !credentials ||
      !(await this.securityService.comparePassword(
        currentPassword,
        credentials.password,
      ))
    ) {
      throw new UnauthorizedException('Current password is invalid');
    }

    return this.updatePassword(id, newPassword);
  }

  async updateProfile(
    id: string,
    updates: { name?: string },
  ): Promise<UserResponse> {
    const user = await this.userRepository.updateProfile(id, updates);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.toResponse(user);
  }

  async updateAvatar(id: string, avatarUrl: string): Promise<UserResponse> {
    const user = await this.userRepository.updateAvatar(id, avatarUrl);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.toResponse(user);
  }

  async softDelete(id: string): Promise<void> {
    const deleted = await this.userRepository.softDelete(id);
    if (!deleted) {
      throw new NotFoundException('User not found');
    }
  }

  async freeze(id: string, isFrozen: boolean): Promise<UserResponse> {
    const user = await this.userRepository.freeze(id, isFrozen);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.toResponse(user);
  }

  private toResponse(user: UserDocument): UserResponse {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      emailVerified: user.emailVerified,
      isFrozen: user.isFrozen,
      isDeleted: user.isDeleted,
      avatarUrl: user.avatarUrl ?? null,
    };
  }

  private isDuplicateKeyError(error: unknown): boolean {
    return (
      error instanceof Error &&
      'code' in error &&
      (error as Error & { code?: unknown }).code === 11000
    );
  }
}
