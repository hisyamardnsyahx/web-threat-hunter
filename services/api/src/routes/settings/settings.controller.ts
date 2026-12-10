import { Body, Controller, Get, Patch, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import { Roles } from "../../auth/roles.decorator";
import { RolesGuard } from "../../auth/roles.guard";
import { InMemoryRepository } from "../../repositories/in-memory.repository";
import { UpdateSettingsDto } from "./dto";

@Controller("settings")
@UseGuards(AuthGuard, RolesGuard)
export class SettingsController {
  constructor(private readonly repository: InMemoryRepository) {}

  @Roles("supervisor", "admin")
  @Get()
  get() {
    return this.repository.getPublicSettings();
  }

  @Roles("admin")
  @Patch()
  update(@Body() body: UpdateSettingsDto) {
    this.repository.updateSettings(body);
    return this.repository.getPublicSettings();
  }
}
