import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class CheckoutDto {
  @IsString()
  @IsNotEmpty()
  planId: string;

  @IsOptional()
  @IsString()
  returnPath?: string;
}
