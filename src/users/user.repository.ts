import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserRole } from './user-role';
import { User, UserDocument } from './schemas/user.schema';

export type OtpKind = 'email-verification' | 'password-reset';

@Injectable()
export class UserRepository {
  constructor(@InjectModel(User.name) private readonly userModel: Model<User>) {}

  create(user: CreateUserDto): Promise<UserDocument> {
    return new this.userModel(user).save();
  }

  findAll(role?: UserRole): Promise<UserDocument[]> {
    return this.userModel.find(role ? { role } : {}).exec();
  }

  findById(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).exec();
  }

  findByIdForAuth(id: string): Promise<UserDocument | null> {
    return this.userModel
      .findById(id)
      .setOptions({ includeDeleted: true })
      .select('isDeleted isFrozen credentialsChangedAt role')
      .exec();
  }

  findByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel
      .findOne({ email })
      .setOptions({ includeDeleted: true })
      .select('+password')
      .exec();
  }

  findByEmailForOtp(
    email: string,
    kind: OtpKind,
  ): Promise<UserDocument | null> {
    const fields =
      kind === 'email-verification'
        ? '+emailVerificationOtpHash +emailVerificationOtpExpiresAt +emailVerificationOtpAttempts'
        : '+passwordResetOtpHash +passwordResetOtpExpiresAt +passwordResetOtpAttempts';
    return this.userModel
      .findOne({ email })
      .setOptions({ includeDeleted: true })
      .select(fields)
      .exec();
  }

  findByIdForPassword(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).select('+password').exec();
  }

  async update(id: string, updates: UpdateUserDto): Promise<UserDocument | null> {
    const user = await this.findById(id);
    if (!user) {
      return null;
    }

    Object.assign(user, updates);
    if (updates.password) {
      user.credentialsChangedAt = new Date();
    }
    return user.save();
  }

  delete(id: string): Promise<UserDocument | null> {
    return this.userModel.findByIdAndDelete(id).exec();
  }

  async setEmailVerificationOtp(
    id: string,
    otpHash: string,
    expiresAt: Date,
  ): Promise<UserDocument | null> {
    return this.userModel.findByIdAndUpdate(
      id,
      {
        emailVerificationOtpHash: otpHash,
        emailVerificationOtpExpiresAt: expiresAt,
        emailVerificationOtpAttempts: 0,
      },
      { new: true },
    ).exec();
  }

  async confirmEmail(id: string): Promise<UserDocument | null> {
    return this.userModel.findByIdAndUpdate(
      id,
      {
        emailVerified: true,
        $unset: {
          emailVerificationOtpHash: 1,
          emailVerificationOtpExpiresAt: 1,
          emailVerificationOtpAttempts: 1,
        },
      },
      { new: true },
    ).exec();
  }

  async setPasswordResetOtp(
    id: string,
    otpHash: string,
    expiresAt: Date,
  ): Promise<UserDocument | null> {
    return this.userModel.findByIdAndUpdate(
      id,
      {
        passwordResetOtpHash: otpHash,
        passwordResetOtpExpiresAt: expiresAt,
        passwordResetOtpAttempts: 0,
      },
      { new: true },
    ).exec();
  }

  async resetPassword(
    id: string,
    password: string,
  ): Promise<UserDocument | null> {
    const user = await this.findByIdForPassword(id);
    if (!user) {
      return null;
    }

    user.password = password;
    user.credentialsChangedAt = new Date();
    user.set({
      passwordResetOtpHash: undefined,
      passwordResetOtpExpiresAt: undefined,
      passwordResetOtpAttempts: undefined,
    });
    return user.save();
  }

  async recordFailedOtp(
    id: string,
    kind: OtpKind,
  ): Promise<number | null> {
    const attemptsField =
      kind === 'email-verification'
        ? 'emailVerificationOtpAttempts'
        : 'passwordResetOtpAttempts';
    const user = await this.userModel
      .findByIdAndUpdate(
        id,
        { $inc: { [attemptsField]: 1 } },
        { new: true },
      )
      .select(`+${attemptsField}`)
      .exec();
    if (!user) {
      return null;
    }

    const attempts =
      kind === 'email-verification'
        ? user.emailVerificationOtpAttempts
        : user.passwordResetOtpAttempts;
    if (attempts >= 5) {
      const unset =
        kind === 'email-verification'
          ? {
              emailVerificationOtpHash: 1,
              emailVerificationOtpExpiresAt: 1,
              emailVerificationOtpAttempts: 1,
            }
          : {
              passwordResetOtpHash: 1,
              passwordResetOtpExpiresAt: 1,
              passwordResetOtpAttempts: 1,
            };
      await this.userModel
        .findByIdAndUpdate(id, { $unset: unset })
        .exec();
    }
    return attempts;
  }

  async updatePassword(
    id: string,
    password: string,
  ): Promise<UserDocument | null> {
    const user = await this.findByIdForPassword(id);
    if (!user) {
      return null;
    }

    user.password = password;
    user.credentialsChangedAt = new Date();
    return user.save();
  }

  async updateProfile(
    id: string,
    updates: { name?: string },
  ): Promise<UserDocument | null> {
    const user = await this.findById(id);
    if (!user) {
      return null;
    }

    Object.assign(user, updates);
    return user.save();
  }

  async updateAvatar(
    id: string,
    avatarUrl: string,
  ): Promise<UserDocument | null> {
    return this.userModel.findByIdAndUpdate(
      id,
      { avatarUrl },
      { new: true },
    ).exec();
  }

  async softDelete(id: string): Promise<UserDocument | null> {
    return this.userModel.findByIdAndUpdate(
      id,
      {
        isDeleted: true,
        deletedAt: new Date(),
        credentialsChangedAt: new Date(),
      },
      { new: true },
    ).exec();
  }

  async freeze(id: string, isFrozen: boolean): Promise<UserDocument | null> {
    return this.userModel.findByIdAndUpdate(
      id,
      isFrozen
        ? {
            isFrozen: true,
            frozenAt: new Date(),
            credentialsChangedAt: new Date(),
          }
        : {
            isFrozen: false,
            credentialsChangedAt: new Date(),
            $unset: { frozenAt: 1 },
          },
      { new: true },
    ).exec();
  }
}
