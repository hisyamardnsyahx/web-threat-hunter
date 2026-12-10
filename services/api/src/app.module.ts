import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ThrottlerModule } from "@nestjs/throttler";
import { AuthController } from "./auth/auth.controller";
import { AuthService } from "./auth/auth.service";
import { AutonomousAgentService } from "./autonomous/autonomous-agent.service";
import { PrismaPersistenceService } from "./db/prisma-persistence.service";
import { PrismaService } from "./db/prisma.service";
import { InMemoryRepository } from "./repositories/in-memory.repository";
import { QueueService } from "./queues/queue.service";
import { InvestigationOrchestratorService } from "./orchestrator/investigation-orchestrator.service";
import { ExaClient } from "./services/exa/exa-client";
import { ExaDiscoveryAgent } from "./services/exa/exa-discovery-agent";
import { ExaQueryBuilder } from "./services/exa/query-builder";
import { ExaResultRanker } from "./services/exa/result-ranker";
import { ReportGeneratorService } from "./reports/report-generator.service";
import { AgentEventBusService } from "./routes/agent-events/agent-event-bus.service";
import { AgentEventsController } from "./routes/agent-events/agent-events.controller";
import { AgentEventsService } from "./routes/agent-events/agent-events.service";
import { InternalAgentEventsController } from "./routes/agent-events/internal-agent-events.controller";
import { AuditLogsController } from "./routes/audit-logs/audit-logs.controller";
import { AutonomousController } from "./routes/autonomous/autonomous.controller";
import { EvidenceController } from "./routes/evidence/evidence.controller";
import {
  InternalClassificationResultsController,
  InternalExtractionResultsController,
} from "./routes/internal/internal-ai-results.controller";
import { InternalCrawlResultsController } from "./routes/internal/internal-crawl-results.controller";
import { InternalDiscoveryResultsController } from "./routes/internal/internal-discovery-results.controller";
import { InvestigationsController } from "./routes/investigations/investigations.controller";
import { ReportsController } from "./routes/reports/reports.controller";
import { ScreenshotContentController } from "./routes/screenshot-content/screenshot-content.controller";
import { ScreenshotContentService } from "./routes/screenshot-content/screenshot-content.service";
import { SettingsController } from "./routes/settings/settings.controller";
import { TargetsController } from "./routes/targets/targets.controller";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
  ],
  controllers: [
    AuthController,
    InvestigationsController,
    TargetsController,
    EvidenceController,
    ReportsController,
    ScreenshotContentController,
    AgentEventsController,
    InternalAgentEventsController,
    InternalClassificationResultsController,
    InternalExtractionResultsController,
    InternalCrawlResultsController,
    InternalDiscoveryResultsController,
    SettingsController,
    AuditLogsController,
    AutonomousController,
  ],
  providers: [
    AuthService,
    PrismaService,
    PrismaPersistenceService,
    InMemoryRepository,
    QueueService,
    InvestigationOrchestratorService,
    ExaClient,
    ExaDiscoveryAgent,
    ExaQueryBuilder,
    ExaResultRanker,
    ReportGeneratorService,
    ScreenshotContentService,
    AgentEventBusService,
    AgentEventsService,
    AutonomousAgentService,
  ],
})
export class AppModule {}
