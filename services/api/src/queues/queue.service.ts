import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { Queue } from "bullmq";
import IORedis from "ioredis";

type QueueName = "discovery" | "crawl" | "classification" | "extraction" | "report";

const queueConfig: Record<
  QueueName,
  {
    name: string;
    attempts: number;
    timeoutMs: number;
  }
> = {
  discovery: { name: "discovery", attempts: 2, timeoutMs: 60_000 },
  crawl: { name: "crawl", attempts: 1, timeoutMs: 30_000 },
  classification: { name: "classification", attempts: 2, timeoutMs: 60_000 },
  extraction: { name: "extraction", attempts: 2, timeoutMs: 60_000 },
  report: { name: "report", attempts: 1, timeoutMs: 120_000 },
};

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly connection?: IORedis;
  private readonly queues = new Map<QueueName, Queue>();

  constructor() {
    if (!process.env.REDIS_URL) {
      this.logger.warn("REDIS_URL is not configured; queue calls will be logged only.");
      return;
    }

    this.connection = new IORedis(process.env.REDIS_URL, {
      maxRetriesPerRequest: null,
    });

    for (const [key, config] of Object.entries(queueConfig) as Array<
      [QueueName, (typeof queueConfig)[QueueName]]
    >) {
      const queue = new Queue(config.name, {
        connection: this.connection,
        prefix: "judolhunter",
        defaultJobOptions: {
          attempts: config.attempts,
          backoff: {
            type: "exponential",
            delay: 2500,
          },
          removeOnComplete: 100,
          removeOnFail: 250,
        },
      });

      this.queues.set(key, queue);
      this.logger.log(`Queue initialized: ${config.name}`);
    }
  }

  async enqueue(
    queue: QueueName,
    jobName: string,
    payload: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const targetQueue = this.queues.get(queue);
    const config = queueConfig[queue];

    if (!targetQueue) {
      this.logger.log(`[queue:${queue}] ${jobName} ${JSON.stringify(payload)}`);

      return {
        mode: "memory",
        queue,
        jobName,
        payload,
      };
    }

    const job = await targetQueue.add(jobName, payload);

    await this.connection?.lpush(
      `judolhunter:${queue}:jobs`,
      JSON.stringify({
        name: jobName,
        data: payload,
        timeoutMs: config.timeoutMs,
      }),
    );

    return {
      mode: "redis",
      queue: config.name,
      jobId: job.id,
    };
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([...this.queues.values()].map((queue) => queue.close()));

    if (this.connection) {
      await this.connection.quit();
    }
  }
}