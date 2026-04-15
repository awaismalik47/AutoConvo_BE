import {
  IsString,
  IsOptional,
  IsArray,
  IsEmail,
  IsObject,
} from 'class-validator';

export class CreateContactDto {
  @IsString()
  phone: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsArray()
  @IsOptional()
  tags?: string[];

  @IsObject()
  @IsOptional()
  customFields?: Record<string, string>;
}
