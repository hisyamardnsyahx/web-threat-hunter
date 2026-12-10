import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private client?: { $connect: () => Promise<void>; $disconnect: () => Promise<void> } & Record<string, unknown>;
  private initializing?: Promise<void>;

  async onModuleInit(): Promise<void> {
    await this.ensureConnected();
  }

  isEnabled(): boolean {
    return Boolean(process.env.DATABASE_URL && process.env.PRISMA_ENABLED === "true");
  }

  async getClient(): Promise<(({ $connect: () => Promise<void>; $disconnect: () => Promise<void> } & Record<string, unknown>) | undefined)> {
    await this.ensureConnected();
    return this.client;
  }

  private async ensureConnected(): Promise<void> {
    if (!this.isEnabled() || this.client) {
      return;
    }

    this.initializing ??= (async () => {
      const prismaModule = (await import("@prisma/client")) as unknown as {
        PrismaClient?: new () => { $connect: () => Promise<void>; $disconnect: () => Promise<void> } & Record<string, unknown>;
      };
      if (prismaModule.PrismaClient) {
        this.client = new prismaModule.PrismaClient();
        await this.client.$connect();
        this.logger.log("Prisma persistence connected.");
      }
    })().catch((error: unknown) => {
      this.logger.warn(`Prisma persistence disabled: ${error instanceof Error ? error.message : String(error)}`);
    });

    await this.initializing;
    if (!this.client) {
      this.initializing = undefined;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client?.$disconnect();
  }
}
