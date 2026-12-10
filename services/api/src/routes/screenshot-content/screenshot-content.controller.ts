import { Controller, Get, Param, Res, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import { Roles } from "../../auth/roles.decorator";
import { RolesGuard } from "../../auth/roles.guard";
import { InMemoryRepository } from "../../repositories/in-memory.repository";
import { ScreenshotContentService } from "./screenshot-content.service";

@Controller("screenshots")
export class ScreenshotContentController {
  constructor(
    private readonly repository: InMemoryRepository,
    private readonly content: ScreenshotContentService,
  ) {}

  @UseGuards(AuthGuard, RolesGuard)
  @Roles("analyst", "supervisor", "admin")
  @Get(":id/content")
  async contentById(@Param("id") id: string, @Res() response: any) {
    const screenshot = this.repository.getScreenshot(id);
    const content = await this.content.resolve(screenshot);
    if (content.kind === "redirect") {
      return response.redirect(content.location);
    }

    response.setHeader("Content-Type", content.contentType);
    response.setHeader("Cache-Control", "private, max-age=60");
    if (content.kind === "stream") {
      return content.body.pipe(response);
    }
    return response.send(content.body);
  }
}
