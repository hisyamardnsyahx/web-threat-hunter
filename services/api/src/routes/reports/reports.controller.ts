import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import { Roles } from "../../auth/roles.decorator";
import { RolesGuard } from "../../auth/roles.guard";
import { InMemoryRepository } from "../../repositories/in-memory.repository";
import { AgentEventsService } from "../agent-events/agent-events.service";
import { ReportGeneratorService } from "../../reports/report-generator.service";
import { CreateReportDto } from "./dto";

@Controller()
export class ReportsController {
  constructor(
    private readonly repository: InMemoryRepository,
    private readonly generator: ReportGeneratorService,
    private readonly agentEvents: AgentEventsService,
  ) {}

  @UseGuards(AuthGuard, RolesGuard)
  @Roles("analyst", "supervisor", "admin")
  @Post("investigations/:id/reports")
  create(@Param("id") investigationId: string, @Body() body: CreateReportDto) {
    const content =
      body.format === "pdf" ? this.generator.generatePdfPlaceholder(investigationId) : this.generator.generateJson(investigationId);
    const report = this.repository.addReport(investigationId, body.format, content);
    this.agentEvents.record({
      investigationId,
      channel: "report",
      eventType: "completed",
      message: `Generated ${body.format.toUpperCase()} investigation report.`,
      metadata: { reportId: report.id, fileHash: report.fileHash },
    });
    return report;
  }

  @UseGuards(AuthGuard, RolesGuard)
  @Roles("analyst", "supervisor", "admin")
  @Get("reports/:id/download")
  download(@Param("id") id: string) {
    const report = this.repository.getReport(id);
    return {
      ...report,
      contentType: report.format === "pdf" ? "application/pdf" : "application/json",
      content: this.repository.getReportContent(id),
    };
  }

  @UseGuards(AuthGuard, RolesGuard)
  @Roles("analyst", "supervisor", "admin")
  @Get("intel-report")
  list() {
    return this.repository.listReports();
  }
}
