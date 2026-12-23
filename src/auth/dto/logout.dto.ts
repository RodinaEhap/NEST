import { IsJWT, IsOptional, IsString } from 'class-validator';

export class LogoutDto {
  @IsOptional()
  @IsString()
  @IsJWT()
  refresh_token?: string;
}
