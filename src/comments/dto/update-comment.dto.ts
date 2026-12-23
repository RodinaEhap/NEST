import { IsString } from 'class-validator';
import { IsNotBlank } from '../../users/validation/is-not-blank.decorator';

export class UpdateCommentDto {
  @IsString()
  @IsNotBlank()
  content!: string;
}
