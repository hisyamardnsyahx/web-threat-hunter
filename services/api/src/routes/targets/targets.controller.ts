import { Body, Controller, Get, Param, Patch, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import { Roles } from "../../auth/roles.decorator";
import { RolesGuard } from "../../auth/roles.guard";
import { InMemoryRepository } from "../../repositories/in-memory.repository";
import { PatchTargetStatusDto } from "./dto";

@Controller("targets")
export class TargetsController {
  constructor(private readonly repository: InMemoryRepository) {}

  @Get(":id")
  get(@Param("id") id: string) {
    const target = this.repository.getTarget(id);
    return {
      ...target,
      crawledPages: this.repository.listCrawledPages(id),
      screenshots: this.repository.listScreenshots(id),
      classification: this.repository.listClassifications(id)[0],
      evidence: this.repository.listEvidence(id),
    };
  }

  @UseGuards(AuthGuard, RolesGuard)
  @Roles("analyst", "supervisor", "admin")
  @Patch(":id/status")
  updateStatus(@Param("id") id: string, @Body() body: PatchTargetStatusDto) {
    return this.repository.updateTargetStatus(id, body.status);
  }

  @Get(":id/evidence")
  evidence(@Param("id") id: string) {
    return this.repository.listEvidence(id);
  }

  @Get(":id/screenshots")
  screenshots(@Param("id") id: string) {
    return this.repository.listScreenshots(id);
  }

  @Get(":id/classification")
  classification(@Param("id") id: string) {
    return this.repository.listClassifications(id)[0] || null;
  }
}
