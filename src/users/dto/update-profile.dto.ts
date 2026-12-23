import { IsOptional, IsString } from 'class-validator';
import { IsNotBlank } from '../validation/is-not-blank.decorator';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @IsNotBlank()
  name?: string;
}
