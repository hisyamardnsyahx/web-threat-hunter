import { Body, Controller, Get, Param, Patch, Query, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import { Roles } from "../../auth/roles.decorator";
import { RolesGuard } from "../../auth/roles.guard";
import { InMemoryRepository } from "../../repositories/in-memory.repository";
import { PatchEvidenceStatusDto } from "./dto";

@Controller("evidence")
export class EvidenceController {
  constructor(private readonly repository: InMemoryRepository) {}

  @Get()
  list(@Query("targetId") targetId?: string) {
    return this.repository.listEvidence(targetId);
  }

  @Get(":id")
  get(@Param("id") id: string) {
    return this.repository.getEvidence(id);
  }

  @UseGuards(AuthGuard, RolesGuard)
  @Roles("analyst", "supervisor", "admin")
  @Patch(":id/status")
  updateStatus(@Param("id") id: string, @Body() body: PatchEvidenceStatusDto) {
    return this.repository.updateEvidenceStatus(id, body.status);
  }
}
