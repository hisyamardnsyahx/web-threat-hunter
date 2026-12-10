import { IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, Min } from "class-validator";

export class UpdateSettingsDto {
  @IsOptional()
  @IsString()
  exaApiKey?: string;

  @IsOptional()
  @IsString()
  browserUseApiKey?: string;

  @IsOptional()
  @IsString()
  llmApiKey?: string;

  @IsOptional()
  @IsIn(["local", "cloud"])
  browserUseMode?: "local" | "cloud";

  @IsOptional()
  @IsString()
  llmModel?: string;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(300)
  crawlTimeoutSeconds?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  maxPagesPerDomain?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  rateLimitPerMinute?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  blocklist?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowlist?: string[];

  @IsOptional()
  @IsBoolean()
  autonomousModeEnabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  autonomousIntervalMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(25)
  autonomousMaxKeywordsPerRun?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  autonomousMaxInvestigationsPerDay?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  autonomousSeedKeywords?: string[];
}
