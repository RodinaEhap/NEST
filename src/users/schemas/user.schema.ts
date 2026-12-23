import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Query } from 'mongoose';
import { hashPassword } from '../security/security.service';
import { UserRole } from '../user-role';

export type UserDocument = HydratedDocument<User>;

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email!: string;

  @Prop({ required: true, select: false })
  password!: string;

  @Prop({ type: String, enum: ['user', 'admin'], default: 'user' })
  role!: UserRole;

  @Prop({ default: false })
  emailVerified!: boolean;

  @Prop({ select: false })
  emailVerificationOtpHash?: string;

  @Prop({ select: false })
  emailVerificationOtpExpiresAt?: Date;

  @Prop({ select: false, default: 0 })
  emailVerificationOtpAttempts!: number;

  @Prop({ select: false })
  passwordResetOtpHash?: string;

  @Prop({ select: false })
  passwordResetOtpExpiresAt?: Date;

  @Prop({ select: false, default: 0 })
  passwordResetOtpAttempts!: number;

  @Prop({ default: false })
  isFrozen!: boolean;

  @Prop()
  frozenAt?: Date;

  @Prop({ default: false })
  isDeleted!: boolean;

  @Prop()
  deletedAt?: Date;

  @Prop()
  credentialsChangedAt?: Date;

  @Prop()
  avatarUrl?: string;
}

export const UserSchema = SchemaFactory.createForClass(User);

UserSchema.pre('save', async function () {
  if (this.isModified('password')) {
    this.password = await hashPassword(this.password);
  }
});

UserSchema.pre(/^find/, function (this: Query<UserDocument, UserDocument>) {
  if (!this.getOptions().includeDeleted) {
    this.where({ isDeleted: { $ne: true } });
  }
});
