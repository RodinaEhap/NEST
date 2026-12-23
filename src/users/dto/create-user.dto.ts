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

export class CreateUserDto {
  @IsString()
  @IsNotBlank()
  name!: string;

  @IsEmail()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email!: string;

  @IsString()
  @IsNotBlank()
  @MinLength(8)
  password!: string;

  @IsOptional()
  @IsIn(['user', 'admin'])
  role?: UserRole;
}
