import { IsIn } from "class-validator";
import { TargetStatus } from "../../common/domain";

export class PatchTargetStatusDto {
  @IsIn([
    "discovered",
    "crawling",
    "crawled",
    "classified",
    "extracted",
    "rejected",
    "confirmed",
    "false_positive",
    "failed",
  ])
  status!: TargetStatus;
}
