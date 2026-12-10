import { Controller, Get, Param, Sse } from "@nestjs/common";
import { AgentEventsService } from "./agent-events.service";

@Controller("investigations/:id")
export class AgentEventsController {
  constructor(private readonly agentEvents: AgentEventsService) {}

  @Get("agent-events")
  list(@Param("id") id: string) {
    return this.agentEvents.list(id);
  }

  @Sse("stream")
  stream(@Param("id") id: string) {
    return this.agentEvents.stream(id);
  }

  @Get("agents")
  agents(@Param("id") id: string) {
    return this.agentEvents.agents(id);
  }
}
