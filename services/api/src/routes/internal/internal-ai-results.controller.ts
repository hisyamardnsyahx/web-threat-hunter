import { Body, Controller, Post, UseGuards } from "@nestjs/common";
import { Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from "class-validator";
import { EvidenceConfidence } from "../../common/domain";
import { InternalApiKeyGuard } from "../../auth/internal-api-key.guard";
import { QueueService } from "../../queues/queue.service";
import { InMemoryRepository } from "../../repositories/in-memory.repository";
import { AgentEventsService } from "../agent-events/agent-events.service";

class ClassificationResultDto {
  @IsBoolean()
  is_gambling_related!: boolean;

  @IsIn(["non_gambling", "possible_gambling", "suspected_gambling", "confirmed_gambling_indicator"])
  label!: "non_gambling" | "possible_gambling" | "suspected_gambling" | "confirmed_gambling_indicator";

  @IsIn(["slot", "casino", "sportsbook", "togel", "poker", "unknown", "non_gambling"])
  category!: "slot" | "casino" | "sportsbook" | "togel" | "poker" | "unknown" | "non_gambling";

  @IsNumber()
  @Min(0)
  @Max(1)
  confidence!: number;

  @IsIn(["low", "medium", "high", "critical"])
  risk_level!: "low" | "medium" | "high" | "critical";

  @IsString()
  reasoning!: string;

  @IsArray()
  @IsString({ each: true })
  matched_keywords!: string[];

  @IsArray()
  @IsString({ each: true })
  evidence_indicators!: string[];

  @IsString()
  false_positive_risk!: string;
}

class BankAccountEvidenceDto {
  @IsOptional()
  @IsString()
  bank_name?: string;

  @IsString()
  account_number!: string;

  @IsOptional()
  @IsString()
  account_holder?: string;

  @IsString()
  surrounding_text!: string;

  @IsNumber()
  @Min(0)
  @Max(1)
  confidence!: number;
}

class PhoneEvidenceDto {
  @IsString()
  number!: string;

  @IsOptional()
  @IsString()
  type?: string;

  @IsString()
  surrounding_text!: string;

  @IsNumber()
  @Min(0)
  @Max(1)
  confidence!: number;
}

class EwalletEvidenceDto {
  @IsString()
  provider!: string;

  @IsOptional()
  @IsString()
  identifier?: string;

  @IsString()
  surrounding_text!: string;

  @IsNumber()
  @Min(0)
  @Max(1)
  confidence!: number;
}

class PaymentEvidenceResultDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BankAccountEvidenceDto)
  bank_accounts!: BankAccountEvidenceDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PhoneEvidenceDto)
  phone_numbers!: PhoneEvidenceDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EwalletEvidenceDto)
  ewallets!: EwalletEvidenceDto[];

  @IsArray()
  @IsString({ each: true })
  payment_keywords!: string[];

  @IsBoolean()
  qris_detected!: boolean;

  @IsOptional()
  @IsString()
  qris_surrounding_text?: string;

  @IsString()
  evidence_summary!: string;

  @IsNumber()
  @Min(0)
  @Max(1)
  confidence!: number;
}

class StoreClassificationResultDto {
  @IsString()
  investigationId!: string;

  @IsString()
  targetId!: string;

  @IsString()
  crawledPageId!: string;

  @IsOptional()
  @IsString()
  sourceAgent?: string;

  @IsObject()
  @ValidateNested()
  @Type(() => ClassificationResultDto)
  result!: ClassificationResultDto;
}

class StoreExtractionResultDto {
  @IsString()
  investigationId!: string;

  @IsString()
  targetId!: string;

  @IsString()
  crawledPageId!: string;

  @IsOptional()
  @IsString()
  sourceAgent?: string;

  @IsObject()
  @ValidateNested()
  @Type(() => PaymentEvidenceResultDto)
  result!: PaymentEvidenceResultDto;
}

@Controller("internal/classification-results")
@UseGuards(InternalApiKeyGuard)
export class InternalClassificationResultsController {
  constructor(
    private readonly repository: InMemoryRepository,
    private readonly queueService: QueueService,
    private readonly agentEvents: AgentEventsService,
  ) {}

  @Post()
  async store(@Body() body: StoreClassificationResultDto) {
    const classification = this.repository.addClassification({
      targetId: body.targetId,
      crawledPageId: body.crawledPageId,
      label: body.result.label,
      category: body.result.category,
      confidence: body.result.confidence,
      riskLevel: body.result.risk_level,
      reasoning: body.result.reasoning,
      matchedKeywords: body.result.matched_keywords,
      evidenceIndicators: body.result.evidence_indicators,
      falsePositiveRisk: body.result.false_positive_risk,
    });
    this.agentEvents.record({
      investigationId: body.investigationId,
      targetId: body.targetId,
      crawledPageId: body.crawledPageId,
      agentId: body.sourceAgent || "classifier-agent",
      agentName: "Classifier Agent",
      channel: "classify",
      eventType: "classified",
      message: `AI classification stored: ${classification.label} (${classification.riskLevel}).`,
      metadata: {
        classificationId: classification.id,
        confidence: classification.confidence,
        sourceAgent: body.sourceAgent || "classifier-agent",
      },
    });

    if (!shouldExtractEvidence(classification.label)) {
      this.agentEvents.record({
        investigationId: body.investigationId,
        targetId: body.targetId,
        crawledPageId: body.crawledPageId,
        agentId: "extractor-agent",
        agentName: "Extractor Agent",
        channel: "extract",
        eventType: "completed",
        message: `AI extraction skipped: classification ${classification.label} is below suspected+ threshold.`,
        metadata: {
          classificationId: classification.id,
          threshold: "suspected+",
          sourceAgent: body.sourceAgent || "classifier-agent",
        },
      });
      return { stored: true, classificationId: classification.id, extractionQueued: false };
    }

    const page = this.repository.listCrawledPages(body.targetId).find((item) => item.id === body.crawledPageId);
    const queued = await this.queueService.enqueue("extraction", "EXTRACTION_JOB", {
      investigationId: body.investigationId,
      targetId: body.targetId,
      crawledPageId: body.crawledPageId,
      url: page?.url || "",
      visible_text: appendPaymentAccountsToText(page?.visibleText || "", page?.paymentAccounts || []),
      payment_accounts: page?.paymentAccounts || [],
    });

    this.agentEvents.record({
      investigationId: body.investigationId,
      targetId: body.targetId,
      crawledPageId: body.crawledPageId,
      agentId: "extractor-agent",
      agentName: "Extractor Agent",
      channel: "extract",
      eventType: "progress",
      message: `AI extraction queued after ${classification.label} classification.`,
      metadata: {
        classificationId: classification.id,
        queued,
        sourceAgent: body.sourceAgent || "classifier-agent",
      },
    });
    return { stored: true, classificationId: classification.id, extractionQueued: true, queued };
  }
}

@Controller("internal/extraction-results")
@UseGuards(InternalApiKeyGuard)
export class InternalExtractionResultsController {
  constructor(
    private readonly repository: InMemoryRepository,
    private readonly agentEvents: AgentEventsService,
  ) {}

  @Post()
  store(@Body() body: StoreExtractionResultDto) {
    const page = this.repository.listCrawledPages(body.targetId).find((item) => item.id === body.crawledPageId);
    const screenshotId = page?.screenshotId;
    const sourceAgent = body.sourceAgent || "extractor-agent";
    const records: Array<ReturnType<InMemoryRepository["addPaymentEvidence"]>> = [];

    for (const item of body.result.bank_accounts) {
      const accountNumber = normalizeDigits(item.account_number);
      if (accountNumber.length < 6) {
        continue;
      }
      records.push(
        this.repository.addPaymentEvidence({
          targetId: body.targetId,
          crawledPageId: body.crawledPageId,
          screenshotId,
          evidenceType: "bank_account" as const,
          value: accountNumber,
          normalizedValue: accountNumber,
          bankName: item.bank_name,
          accountHolder: item.account_holder,
          surroundingText:
            item.surrounding_text || formatBankEvidenceText(item.bank_name, accountNumber, item.account_holder),
          confidence: toEvidenceConfidence(item.confidence),
          sourceAgent,
        }),
      );
    }

    for (const item of body.result.phone_numbers) {
      const phoneNumber = normalizePhoneNumber(item.number);
      if (!phoneNumber) {
        continue;
      }
      records.push(
        this.repository.addPaymentEvidence({
          targetId: body.targetId,
          crawledPageId: body.crawledPageId,
          screenshotId,
          evidenceType: "phone_number" as const,
          value: phoneNumber,
          normalizedValue: phoneNumber,
          surroundingText: item.surrounding_text || formatPhoneEvidenceText(item.type, phoneNumber),
          confidence: toEvidenceConfidence(item.confidence),
          sourceAgent,
        }),
      );
    }

    for (const item of body.result.ewallets) {
      const provider = normalizeProvider(item.provider);
      const identifier = normalizeEwalletIdentifier(item.identifier);
      if (!provider || !identifier) {
        continue;
      }
      const value = `${provider}:${identifier}`;
      records.push(
        this.repository.addPaymentEvidence({
          targetId: body.targetId,
          crawledPageId: body.crawledPageId,
          screenshotId,
          evidenceType: "ewallet" as const,
          value,
          normalizedValue: value.toLowerCase(),
          surroundingText: item.surrounding_text || value,
          confidence: toEvidenceConfidence(item.confidence),
          sourceAgent,
        }),
      );
    }

    if (body.result.qris_detected) {
      records.push(
        this.repository.addPaymentEvidence({
          targetId: body.targetId,
          crawledPageId: body.crawledPageId,
          screenshotId,
          evidenceType: "qris",
          value: "QRIS",
          normalizedValue: "qris",
          surroundingText: body.result.qris_surrounding_text || body.result.evidence_summary || "QRIS detected",
          confidence: toEvidenceConfidence(Math.max(body.result.confidence, 0.75)),
          sourceAgent,
        }),
      );
    }

    this.agentEvents.record({
      investigationId: body.investigationId,
      targetId: body.targetId,
      crawledPageId: body.crawledPageId,
      agentId: sourceAgent,
      agentName: "Extractor Agent",
      channel: "extract",
      eventType: "extracted",
      message: `AI extraction stored ${records.length} payment/contact evidence record(s).`,
      metadata: { evidenceIds: records.map((item) => item.id), sourceAgent },
    });
    return { stored: true, evidenceIds: records.map((item) => item.id) };
  }
}

function toEvidenceConfidence(score: number): EvidenceConfidence {
  if (score >= 0.9) {
    return "critical";
  }
  if (score >= 0.7) {
    return "high";
  }
  if (score >= 0.4) {
    return "medium";
  }
  return "low";
}

function shouldExtractEvidence(label: ClassificationResultDto["label"]): boolean {
  return label === "suspected_gambling" || label === "confirmed_gambling_indicator";
}

function appendPaymentAccountsToText(visibleText: string, paymentAccounts: Array<Record<string, unknown>>): string {
  if (!paymentAccounts.length) {
    return visibleText;
  }
  const accountText = paymentAccounts
    .map((account) =>
      [
        account.method,
        account.bank_name,
        account.account_number,
        account.account_holder,
        account.raw_text,
      ]
        .filter(Boolean)
        .join(" "),
    )
    .join("\n");
  return `${visibleText}\n\nStructured payment accounts:\n${accountText}`;
}

function normalizeDigits(value: string | undefined): string {
  return (value || "").replace(/\D+/g, "");
}

function normalizeProvider(value: string | undefined): string {
  return (value || "").trim().replace(/\s+/g, " ").toUpperCase();
}

function normalizePhoneNumber(value: string | undefined): string {
  const raw = value || "";
  const match = raw.match(/(?:\+?62|0)[\d\s().-]{7,18}\d/);
  if (!match) {
    return "";
  }
  const compact = match[0].replace(/[^\d+]+/g, "");
  if (compact.startsWith("+")) {
    return `+${compact.slice(1).replace(/\D+/g, "")}`;
  }
  return compact.replace(/\D+/g, "");
}

function normalizeEwalletIdentifier(value: string | undefined): string {
  return normalizePhoneNumber(value) || normalizeDigits(value);
}

function formatBankEvidenceText(bankName: string | undefined, accountNumber: string, accountHolder: string | undefined): string {
  return [normalizeProvider(bankName), accountNumber, accountHolder ? `a/n ${accountHolder.trim()}` : ""]
    .filter(Boolean)
    .join(" ");
}

function formatPhoneEvidenceText(type: string | undefined, phoneNumber: string): string {
  return [type?.trim().toLowerCase(), phoneNumber].filter(Boolean).join(" ");
}
