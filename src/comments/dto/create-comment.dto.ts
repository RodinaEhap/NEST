import { IsMongoId, IsOptional, IsString } from 'class-validator';
import { IsNotBlank } from '../../users/validation/is-not-blank.decorator';

export class CreateCommentDto {
  @IsMongoId()
  post_id!: string;

  @IsString()
  @IsNotBlank()
  content!: string;

  @IsOptional()
  @IsMongoId()
  parent_id?: string;
}
