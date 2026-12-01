import { PartialType } from '@nestjs/mapped-types';
import { CreateCategoryDto } from './create-category.dto';

// Mismos campos que al crear, pero todos opcionales
export class UpdateCategoryDto extends PartialType(CreateCategoryDto) {}
