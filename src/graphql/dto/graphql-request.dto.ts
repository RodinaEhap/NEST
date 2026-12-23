import { IsObject, IsOptional, IsString } from 'class-validator';

export class GraphqlRequestDto {
  @IsString()
  query!: string;

  @IsOptional()
  @IsObject()
  variables?: Record<string, unknown>;
}
