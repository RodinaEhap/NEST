import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { UserRole } from '../user-role';
import { IsNotBlank } from '../validation/is-not-blank.decorator';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @IsNotBlank()
  name?: string;

  @IsOptional()
  @IsEmail()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email?: string;

  @IsOptional()
  @IsString()
  @IsNotBlank()
  @MinLength(8)
  password?: string;

  @IsOptional()
  @IsIn(['user', 'admin'])
  role?: UserRole;
}
