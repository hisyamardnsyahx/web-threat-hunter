import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { QueueService } from "../src/queues/queue.service";

describe("Investigations API", () => {
  let app: INestApplication;
  let queueService: QueueService;
  let adminToken: string;
  let investigatorToken: string;
  let analystToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    queueService = moduleRef.get(QueueService);
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true }),
    );
    await app.init();

    adminToken = await login("admin@judolhunter.local", "judolhunter-admin");
    investigatorToken = await login(
      "investigator@judolhunter.local",
      "judolhunter-investigator",
    );
    analystToken = await login(
      "analyst@judolhunter.local",
      "judolhunter-analyst",
    );
  });

  afterAll(async () => {
    await app.close();
  });

  async function login(email: string, password: string): Promise<string> {
    const response = await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ email, password })
      .expect(201);
    expect(response.body.user.email).toBe(email);
    expect(response.body.accessToken).toBeTruthy();
    return response.body.accessToken;
  }

  function auth(token: string) {
    return `Bearer ${token}`;
  }

  it("rejects protected investigation mutations without a bearer token", async () => {
    await request(app.getHttpServer())
      .post("/api/investigations")
      .send({
        title: "Unauthenticated investigation",
        keywords: ["qris slot"],
        seedUrls: ["https://example.com"],
        searchMode: "auto",
        maxResults: 3,
        crawlDepth: 1,
        maxPagesPerDomain: 2,
      })
      .expect(401);
  });

  it("creates and runs an investigation", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Test investigation",
        keywords: ["qris slot"],
        seedUrls: ["https://example.com"],
        searchMode: "auto",
        maxResults: 3,
        crawlDepth: 1,
        maxPagesPerDomain: 2,
      })
      .expect(201);

    expect(created.body.createdBy).toBe("user_investigator");

    await request(app.getHttpServer())
      .post(`/api/investigations/${created.body.id}/run`)
      .set("Authorization", auth(investigatorToken))
      .expect(201);
    const detail = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}`)
      .expect(200);
    expect(detail.body.status).toBe("running");
    expect(detail.body.targets.length).toBeGreaterThanOrEqual(1);
  });

  it("creates an investigation from seed URLs without keywords", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Seed URL only investigation",
        keywords: [],
        seedUrls: ["https://seed-only.example"],
        searchMode: "auto",
        maxResults: 1,
        crawlDepth: 1,
        maxPagesPerDomain: 1,
      })
      .expect(201);

    expect(created.body.keywords).toEqual([]);
    expect(created.body.seedUrls).toEqual(["https://seed-only.example"]);

    const targets = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/targets`)
      .expect(200);
    expect(targets.body).toHaveLength(1);
    expect(targets.body[0].source).toBe("seed");
  });

  it("runs seed URL only investigations with crawl jobs only", async () => {
    const enqueueSpy = jest
      .spyOn(queueService, "enqueue")
      .mockImplementation(async (queue, jobName, payload) => ({
        mode: "memory",
        queue,
        jobName,
        payload,
      }));
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Seed URL direct crawl",
        keywords: [],
        seedUrls: ["https://direct-crawl.example"],
        searchMode: "auto",
        maxResults: 1,
        crawlDepth: 1,
        maxPagesPerDomain: 1,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/investigations/${created.body.id}/run`)
      .set("Authorization", auth(investigatorToken))
      .expect(201);

    expect(enqueueSpy).toHaveBeenCalledTimes(1);
    expect(enqueueSpy).toHaveBeenCalledWith(
      "crawl",
      "CRAWL_JOB",
      expect.objectContaining({
        investigationId: created.body.id,
        url: "https://direct-crawl.example",
      }),
    );
    expect(enqueueSpy).not.toHaveBeenCalledWith(
      "discovery",
      expect.any(String),
      expect.any(Object),
    );

    enqueueSpy.mockRestore();
  });

  it("marks an investigation failed when its only crawl target fails", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Single seed crawl failure",
        keywords: [],
        seedUrls: ["https://failure.example"],
        searchMode: "auto",
        maxResults: 1,
        crawlDepth: 1,
        maxPagesPerDomain: 1,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/investigations/${created.body.id}/run`)
      .set("Authorization", auth(investigatorToken))
      .expect(201);

    const targets = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/targets`)
      .expect(200);

    await request(app.getHttpServer())
      .post("/api/internal/crawl-results")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        targetId: targets.body[0].id,
        sourceAgent: "browser-use-worker",
        result: {
          url: targets.body[0].url,
          final_url: targets.body[0].url,
          status: "failed",
          title: "",
          meta_description: "",
          visible_text: "",
          links: [],
          buttons: [],
          forms: [],
          payment_indicators: [],
          gambling_indicators: [],
          error: "browser worker timeout",
        },
      })
      .expect(201);

    const detail = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}`)
      .expect(200);

    expect(detail.body.status).toBe("failed");
  });

  it("rejects investigations without keywords or seed URLs", async () => {
    await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Empty investigation source",
        keywords: [],
        seedUrls: [],
        searchMode: "auto",
        maxResults: 1,
        crawlDepth: 1,
        maxPagesPerDomain: 1,
      })
      .expect(400);
  });

  it("enforces role boundaries on settings", async () => {
    await request(app.getHttpServer()).get("/api/settings").expect(401);
    await request(app.getHttpServer())
      .patch("/api/settings")
      .set("Authorization", auth(analystToken))
      .send({ rateLimitPerMinute: 90 })
      .expect(403);

    const updated = await request(app.getHttpServer())
      .patch("/api/settings")
      .set("Authorization", auth(adminToken))
      .send({ rateLimitPerMinute: 90 })
      .expect(200);
    expect(updated.body.rateLimitPerMinute).toBe(90);
  });

  it("runs autonomous discovery without human-supplied keywords", async () => {
    await request(app.getHttpServer())
      .get("/api/autonomous/status")
      .expect(401);
    await request(app.getHttpServer())
      .post("/api/autonomous/start")
      .set("Authorization", auth(analystToken))
      .expect(403);

    const investigationsBeforeStart = await request(app.getHttpServer())
      .get("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .expect(200);
    const startStatus = await request(app.getHttpServer())
      .post("/api/autonomous/start")
      .set("Authorization", auth(adminToken))
      .expect(201);
    expect(startStatus.body.enabled).toBe(false);
    const investigationsAfterStart = await request(app.getHttpServer())
      .get("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .expect(200);
    expect(investigationsAfterStart.body).toHaveLength(
      investigationsBeforeStart.body.length,
    );

    const evidenceSource = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Autonomous evidence source",
        keywords: ["qris slot"],
        seedUrls: ["https://rekening-source.example"],
        searchMode: "auto",
        maxResults: 3,
        crawlDepth: 1,
        maxPagesPerDomain: 2,
      })
      .expect(201);
    const evidenceTargets = await request(app.getHttpServer())
      .get(`/api/investigations/${evidenceSource.body.id}/targets`)
      .expect(200);
    const evidenceTarget = evidenceTargets.body[0];
    const evidenceCrawl = await request(app.getHttpServer())
      .post("/api/internal/crawl-results")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: evidenceSource.body.id,
        targetId: evidenceTarget.id,
        sourceAgent: "test",
        result: {
          url: evidenceTarget.url,
          final_url: `${evidenceTarget.url}/deposit`,
          status: "success",
          title: "Slot deposit mandiri dana",
          meta_description: "Deposit rekening",
          visible_text:
            "Transfer MANDIRI 9988776655 a/n PT SUMBER dan deposit DANA.",
          links: [{ text: "Deposit", href: "/deposit", type: "deposit" }],
          buttons: ["Deposit"],
          forms: [],
          payment_indicators: ["deposit", "rekening", "dana"],
          gambling_indicators: ["slot"],
          payment_accounts: [
            {
              method: "bank",
              bank_name: "MANDIRI",
              account_number: "9988776655",
              account_holder: "PT SUMBER",
              raw_text: "MANDIRI 9988776655 a/n PT SUMBER",
            },
          ],
          screenshot_path: "test://autonomous-evidence",
        },
      })
      .expect(201);
    await request(app.getHttpServer())
      .post("/api/internal/extraction-results")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: evidenceSource.body.id,
        targetId: evidenceTarget.id,
        crawledPageId: evidenceCrawl.body.crawledPageId,
        sourceAgent: "ai-worker",
        result: {
          bank_accounts: [
            {
              bank_name: "MANDIRI",
              account_number: "9988776655",
              account_holder: "PT SUMBER",
              surrounding_text: "Transfer MANDIRI 9988776655 a/n PT SUMBER",
              confidence: 0.91,
            },
          ],
          phone_numbers: [],
          ewallets: [
            {
              provider: "DANA",
              identifier: "081234567890",
              surrounding_text: "Deposit DANA 081234567890",
              confidence: 0.82,
            },
          ],
          payment_keywords: ["deposit", "rekening"],
          qris_detected: false,
          evidence_summary: "Mandiri and DANA deposit evidence",
          confidence: 0.9,
        },
      })
      .expect(201);

    const started = await request(app.getHttpServer())
      .post("/api/autonomous/run-once")
      .set("Authorization", auth(adminToken))
      .expect(201);

    expect(started.body.investigation.createdBy).toBe("agent_autonomous");
    expect(started.body.keywords.length).toBeGreaterThan(0);
    expect(started.body.keywords).toEqual(
      expect.arrayContaining([expect.stringMatching(/mandiri|dana/)]),
    );
    expect(started.body.status.lastInvestigationId).toBe(
      started.body.investigation.id,
    );

    const status = await request(app.getHttpServer())
      .get("/api/autonomous/status")
      .set("Authorization", auth(investigatorToken))
      .expect(200);
    expect(status.body.runsToday).toBeGreaterThanOrEqual(1);
    expect(status.body.lastKeywords).toEqual(started.body.keywords);

    const detail = await request(app.getHttpServer())
      .get(`/api/investigations/${started.body.investigation.id}`)
      .expect(200);
    expect(detail.body.status).toBe("running");
  });

  it("requires the internal API key for worker callbacks", async () => {
    await request(app.getHttpServer())
      .post("/api/internal/agent-events")
      .send({
        investigationId: "inv_test",
        channel: "system",
        eventType: "progress",
        message: "missing internal key",
      })
      .expect(401);

    await request(app.getHttpServer())
      .post("/api/internal/agent-events")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: "inv_test",
        agentId: "classifier-agent",
        agentName: "Classifier Agent",
        channel: "system",
        eventType: "progress",
        message: "internal key accepted",
      })
      .expect(201);
  });

  it("rejects internal runtime events without a canonical agent id", async () => {
    await request(app.getHttpServer())
      .post("/api/internal/agent-events")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: "agent-runtime",
        channel: "system",
        eventType: "heartbeat",
        message: "missing canonical agent id",
      })
      .expect(400);

    await request(app.getHttpServer())
      .post("/api/internal/agent-events")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: "agent-runtime",
        agentId: "agent_1",
        agentName: "Agent A",
        channel: "system",
        eventType: "heartbeat",
        message: "legacy fake agent id",
      })
      .expect(400);
  });

  it("serves the exact screenshot image linked to stored crawl evidence", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Screenshot content evidence",
        keywords: ["qris slot"],
        seedUrls: ["https://screenshot.example"],
        searchMode: "auto",
        maxResults: 1,
        crawlDepth: 1,
        maxPagesPerDomain: 1,
      })
      .expect(201);
    const targets = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/targets`)
      .expect(200);
    const target = targets.body[0];
    const onePixelPng =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=";

    const crawl = await request(app.getHttpServer())
      .post("/api/internal/crawl-results")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        targetId: target.id,
        sourceAgent: "browser-agent",
        result: {
          url: target.url,
          final_url: `${target.url}/deposit`,
          status: "success",
          title: "Screenshot source",
          meta_description: "Screenshot source",
          visible_text: "Deposit QRIS visible.",
          links: [],
          buttons: [],
          forms: [],
          payment_indicators: ["qris"],
          gambling_indicators: ["slot"],
          screenshot_path: onePixelPng,
        },
      })
      .expect(201);

    const screenshot = await request(app.getHttpServer())
      .get(`/api/screenshots/${crawl.body.screenshotId}/content`)
      .set("Authorization", auth(analystToken))
      .expect(200);

    expect(screenshot.headers["content-type"]).toContain("image/png");
    expect(Buffer.isBuffer(screenshot.body)).toBe(true);
    expect(screenshot.body.length).toBeGreaterThan(0);
  });

  it("computes granular operational risk from crawl signals instead of only zero or fifty five", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Granular risk scoring",
        keywords: ["slot deposit qris"],
        seedUrls: ["https://granular-risk.example"],
        searchMode: "auto",
        maxResults: 1,
        crawlDepth: 1,
      })
      .expect(201);
    const target = (await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/targets`)
      .expect(200)).body[0];

    const crawl = await request(app.getHttpServer())
      .post("/api/internal/crawl-results")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        targetId: target.id,
        sourceAgent: "browser-agent",
        result: {
          url: target.url,
          final_url: `${target.url}/deposit`,
          status: "success",
          title: "Deposit Slot QRIS",
          meta_description: "Daftar dan login slot deposit QRIS.",
          visible_text: "Daftar slot, login, deposit QRIS, DANA, rekening BCA 1234567890.",
          links: [{ text: "Deposit", href: "/deposit", type: "deposit" }],
          buttons: ["Daftar", "Login", "Deposit"],
          forms: [{ name: "register", action: "/register", method: "post", fields: [] }],
          payment_indicators: ["deposit", "qris", "dana", "rekening"],
          payment_accounts: [],
          gambling_indicators: ["slot", "bonus new member"],
          screenshot_path: "test://granular-risk",
        },
      })
      .expect(201);

    const afterCrawl = await request(app.getHttpServer())
      .get(`/api/targets/${target.id}`)
      .set("Authorization", auth(investigatorToken))
      .expect(200);

    expect(afterCrawl.body.riskScore).toBeGreaterThan(55);
    expect(afterCrawl.body.riskScore).not.toBe(0);
    expect(afterCrawl.body.riskScore).not.toBe(55);

    await request(app.getHttpServer())
      .post("/api/internal/classification-results")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        targetId: target.id,
        crawledPageId: crawl.body.crawledPageId,
        sourceAgent: "classifier-agent",
        result: {
          is_gambling_related: true,
          label: "suspected_gambling",
          category: "slot",
          confidence: 0.66,
          risk_level: "high",
          reasoning: "Operational deposit/login/payment flow confirmed.",
          matched_keywords: ["slot", "deposit", "qris", "daftar", "login"],
          evidence_indicators: ["qris", "rekening"],
          false_positive_risk: "Low",
        },
      })
      .expect(201);

    const afterClassification = await request(app.getHttpServer())
      .get(`/api/targets/${target.id}`)
      .set("Authorization", auth(investigatorToken))
      .expect(200);

    expect(afterClassification.body.riskScore).toBeGreaterThanOrEqual(70);
  });

  it("stores discovery results and queues crawls from internal workers", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Discovery callback ingestion",
        keywords: ["qris slot"],
        seedUrls: [],
        searchMode: "auto",
        maxResults: 3,
        crawlDepth: 1,
        maxPagesPerDomain: 2,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/internal/discovery-results")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        sourceAgent: "discovery-worker",
        results: [
          {
            title: "Contoh target",
            url: "https://example.org/promo",
            summary: "slot qris deposit",
            highlights: ["slot", "qris"],
            score: 0.72,
            sourceQuery: "qris slot",
          },
          {
            title: "Blocked local",
            url: "http://127.0.0.1:8080",
            summary: "blocked",
          },
        ],
      })
      .expect(201)
      .expect((response) => {
        expect(response.body.created).toBe(1);
        expect(response.body.skippedUrls).toEqual(["http://127.0.0.1:8080"]);
      });

    const targets = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/targets`)
      .expect(200);
    expect(targets.body).toHaveLength(1);
    expect(targets.body[0].source).toBe("exa");
    expect(targets.body[0].url).toBe("https://example.org/promo");
  });

  it("stores public-content discovery results without queueing browser crawls", async () => {
    const enqueueSpy = jest
      .spyOn(queueService, "enqueue")
      .mockResolvedValue({ mode: "memory", queue: "crawl", jobName: "CRAWL_JOB", payload: {} });
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Public content discovery skip",
        keywords: ["qris slot"],
        seedUrls: [],
        searchMode: "auto",
        maxResults: 3,
        crawlDepth: 1,
        maxPagesPerDomain: 2,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/internal/discovery-results")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        sourceAgent: "discovery-worker",
        results: [
          {
            title: "Artikel berita qris slot",
            url: "https://example.org/news/qris-slot",
            summary: "artikel berita tentang qris slot",
            highlights: ["artikel", "berita"],
            score: 0.22,
            sourceQuery: "qris slot",
            crawlIntent: "public_content_only",
          },
        ],
      })
      .expect(201)
      .expect((response) => {
        expect(response.body.created).toBe(1);
        expect(response.body.queuedCrawlTargets).toEqual([]);
        expect(response.body.skippedCrawlTargets).toEqual([expect.any(String)]);
      });

    expect(enqueueSpy).not.toHaveBeenCalled();
    const targets = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/targets`)
      .expect(200);
    expect(targets.body).toHaveLength(1);
    expect(targets.body[0].url).toBe("https://example.org/news/qris-slot");
    enqueueSpy.mockRestore();
  });

  it("does not mark pipeline agents as running from API scheduling events only", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Queued without workers",
        keywords: ["qris slot"],
        seedUrls: [],
        searchMode: "auto",
        maxResults: 3,
        crawlDepth: 1,
        maxPagesPerDomain: 2,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/investigations/${created.body.id}/run`)
      .set("Authorization", auth(investigatorToken))
      .expect(201);

    const agents = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/agents`)
      .expect(200);
    expect(agents.body).toEqual([]);
  });

  it("reports five real runtime agents from worker heartbeats and job events", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Runtime agent metrics",
        keywords: ["qris slot"],
        seedUrls: [],
        searchMode: "auto",
        maxResults: 3,
        crawlDepth: 1,
        maxPagesPerDomain: 2,
      })
      .expect(201);

    const runtimeAgents = [
      ["discovery-agent", "Discovery Agent", "search"],
      ["browser-agent", "Browser Agent", "browser"],
      ["classifier-agent", "Classifier Agent", "classify"],
      ["extractor-agent", "Extractor Agent", "extract"],
      ["reporter-agent", "Reporter Agent", "report"],
    ];

    for (const [agentId, agentName, channel] of runtimeAgents) {
      await request(app.getHttpServer())
        .post("/api/internal/agent-events")
        .set("x-internal-api-key", "dev-internal-key")
        .send({
          investigationId: created.body.id,
          agentId,
          agentName,
          channel,
          eventType: "heartbeat",
          message: `${agentName} heartbeat.`,
          metadata: {
            role: `${agentName} runtime`,
            channels: [channel],
          },
        })
        .expect(201);
    }

    await request(app.getHttpServer())
      .post("/api/internal/discovery-results")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        sourceAgent: "discovery-agent",
        results: [
          {
            title: "Runtime target",
            url: "https://runtime-target.example/promo",
            summary: "slot qris deposit",
            highlights: ["slot", "qris"],
            score: 0.74,
            sourceQuery: "qris slot",
          },
        ],
      })
      .expect(201);

    const agents = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/agents`)
      .expect(200);
    const discovery = agents.body.find(
      (agent: { id: string }) => agent.id === "discovery-agent",
    );

    expect(discovery).toMatchObject({
      id: "discovery-agent",
      name: "Discovery Worker",
      status: "completed",
      health: "online",
      jobsStarted: 0,
      jobsCompleted: 1,
      jobsFailed: 0,
      latencySamples: 0,
    });
    expect(discovery.throughput).toBe("1 completed / 0 failed");
    expect(discovery.throughputPerMinute).toBe(1);
    expect(discovery.lastEvent).toContain("Discovered target");
    expect(discovery.lastSeenAt).toEqual(expect.any(String));
    expect(discovery.latency).toBe("n/a");
    expect(agents.body.map((agent: { id: string }) => agent.id).sort()).toEqual(
      [
        "browser-agent",
        "classifier-agent",
        "discovery-agent",
        "extractor-agent",
        "reporter-agent",
      ],
    );
    expect(agents.body).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "agent_1",
          throughput: "26/min",
          latency: "224ms",
        }),
      ]),
    );
  });

  it("merges global worker heartbeats into an active investigation agent view", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Global runtime heartbeat merge",
        keywords: ["qris slot"],
        seedUrls: ["https://global-heartbeat.example"],
        searchMode: "auto",
        maxResults: 1,
        crawlDepth: 1,
        maxPagesPerDomain: 1,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/internal/agent-events")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: "agent-runtime",
        agentId: "classifier-agent",
        agentName: "Classifier Agent",
        channel: "classify",
        eventType: "heartbeat",
        message: "Classifier Agent heartbeat.",
        metadata: {
          role: "Risk classification and false-positive review",
          channels: ["classify"],
          workerInstanceId: "classifier-agent:test",
        },
      })
      .expect(201);

    const agents = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/agents`)
      .expect(200);

    expect(agents.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "classifier-agent",
          name: "Classifier Agent",
          status: "standby",
          health: "online",
          workerInstanceId: "classifier-agent:test",
        }),
      ]),
    );
  });

  it("marks stale runtime agents offline instead of keeping old completed status forever", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Offline runtime status",
        keywords: ["qris slot"],
        seedUrls: ["https://offline-runtime.example"],
        searchMode: "auto",
        maxResults: 1,
        crawlDepth: 1,
        maxPagesPerDomain: 1,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/internal/agent-events")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        agentId: "extractor-agent",
        agentName: "Extractor Agent",
        channel: "extract",
        eventType: "completed",
        message: "Extractor Agent completed a job.",
        metadata: {
          durationMs: 250,
          role: "Payment and contact evidence extraction",
          channels: ["extract"],
          observedAt: new Date(Date.now() - 180_000).toISOString(),
        },
      })
      .expect(201);

    const agents = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/agents`)
      .expect(200);
    const extractor = agents.body.find((agent: { id: string }) => agent.id === "extractor-agent");

    expect(extractor.health).toBe("offline");
    expect(extractor.status).toBe("offline");
  });

  it("keeps a fresh investigation job online when a delayed global heartbeat has stale observedAt", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Delayed global heartbeat",
        keywords: ["qris slot"],
        seedUrls: ["https://delayed-heartbeat.example"],
        searchMode: "auto",
        maxResults: 1,
        crawlDepth: 1,
        maxPagesPerDomain: 1,
      })
      .expect(201);
    const freshObservedAt = new Date().toISOString();
    const staleHeartbeatObservedAt = new Date(Date.now() - 180_000).toISOString();

    await request(app.getHttpServer())
      .post("/api/internal/agent-events")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        agentId: "classifier-agent",
        agentName: "Classifier Agent",
        channel: "classify",
        eventType: "completed",
        message: "Classifier Agent completed a job.",
        metadata: {
          durationMs: 275,
          role: "Risk classification and false-positive review",
          channels: ["classify"],
          observedAt: freshObservedAt,
          workerInstanceId: "classifier-agent:fresh-job",
        },
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/internal/agent-events")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: "agent-runtime",
        agentId: "classifier-agent",
        agentName: "Classifier Agent",
        channel: "classify",
        eventType: "heartbeat",
        message: "Classifier Agent heartbeat.",
        metadata: {
          role: "Risk classification and false-positive review",
          channels: ["classify"],
          observedAt: staleHeartbeatObservedAt,
          workerInstanceId: "classifier-agent:delayed-heartbeat",
        },
      })
      .expect(201);

    const agents = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/agents`)
      .expect(200);
    const classifier = agents.body.find(
      (agent: { id: string }) => agent.id === "classifier-agent",
    );

    expect(classifier).toMatchObject({
      id: "classifier-agent",
      health: "online",
      status: "completed",
      lastEvent: "Classifier Agent completed a job.",
      lastSeenAt: freshObservedAt,
    });
    expect(classifier.lastSeenAt).not.toBe(staleHeartbeatObservedAt);
  });

  it("keeps a fresh health timestamp when a delayed investigation event has stale observedAt", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Delayed investigation event",
        keywords: ["qris slot"],
        seedUrls: ["https://delayed-investigation-event.example"],
        searchMode: "auto",
        maxResults: 1,
        crawlDepth: 1,
        maxPagesPerDomain: 1,
      })
      .expect(201);
    const freshObservedAt = new Date().toISOString();
    const staleObservedAt = new Date(Date.now() - 180_000).toISOString();

    await request(app.getHttpServer())
      .post("/api/internal/agent-events")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        agentId: "classifier-agent",
        agentName: "Classifier Agent",
        channel: "classify",
        eventType: "completed",
        message: "Fresh classifier event",
        metadata: {
          role: "Risk classification and false-positive review",
          channels: ["classify"],
          observedAt: freshObservedAt,
        },
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/internal/agent-events")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        agentId: "classifier-agent",
        agentName: "Classifier Agent",
        channel: "classify",
        eventType: "heartbeat",
        message: "Delayed stale classifier event",
        metadata: {
          role: "Risk classification and false-positive review",
          channels: ["classify"],
          observedAt: staleObservedAt,
        },
      })
      .expect(201);

    const agents = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/agents`)
      .expect(200);
    const classifier = agents.body.find(
      (agent: { id: string }) => agent.id === "classifier-agent",
    );

    expect(classifier.health).toBe("online");
    expect(classifier.status).toBe("completed");
    expect(classifier.lastEvent).toBe("Fresh classifier event");
    expect(classifier.lastSeenAt).toBe(freshObservedAt);
    expect(classifier.lastSeenAt).not.toBe(staleObservedAt);
  });

  it("does not let global heartbeats override investigation runtime events", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Global heartbeat does not override job status",
        keywords: ["qris slot"],
        seedUrls: ["https://heartbeat-override.example"],
        searchMode: "auto",
        maxResults: 1,
        crawlDepth: 1,
        maxPagesPerDomain: 1,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/internal/agent-events")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        agentId: "classifier-agent",
        agentName: "Classifier Agent",
        channel: "classify",
        eventType: "completed",
        message: "Classifier Agent completed a classification job.",
        metadata: {
          role: "Risk classification and false-positive review",
          channels: ["classify"],
          durationMs: 275,
          workerInstanceId: "classifier-agent:job",
        },
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/internal/agent-events")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: "agent-runtime",
        agentId: "classifier-agent",
        agentName: "Classifier Agent",
        channel: "classify",
        eventType: "heartbeat",
        message: "Classifier Agent heartbeat.",
        metadata: {
          role: "Risk classification and false-positive review",
          channels: ["classify"],
          workerInstanceId: "classifier-agent:heartbeat",
        },
      })
      .expect(201);

    const agents = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/agents`)
      .expect(200);
    const classifier = agents.body.find(
      (agent: { id: string }) => agent.id === "classifier-agent",
    );

    expect(classifier).toMatchObject({
      id: "classifier-agent",
      status: "completed",
      health: "online",
      jobsCompleted: 1,
      latency: "275ms",
      latencyMs: 275,
      latencySamples: 1,
      throughput: "1 completed / 0 failed",
      workerInstanceId: "classifier-agent:heartbeat",
    });
    expect(classifier.lastEvent).toBe("Classifier Agent completed a classification job.");
  });

  it("stores a ten-target evidence workflow from discovery through report generation", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Ten target evidence workflow",
        keywords: ["rekening slot"],
        seedUrls: [],
        searchMode: "auto",
        maxResults: 10,
        crawlDepth: 1,
        maxPagesPerDomain: 2,
      })
      .expect(201);
    const queued = await request(app.getHttpServer())
      .post(`/api/investigations/${created.body.id}/run`)
      .set("Authorization", auth(investigatorToken))
      .expect(201);
    expect(queued.body.queued.payload.keywords).toEqual(["rekening slot"]);

    const results = Array.from({ length: 10 }, (_, index) => ({
      title: `Target slot rekening ${index + 1}`,
      url: `https://target-${index + 1}.example/deposit`,
      summary: "slot deposit rekening qris",
      highlights: ["slot", "deposit", "rekening"],
      score: 0.9,
      sourceQuery: "rekening slot",
      crawlIntent: "deposit_gated",
    }));

    await request(app.getHttpServer())
      .post("/api/internal/discovery-results")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        sourceAgent: "discovery-worker",
        results,
      })
      .expect(201)
      .expect((response) => {
        expect(response.body.created).toBe(10);
      });

    const targets = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/targets`)
      .expect(200);
    expect(targets.body).toHaveLength(10);

    for (const [index, target] of targets.body.entries()) {
      const accountNumber = `88000000${String(index).padStart(2, "0")}`;
      const crawl = await request(app.getHttpServer())
        .post("/api/internal/crawl-results")
        .set("x-internal-api-key", "dev-internal-key")
        .send({
          investigationId: created.body.id,
          targetId: target.id,
          sourceAgent: "browser-use-worker",
          result: {
            url: target.url,
            final_url: target.url,
            status: "partial_success",
            title: target.title,
            meta_description: "Deposit rekening dan QRIS",
            visible_text: `Daftar slot deposit BCA ${accountNumber} a/n PT TARGET ${index}`,
            links: [{ text: "Deposit", href: "/deposit", type: "deposit" }],
            buttons: ["Daftar", "Deposit"],
            forms: [],
            payment_indicators: ["deposit", "rekening"],
            payment_accounts: [
              {
                method: "bank",
                bank_name: "BCA",
                account_number: accountNumber,
                account_holder: `PT TARGET ${index}`,
                raw_text: `BCA ${accountNumber} a/n PT TARGET ${index}`,
              },
            ],
            gambling_indicators: ["slot"],
            screenshot_path: `test://workflow-${index}`,
          },
        })
        .expect(201);

      await request(app.getHttpServer())
        .post("/api/internal/classification-results")
        .set("x-internal-api-key", "dev-internal-key")
        .send({
          investigationId: created.body.id,
          targetId: target.id,
          crawledPageId: crawl.body.crawledPageId,
          sourceAgent: "ai-worker",
          result: {
            is_gambling_related: true,
            label: "suspected_gambling",
            category: "slot",
            confidence: 0.86,
            risk_level: "high",
            reasoning: "slot and rekening deposit flow",
            matched_keywords: ["slot", "deposit", "rekening"],
            evidence_indicators: ["bank_account"],
            false_positive_risk: "Low",
          },
        })
        .expect(201);

      await request(app.getHttpServer())
        .post("/api/internal/extraction-results")
        .set("x-internal-api-key", "dev-internal-key")
        .send({
          investigationId: created.body.id,
          targetId: target.id,
          crawledPageId: crawl.body.crawledPageId,
          sourceAgent: "ai-worker",
          result: {
            bank_accounts: [
              {
                bank_name: "BCA",
                account_number: accountNumber,
                account_holder: `PT TARGET ${index}`,
                surrounding_text: `BCA ${accountNumber} a/n PT TARGET ${index}`,
                confidence: 0.88,
              },
            ],
            phone_numbers: [],
            ewallets: [],
            payment_keywords: ["deposit"],
            qris_detected: false,
            evidence_summary: "Bank account evidence detected",
            confidence: 0.88,
          },
        })
        .expect(201);
    }

    const report = await request(app.getHttpServer())
      .post(`/api/investigations/${created.body.id}/reports`)
      .set("Authorization", auth(analystToken))
      .send({ format: "json" })
      .expect(201);
    const downloaded = await request(app.getHttpServer())
      .get(`/api/reports/${report.body.id}/download`)
      .set("Authorization", auth(analystToken))
      .expect(200);
    const content = JSON.parse(downloaded.body.content);
    expect(content.summary.totalTargets).toBe(10);
    expect(content.summary.evidenceCount).toBeGreaterThanOrEqual(10);
    expect(
      content.evidence.map((item: { bankName?: string }) => item.bankName),
    ).toEqual(expect.arrayContaining(["BCA"]));
  });

  it("stores AI classification and extraction results from internal workers", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "AI result ingestion",
        keywords: ["qris slot"],
        seedUrls: ["https://example.com"],
        searchMode: "auto",
        maxResults: 3,
        crawlDepth: 1,
        maxPagesPerDomain: 2,
      })
      .expect(201);
    const targets = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/targets`)
      .expect(200);
    const target = targets.body[0];
    const crawled = await request(app.getHttpServer())
      .post("/api/internal/crawl-results")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        targetId: target.id,
        sourceAgent: "test",
        result: {
          url: target.url,
          final_url: target.url,
          status: "success",
          title: "Slot deposit qris",
          meta_description: "Deposit QRIS",
          visible_text: "Daftar slot deposit qris admin WhatsApp 087864030407",
          links: [],
          buttons: ["Daftar", "Deposit"],
          forms: [],
          payment_indicators: ["qris", "deposit", "whatsapp"],
          gambling_indicators: ["slot"],
          screenshot_path: "test://screenshot",
        },
      })
      .expect(201);

    const classification = await request(app.getHttpServer())
      .post("/api/internal/classification-results")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        targetId: target.id,
        crawledPageId: crawled.body.crawledPageId,
        sourceAgent: "ai-worker",
        result: {
          is_gambling_related: true,
          label: "suspected_gambling",
          category: "slot",
          confidence: 0.88,
          risk_level: "high",
          reasoning: "slot and QRIS deposit indicators appear together",
          matched_keywords: ["slot", "qris", "deposit"],
          evidence_indicators: ["qris", "deposit"],
          false_positive_risk: "Low",
        },
      })
      .expect(201);
    expect(classification.body.stored).toBe(true);
    expect(classification.body.extractionQueued).toBe(true);

    const extraction = await request(app.getHttpServer())
      .post("/api/internal/extraction-results")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        targetId: target.id,
        crawledPageId: crawled.body.crawledPageId,
        sourceAgent: "ai-worker",
        result: {
          bank_accounts: [
            {
              bank_name: "BCA",
              account_number: "1234567890",
              account_holder: "PT CONTOH",
              surrounding_text: "Transfer BCA 1234567890 a/n PT CONTOH",
              confidence: 0.78,
            },
          ],
          phone_numbers: [
            {
              number: "+6287864030407",
              type: "whatsapp",
              surrounding_text: "admin WhatsApp 087864030407",
              confidence: 0.86,
            },
          ],
          ewallets: [],
          payment_keywords: ["deposit"],
          qris_detected: true,
          evidence_summary: "QRIS and deposit evidence detected",
          confidence: 0.82,
        },
      })
      .expect(201);
    expect(extraction.body.evidenceIds.length).toBe(3);

    const targetDetail = await request(app.getHttpServer())
      .get(`/api/targets/${target.id}`)
      .expect(200);
    expect(targetDetail.body.classification.label).toBe("suspected_gambling");
    expect(
      targetDetail.body.evidence.map(
        (item: { normalizedValue: string }) => item.normalizedValue,
      ),
    ).toEqual(expect.arrayContaining(["1234567890", "+6287864030407", "qris"]));
    expect(
      targetDetail.body.evidence.map(
        (item: { normalizedValue: string }) => item.normalizedValue,
      ),
    ).not.toContain("deposit");
  });

  it("stores only structured payment evidence values and links each item to the source screenshot", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Clean structured evidence",
        keywords: ["rekening qris"],
        seedUrls: ["https://clean-evidence.example"],
        searchMode: "auto",
        maxResults: 3,
        crawlDepth: 1,
        maxPagesPerDomain: 2,
      })
      .expect(201);
    const targets = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/targets`)
      .expect(200);
    const target = targets.body[0];
    const firstCrawl = await request(app.getHttpServer())
      .post("/api/internal/crawl-results")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        targetId: target.id,
        sourceAgent: "test",
        result: {
          url: `${target.url}/landing`,
          final_url: `${target.url}/landing`,
          status: "success",
          title: "Landing",
          meta_description: "Landing",
          visible_text: "Landing page without evidence",
          links: [],
          buttons: [],
          forms: [],
          payment_indicators: [],
          gambling_indicators: [],
          screenshot_path: "test://wrong-screenshot",
        },
      })
      .expect(201);
    const evidenceCrawl = await request(app.getHttpServer())
      .post("/api/internal/crawl-results")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        targetId: target.id,
        sourceAgent: "test",
        result: {
          url: `${target.url}/deposit`,
          final_url: `${target.url}/deposit`,
          status: "success",
          title: "Deposit",
          meta_description: "Deposit",
          visible_text: "Transfer BCA 1234-567-890 a/n PT CONTOH untuk deposit slot. Admin WA +62 878-6403-0407.",
          links: [],
          buttons: ["Deposit"],
          forms: [],
          payment_indicators: ["rekening", "qris", "whatsapp"],
          gambling_indicators: ["slot"],
          screenshot_path: "test://correct-evidence-screenshot",
        },
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/internal/extraction-results")
      .set("x-internal-api-key", "dev-internal-key")
      .send({
        investigationId: created.body.id,
        targetId: target.id,
        crawledPageId: evidenceCrawl.body.crawledPageId,
        sourceAgent: "ai-worker",
        result: {
          bank_accounts: [
            {
              bank_name: "BCA",
              account_number: "1234-567-890 untuk deposit slot",
              account_holder: "PT CONTOH",
              surrounding_text: "Transfer BCA 1234-567-890 a/n PT CONTOH untuk deposit slot",
              confidence: 0.91,
            },
          ],
          phone_numbers: [
            {
              number: "admin WA +62 878-6403-0407 untuk deposit",
              type: "whatsapp",
              surrounding_text: "Admin WA +62 878-6403-0407 untuk deposit cepat",
              confidence: 0.86,
            },
          ],
          ewallets: [
            {
              provider: "DANA",
              identifier: "0812 3456 7890 deposit slot",
              surrounding_text: "Deposit DANA 0812 3456 7890",
              confidence: 0.82,
            },
          ],
          payment_keywords: ["deposit", "slot", "bonus"],
          qris_detected: true,
          evidence_summary: "QRIS tersedia untuk deposit slot dan bonus",
          confidence: 0.88,
        },
      })
      .expect(201);

    const targetDetail = await request(app.getHttpServer())
      .get(`/api/targets/${target.id}`)
      .expect(200);
    const evidence = targetDetail.body.evidence as Array<{
      evidenceType: string;
      value: string;
      normalizedValue: string;
      surroundingText: string;
      screenshotId: string;
    }>;
    const byType = Object.fromEntries(evidence.map((item) => [item.evidenceType, item]));

    expect(firstCrawl.body.screenshotId).not.toBe(evidenceCrawl.body.screenshotId);
    expect(byType.bank_account.value).toBe("1234567890");
    expect(byType.bank_account.surroundingText).toBe("Transfer BCA 1234-567-890 a/n PT CONTOH untuk deposit slot");
    expect(byType.phone_number.value).toBe("+6287864030407");
    expect(byType.phone_number.surroundingText).toBe("Admin WA +62 878-6403-0407 untuk deposit cepat");
    expect(byType.ewallet.value).toBe("DANA:081234567890");
    expect(byType.ewallet.surroundingText).toBe("Deposit DANA 0812 3456 7890");
    expect(byType.qris.value).toBe("QRIS");
    expect(byType.qris.surroundingText).toBe("QRIS tersedia untuk deposit slot dan bonus");
    expect(evidence.map((item) => item.normalizedValue)).not.toEqual(
      expect.arrayContaining(["deposit", "slot", "bonus"]),
    );
    expect(evidence.every((item) => item.screenshotId === evidenceCrawl.body.screenshotId)).toBe(true);
  });

  it("queues extraction only after suspected or confirmed classifications", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/investigations")
      .set("Authorization", auth(investigatorToken))
      .send({
        title: "Classification-gated extraction",
        keywords: ["rekening slot"],
        seedUrls: [
          "https://non-gambling.example",
          "https://possible.example",
          "https://suspected.example",
          "https://confirmed.example",
        ],
        searchMode: "auto",
        maxResults: 4,
        crawlDepth: 1,
        maxPagesPerDomain: 1,
      })
      .expect(201);
    const targets = await request(app.getHttpServer())
      .get(`/api/investigations/${created.body.id}/targets`)
      .expect(200);
    const labels = [
      { label: "non_gambling", risk: "low", queued: false },
      { label: "possible_gambling", risk: "medium", queued: false },
      { label: "suspected_gambling", risk: "high", queued: true },
      { label: "confirmed_gambling_indicator", risk: "critical", queued: true },
    ] as const;

    for (const [index, scenario] of labels.entries()) {
      const target = targets.body[index];
      const crawled = await request(app.getHttpServer())
        .post("/api/internal/crawl-results")
        .set("x-internal-api-key", "dev-internal-key")
        .send({
          investigationId: created.body.id,
          targetId: target.id,
          sourceAgent: "test",
          result: {
            url: target.url,
            final_url: target.url,
            status: "success",
            title: `Classification gate ${scenario.label}`,
            meta_description: "Deposit rekening",
            visible_text: "Daftar slot deposit BCA 1234567890 a/n PT CONTOH",
            links: [{ text: "Deposit", href: "/deposit", type: "deposit" }],
            buttons: ["Daftar", "Deposit"],
            forms: [],
            payment_indicators: ["deposit", "rekening"],
            payment_accounts: [
              {
                method: "bank",
                bank_name: "BCA",
                account_number: "1234567890",
                account_holder: "PT CONTOH",
                raw_text: "BCA 1234567890 a/n PT CONTOH",
              },
            ],
            gambling_indicators:
              scenario.label === "non_gambling" ? [] : ["slot"],
            screenshot_path: `test://classification-gate-${index}`,
          },
        })
        .expect(201);

      const classification = await request(app.getHttpServer())
        .post("/api/internal/classification-results")
        .set("x-internal-api-key", "dev-internal-key")
        .send({
          investigationId: created.body.id,
          targetId: target.id,
          crawledPageId: crawled.body.crawledPageId,
          sourceAgent: "ai-worker",
          result: {
            is_gambling_related: scenario.queued,
            label: scenario.label,
            category:
              scenario.label === "non_gambling" ? "non_gambling" : "slot",
            confidence: scenario.queued ? 0.9 : 0.45,
            risk_level: scenario.risk,
            reasoning: `classification gate ${scenario.label}`,
            matched_keywords:
              scenario.label === "non_gambling"
                ? []
                : ["slot", "deposit", "rekening"],
            evidence_indicators: ["bank_account"],
            false_positive_risk: scenario.queued ? "Low" : "High",
          },
        })
        .expect(201);

      expect(classification.body.extractionQueued).toBe(scenario.queued);
      if (scenario.queued) {
        expect(classification.body.queued.queue).toBe("extraction");
        expect(
          classification.body.queued.payload.payment_accounts,
        ).toHaveLength(1);
      } else {
        expect(classification.body.queued).toBeUndefined();
      }
    }
  });
});
