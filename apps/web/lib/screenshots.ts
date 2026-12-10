import { Screenshot } from "./types";

export function screenshotImageSrc(
  screenshot?: Pick<Screenshot, "id">,
): string {
  if (!screenshot?.id) {
    return "";
  }
  return `/api/screenshot-content/${encodeURIComponent(screenshot.id)}`;
}
