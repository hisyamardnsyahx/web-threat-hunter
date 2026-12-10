import { IsIn } from "class-validator";

export class CreateReportDto {
  @IsIn(["json", "pdf"])
  format!: "json" | "pdf";
}
