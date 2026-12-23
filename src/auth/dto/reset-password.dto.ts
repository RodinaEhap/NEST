import { IsEmail, IsString, Matches, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class ResetPasswordDto {
  @IsEmail()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email!: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: 'OTP must contain exactly 6 digits' })
  otp!: string;

  @IsString()
  @MinLength(8)
  newPassword!: string;
}
