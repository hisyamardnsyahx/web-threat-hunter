import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import { AuthUser } from "../../auth/auth.types";
import { CurrentUser } from "../../auth/current-user.decorator";
import { Roles } from "../../auth/roles.decorator";
import { RolesGuard } from "../../auth/roles.guard";
import { InvestigationOrchestratorService } from "../../orchestrator/investigation-orchestrator.service";
import { InMemoryRepository } from "../../repositories/in-memory.repository";
import { CreateInvestigationDto, UpdateInvestigationDto } from "./dto";

@Controller("investigations")
export class InvestigationsController {
  constructor(
    private readonly repository: InMemoryRepository,
    private readonly orchestrator: InvestigationOrchestratorService,
  ) {}

  @UseGuards(AuthGuard, RolesGuard)
  @Roles("investigator", "supervisor", "admin")
  @Post()
  create(@Body() body: CreateInvestigationDto, @CurrentUser() user: AuthUser) {
    return this.repository.createInvestigation(body, user.id);
  }

  @Get()
  list() {
    return this.repository.listInvestigations();
  }

  @Get(":id")
  get(@Param("id") id: string) {
    const investigation = this.repository.getInvestigation(id);
    return {
      ...investigation,
      targets: this.repository.listTargets(id),
      stats: this.repository.getStats(id),
    };
  }

  @UseGuards(AuthGuard, RolesGuard)
  @Roles("investigator", "supervisor", "admin")
  @Patch(":id")
  update(@Param("id") id: string, @Body() body: UpdateInvestigationDto, @CurrentUser() user: AuthUser) {
    return this.repository.updateInvestigation(id, body, user.id);
  }

  @UseGuards(AuthGuard, RolesGuard)
  @Roles("supervisor", "admin")
  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.repository.deleteInvestigation(id);
  }

  @UseGuards(AuthGuard, RolesGuard)
  @Roles("investigator", "supervisor", "admin")
  @Post(":id/run")
  run(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.orchestrator.run(id, user.id);
  }

  @UseGuards(AuthGuard, RolesGuard)
  @Roles("investigator", "supervisor", "admin")
  @Post(":id/stop")
  stop(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.orchestrator.stop(id, user.id);
  }

  @UseGuards(AuthGuard, RolesGuard)
  @Roles("investigator", "supervisor", "admin")
  @Post(":id/retry")
  retry(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.orchestrator.retry(id, user.id);
  }

  @Get(":id/targets")
  targets(@Param("id") id: string) {
    return this.repository.listTargets(id);
  }

  @Get(":id/stats")
  stats(@Param("id") id: string) {
    return this.repository.getStats(id);
  }
}
