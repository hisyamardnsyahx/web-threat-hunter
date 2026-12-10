import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createReadStream, existsSync } from "node:fs";
import { extname, resolve } from "node:path";
import { Readable } from "node:stream";
import { Screenshot } from "../../common/domain";

export type ScreenshotContent =
  | { kind: "bytes"; body: Buffer; contentType: string }
  | { kind: "stream"; body: Readable; contentType: string }
  | { kind: "redirect"; location: string };

@Injectable()
export class ScreenshotContentService {
  async resolve(screenshot: Screenshot): Promise<ScreenshotContent> {
    const storageUrl = screenshot.storageUrl.trim();
    if (!storageUrl) {
      throw new NotFoundException(
        `Screenshot ${screenshot.id} has no storage URL`,
      );
    }

    if (storageUrl.startsWith("data:")) {
      return dataUrlContent(storageUrl);
    }

    if (storageUrl.startsWith("s3://")) {
      return this.s3Content(storageUrl);
    }

    if (storageUrl.startsWith("http://") || storageUrl.startsWith("https://")) {
      return { kind: "redirect", location: storageUrl };
    }

    return localFileContent(storageUrl);
  }

  private async s3Content(storageUrl: string): Promise<ScreenshotContent> {
    const parsed = parseS3Uri(storageUrl);
    const client = new S3Client({
      endpoint: process.env.S3_ENDPOINT,
      region: process.env.S3_REGION || "us-east-1",
      credentials:
        process.env.S3_ACCESS_KEY && process.env.S3_SECRET_KEY
          ? {
              accessKeyId: process.env.S3_ACCESS_KEY,
              secretAccessKey: process.env.S3_SECRET_KEY,
            }
          : undefined,
      forcePathStyle: true,
    });

    const result = await client.send(
      new GetObjectCommand({ Bucket: parsed.bucket, Key: parsed.key }),
    );
    if (!result.Body) {
      throw new NotFoundException(`Screenshot object ${storageUrl} is empty`);
    }

    return {
      kind: "bytes",
      body: await bodyToBuffer(result.Body),
      contentType: result.ContentType || contentTypeFromPath(parsed.key),
    };
  }
}

function dataUrlContent(storageUrl: string): ScreenshotContent {
  const match = /^data:([^;,]+)?(?:;base64)?,(.*)$/s.exec(storageUrl);
  if (!match) {
    throw new BadRequestException("Invalid screenshot data URL");
  }
  const contentType = match[1] || "application/octet-stream";
  const payload = match[2] || "";
  return {
    kind: "bytes",
    body: Buffer.from(
      payload,
      storageUrl.includes(";base64,") ? "base64" : "utf8",
    ),
    contentType,
  };
}

async function localFileContent(
  storageUrl: string,
): Promise<ScreenshotContent> {
  const allowedRoot = resolve(
    process.env.SCREENSHOT_PROXY_LOCAL_ROOT ||
      process.env.LOCAL_SCREENSHOT_DIR ||
      "screenshots",
  );
  const resolved = resolve(storageUrl);
  if (!resolved.startsWith(allowedRoot) || !existsSync(resolved)) {
    throw new NotFoundException(
      "Screenshot file is not available to the API process",
    );
  }

  return {
    kind: "stream",
    body: createReadStream(resolved),
    contentType: contentTypeFromPath(resolved),
  };
}

function parseS3Uri(storageUrl: string): { bucket: string; key: string } {
  const withoutScheme = storageUrl.slice("s3://".length);
  const slashIndex = withoutScheme.indexOf("/");
  if (slashIndex <= 0 || slashIndex === withoutScheme.length - 1) {
    throw new BadRequestException("Invalid screenshot S3 URI");
  }
  return {
    bucket: withoutScheme.slice(0, slashIndex),
    key: withoutScheme.slice(slashIndex + 1),
  };
}

async function bodyToBuffer(body: unknown): Promise<Buffer> {
  if (body instanceof Uint8Array) {
    return Buffer.from(body);
  }

  if (body && typeof body === "object" && "transformToByteArray" in body) {
    const bytes = await (
      body as { transformToByteArray: () => Promise<Uint8Array> }
    ).transformToByteArray();
    return Buffer.from(bytes);
  }

  if (body instanceof Readable) {
    const chunks: Buffer[] = [];
    for await (const chunk of body) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  throw new BadRequestException("Unsupported screenshot object body");
}

function contentTypeFromPath(path: string): string {
  switch (extname(path).toLowerCase()) {
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".webp":
      return "image/webp";
    case ".gif":
      return "image/gif";
    case ".png":
    default:
      return "image/png";
  }
}
