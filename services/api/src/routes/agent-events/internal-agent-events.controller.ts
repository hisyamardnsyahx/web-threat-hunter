import { BadRequestException, Body, Controller, Post, UseGuards } from "@nestjs/common";
import { IsIn, IsNotEmpty, IsObject, IsOptional, IsString } from "class-validator";
import { InternalApiKeyGuard } from "../../auth/internal-api-key.guard";
import { AgentEventsService } from "./agent-events.service";
import { AgentChannel, AgentEventType, CANONICAL_RUNTIME_AGENTS } from "../../common/domain";

class InternalAgentEventDto {
  @IsString()
  investigationId!: string;

  @IsOptional()
  @IsString()
  targetId?: string;

  @IsOptional()
  @IsString()
  crawledPageId?: string;

  @IsString()
  @IsNotEmpty()
  agentId!: string;

  @IsOptional()
  @IsString()
  agentName?: string;

  @IsIn(["search", "browser", "scrape", "classify", "extract", "report", "system"])
  channel!: AgentChannel;

  @IsIn([
    "started",
    "heartbeat",
    "progress",
    "navigation",
    "browser_action",
    "discovered",
    "rejected",
    "extracted",
    "classified",
    "screenshot_captured",
    "completed",
    "failed",
  ])
  eventType!: AgentEventType;

  @IsString()
  message!: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  createdAt?: string;
}

@Controller("internal/agent-events")
@UseGuards(InternalApiKeyGuard)
export class InternalAgentEventsController {
  constructor(private readonly agentEvents: AgentEventsService) {}

  @Post()
  create(@Body() body: InternalAgentEventDto) {
    if (!CANONICAL_RUNTIME_AGENTS.some((agent) => agent.id === body.agentId)) {
      throw new BadRequestException("agentId must be one of the canonical runtime agents");
    }
    return this.agentEvents.record(body);
  }
}
