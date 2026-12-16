import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { UserRole } from '../user-role';
import { IsNotBlank } from '../validation/is-not-blank.decorator';

export class CreateUserDto {
  @IsString()
  @IsNotBlank()
  name!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsOptional()
  @IsIn(['user', 'admin'])
  role?: UserRole;
}
