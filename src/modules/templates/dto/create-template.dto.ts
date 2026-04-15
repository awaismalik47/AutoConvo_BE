import { IsString, IsEnum, IsArray, IsOptional } from 'class-validator';
import { TemplateCategory } from '../schemas/template.schema';

export class CreateTemplateDto {
  @IsString()
  name: string;

  @IsEnum(TemplateCategory)
  category: TemplateCategory;

  @IsString()
  @IsOptional()
  language?: string;

  @IsArray()
  components: unknown[];
}
