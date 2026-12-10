import { Controller, Get, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import { Roles } from "../../auth/roles.decorator";
import { RolesGuard } from "../../auth/roles.guard";
import { InMemoryRepository } from "../../repositories/in-memory.repository";

@Controller("audit-logs")
@UseGuards(AuthGuard, RolesGuard)
@Roles("supervisor", "admin")
export class AuditLogsController {
  constructor(private readonly repository: InMemoryRepository) {}

  @Get()
  list() {
    return this.repository.listAuditLogs();
  }
}
