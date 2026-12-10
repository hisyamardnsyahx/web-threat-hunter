import { Controller, Get, Post, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import { Roles } from "../../auth/roles.decorator";
import { RolesGuard } from "../../auth/roles.guard";
import { AutonomousAgentService } from "../../autonomous/autonomous-agent.service";

@Controller("autonomous")
@UseGuards(AuthGuard, RolesGuard)
export class AutonomousController {
  constructor(private readonly autonomousAgent: AutonomousAgentService) {}

  @Roles("investigator", "supervisor", "admin")
  @Get("status")
  status() {
    return this.autonomousAgent.status();
  }

  @Roles("supervisor", "admin")
  @Post("run-once")
  runOnce() {
    return this.autonomousAgent.runOnce("manual");
  }

  @Roles("supervisor", "admin")
  @Post("start")
  start() {
    return this.autonomousAgent.start();
  }

  @Roles("supervisor", "admin")
  @Post("stop")
  stop() {
    return this.autonomousAgent.stop();
  }
}
