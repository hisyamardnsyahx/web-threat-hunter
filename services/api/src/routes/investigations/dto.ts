import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from "class-validator";

@ValidatorConstraint({ name: "hasInvestigationSource", async: false })
class HasInvestigationSourceConstraint implements ValidatorConstraintInterface {
  validate(seedUrls: string[], args: ValidationArguments) {
    const body = args.object as CreateInvestigationDto;
    const keywords = Array.isArray(body.keywords) ? body.keywords : [];
    const seeds = Array.isArray(seedUrls) ? seedUrls : [];
    return keywords.length > 0 || seeds.length > 0;
  }

  defaultMessage() {
    return "keywords or seedUrls must contain at least one item";
  }
}

export class CreateInvestigationDto {
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  keywords: string[] = [];

  @IsArray()
  @ArrayMaxSize(50)
  @IsUrl({}, { each: true })
  @Validate(HasInvestigationSourceConstraint)
  seedUrls: string[] = [];

  @IsOptional()
  @IsIn(["fast", "auto", "deep"])
  searchMode: "fast" | "auto" | "deep" = "auto";

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  maxResults: number = 20;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  crawlDepth: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  maxPagesPerDomain: number = 5;
}

export class UpdateInvestigationDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsIn(["draft", "queued", "running", "completed", "failed", "stopped"])
  status?: "draft" | "queued" | "running" | "completed" | "failed" | "stopped";
}
