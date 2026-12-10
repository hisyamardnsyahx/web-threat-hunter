import { IsIn } from "class-validator";
import { EvidenceStatus } from "../../common/domain";

export class PatchEvidenceStatusDto {
  @IsIn(["visible", "hidden", "confirmed", "false_positive"])
  status!: EvidenceStatus;
}
