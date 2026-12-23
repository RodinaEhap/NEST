import { IsString } from 'class-validator';
import { IsNotBlank } from '../../users/validation/is-not-blank.decorator';

export class CreatePostDto {
  @IsString()
  @IsNotBlank()
  content!: string;
}
