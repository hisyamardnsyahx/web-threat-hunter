import { Injectable } from "@nestjs/common";
import { ExaSearchResult } from "./exa-client";

type KeywordMemoryEntry = {
  term: string;
  score: number;
  frequency: number;
  firstSeenAt: number;
  lastSeenAt: number;
  domains: Set<string>;
};

const NEGATIVE_TERMS = [
  "news",
  "artikel",
  "article",
  "blog",
  "media",
  "berita",
  "review",
  "tips",
  "panduan",
  "category",
  "tag",
  "author",
  "topic",
  "read",
  "kompas",
  "detik",
  "tribun",
  "cnn",
  "cnbc",
  "bisnis",
  "tempo",
];
const NEGATIVE_FILTERS = NEGATIVE_TERMS.map((term) => `-${term}`).join(" ");

const PAYMENT_TERMS = [
  "qris",
  "dana",
  "ovo",
  "gopay",
  "shopeepay",
  "linkaja",
  "pulsa",
  "rekening",
  "bank",
  "bca",
  "bri",
  "bni",
  "mandiri",
  "cimb",
];
const OPERATIONAL_TERMS = [
  "login",
  "daftar",
  "register",
  "deposit",
  "depo",
  "withdraw",
  "wd",
  "wd cepat",
  "link alternatif",
  "bonus member baru",
  "bonus new member",
  "tanpa potongan",
  "depo 5k",
  "minimal deposit",
];
const PROVIDER_GAME_TERMS = [
  "pragmatic",
  "pgsoft",
  "mahjong",
  "mahjong ways",
  "scatter",
  "scatter hitam",
  "maxwin",
  "gacor",
  "rtp",
  "slot gacor",
  "togel online",
  "casino online",
  "anti rungkat",
];
const NOISE_TERMS = [
  "artikel",
  "article",
  "berita",
  "blog",
  "blogspot",
  "category",
  "tag",
  "author",
  "topic",
  "read more",
  "review",
  "tips",
  "panduan",
  "cara",
  "media",
  "news",
  "backlink",
  "finance",
  "ekonomi",
];
const GENERIC_BRANDS = new Set([
  "akun",
  "bonus",
  "daftar",
  "deposit",
  "gacor",
  "link",
  "login",
  "member",
  "qris",
  "register",
  "slot",
  "situs",
  "togel",
]);
const STOPWORDS = new Set([
  "dan",
  "atau",
  "yang",
  "untuk",
  "dengan",
  "dari",
  "the",
  "this",
  "that",
  "online",
  "resmi",
]);
const PROTECTED_OPERATIONAL_PATHS = new Set([
  "login",
  "register",
  "daftar",
  "deposit",
  "depo",
  "masuk",
]);
const MEDIA_DOMAINS = [
  "bisnis.com",
  "cnbcindonesia.com",
  "cnnindonesia.com",
  "detik.com",
  "kompas.com",
  "kompasiana.com",
  "tempo.co",
  "tribunnews.com",
];

@Injectable()
export class ExaQueryBuilder {
  private readonly memory = new Map<string, KeywordMemoryEntry>();
  private readonly generatedQueries = new Set<string>();

  build(keyword: string): string[] {
    const baseKeyword = normalizePhrase(keyword);
    if (!baseKeyword) {
      return [];
    }

    for (const term of extractTerms(baseKeyword)) {
      this.rememberTerm(term, 1.2, "");
    }

    const learnedTerms = this.topTerms(10);
    const providerTerms = unique([
      ...learnedTerms.filter((term) => PROVIDER_GAME_TERMS.includes(term)),
      "pgsoft",
      "pragmatic",
      "mahjong",
      "scatter",
      "maxwin",
      "gacor",
    ]);
    const paymentTerms = unique([
      ...learnedTerms.filter((term) => PAYMENT_TERMS.includes(term)),
      "qris",
      "dana",
      "ovo",
      "gopay",
    ]);
    const candidates = [
      `"${baseKeyword}" deposit qris daftar login`,
      `${baseKeyword} daftar akun deposit qris slot`,
      `${baseKeyword} login member deposit dana tanpa potongan`,
      `${baseKeyword} slot minimal deposit 10000 via qris`,
      `${baseKeyword} rekening admin slot deposit daftar login`,
      `${baseKeyword} nomor rekening deposit slot qris`,
      `${baseKeyword} link alternatif daftar deposit bank slot`,
      `${baseKeyword} promo member baru deposit ewallet qris`,
      `${baseKeyword} situs resmi daftar deposit pulsa qris`,
      `${baseKeyword} depo dana wd cepat`,
      `${baseKeyword} daftar depo 5k qris`,
      `${providerTerms[0]} ${baseKeyword} deposit qris`,
      `${providerTerms[1]} ${baseKeyword} login`,
      `${providerTerms[2]} ways deposit qris`,
      `${providerTerms[3]} ${providerTerms[4]} slot deposit`,
      `${paymentTerms[0]} tanpa potongan daftar slot`,
      `${paymentTerms[1]} deposit login member`,
      `link alternatif ${baseKeyword} deposit`,
      `bonus new member ${baseKeyword} qris`,
      `wd cepat ${baseKeyword} dana`,
    ];

    return this.finalizeQueries(candidates, 18);
  }

  buildFromResults(results: ExaSearchResult[], limit = 12): string[] {
    const candidates: string[] = [];

    for (const result of results) {
      const url = safeUrl(result.url);
      if (!url) {
        continue;
      }
      const resultScore = scoreResult(result, url);
      if (resultScore < 1.2) {
        continue;
      }

      const domain = normalizedDomain(url);
      const brand = brandTerm(result, url);
      const terms = unique(extractResultTerms(result, url)).sort(
        (a, b) => scoreTerm(b) - scoreTerm(a),
      );
      for (const term of terms) {
        this.rememberTerm(term, scoreTerm(term) + resultScore / 4, domain);
      }

      if (brand) {
        this.rememberTerm(brand, 1.4 + resultScore / 5, domain);
        candidates.push(
          `${brand} login deposit`,
          `${brand} deposit qris`,
          `${brand} daftar depo dana`,
          `${brand} register deposit qris`,
          `${brand} link alternatif login`,
          `${brand} rekening admin deposit`,
        );
      }

      const paymentTerms = terms.filter((term) => PAYMENT_TERMS.includes(term)).slice(0, 4);
      const providerTerms = terms.filter((term) => PROVIDER_GAME_TERMS.includes(term)).slice(0, 8);
      if (terms.includes("scatter") && terms.includes("maxwin")) {
        candidates.push("scatter maxwin deposit qris", "scatter hitam maxwin slot");
      }
      if (terms.includes("mahjong")) {
        candidates.push("mahjong ways deposit qris", "mahjong deposit dana");
      }
      if (terms.includes("wd cepat")) {
        candidates.push("wd cepat deposit dana");
      }
      if (terms.includes("depo 5k")) {
        candidates.push("depo 5k qris slot");
      }
      for (const provider of providerTerms) {
        candidates.push(
          `${provider} deposit qris`,
          `${provider} login daftar`,
          `${provider} slot gacor`,
        );
      }
      for (const payment of paymentTerms) {
        candidates.push(`${payment} deposit slot`, `${payment} tanpa potongan daftar`);
      }
    }

    for (const term of this.topTerms(8)) {
      if (!GENERIC_BRANDS.has(term)) {
        candidates.push(`${term} deposit qris`, `${term} login daftar`);
      }
    }

    return this.finalizeQueries(candidates, limit);
  }

  private rememberTerm(term: string, score: number, domain: string): void {
    const normalized = normalizePhrase(term);
    if (!isUsefulTerm(normalized)) {
      return;
    }
    const now = Date.now();
    const existing = this.memory.get(normalized);
    if (!existing) {
      this.memory.set(normalized, {
        term: normalized,
        score,
        frequency: 1,
        firstSeenAt: now,
        lastSeenAt: now,
        domains: domain ? new Set([domain]) : new Set(),
      });
      return;
    }
    existing.frequency += 1;
    existing.score += score;
    existing.lastSeenAt = now;
    if (domain) {
      existing.domains.add(domain);
    }
  }

  private topTerms(limit: number): string[] {
    const now = Date.now();
    return [...this.memory.values()]
      .sort((a, b) => memoryRank(b, now) - memoryRank(a, now))
      .map((entry) => entry.term)
      .slice(0, limit);
  }

  private finalizeQueries(candidates: string[], limit: number): string[] {
    const normalized = unique(
      candidates
        .map((candidate) => normalizeQuery(candidate))
        .filter((candidate) => candidate.length >= 8)
        .map((candidate) => `${candidate} ${NEGATIVE_FILTERS}`),
    );
    const unseen = normalized.filter((query) => !this.generatedQueries.has(query));
    const seen = normalized.filter((query) => this.generatedQueries.has(query));
    const selected = [...unseen, ...seen].slice(0, limit);
    for (const query of selected) {
      this.generatedQueries.add(query);
    }
    return selected;
  }
}

function extractResultTerms(result: ExaSearchResult, url: URL): string[] {
  const text = [
    url.hostname,
    url.pathname,
    result.title,
    result.summary || "",
    result.text || "",
    ...(result.highlights || []),
  ].join(" ");
  return extractTerms(text);
}

function extractTerms(text: string): string[] {
  const normalized = normalizePhrase(text);
  const terms: string[] = [];
  for (const phrase of [...PAYMENT_TERMS, ...OPERATIONAL_TERMS, ...PROVIDER_GAME_TERMS]) {
    if (normalized.includes(phrase)) {
      terms.push(phrase);
    }
  }
  for (const token of normalized.split(" ")) {
    if (isUsefulTerm(token)) {
      terms.push(token);
    }
  }
  return unique(terms);
}

function scoreResult(result: ExaSearchResult, url: URL): number {
  const text = [
    url.hostname,
    url.pathname,
    result.title,
    result.summary || "",
    result.text || "",
    ...(result.highlights || []),
  ]
    .join(" ")
    .toLowerCase();
  const operationalPathBoost = protectedPathScore(url);
  const positiveHits = [...PAYMENT_TERMS, ...OPERATIONAL_TERMS, ...PROVIDER_GAME_TERMS].filter((term) =>
    text.includes(term),
  ).length;
  const noiseHits = NOISE_TERMS.filter((term) => text.includes(term)).length;
  const mediaPenalty = MEDIA_DOMAINS.some((domain) => normalizedDomain(url).endsWith(domain)) ? 2 : 0;
  const articlePenalty = isArticleLike(url, text) && operationalPathBoost === 0 ? 2.2 : 0;
  return positiveHits * 0.6 + operationalPathBoost - noiseHits * 0.35 - mediaPenalty - articlePenalty;
}

function scoreTerm(term: string): number {
  if (PAYMENT_TERMS.includes(term)) {
    return 3;
  }
  if (OPERATIONAL_TERMS.includes(term)) {
    return 2.6;
  }
  if (PROVIDER_GAME_TERMS.includes(term)) {
    return 2.4;
  }
  if (GENERIC_BRANDS.has(term) || STOPWORDS.has(term)) {
    return -1;
  }
  return term.length >= 5 ? 1 : 0.3;
}

function memoryRank(entry: KeywordMemoryEntry, now: number): number {
  const ageHours = Math.max(0, (now - entry.lastSeenAt) / 3_600_000);
  const decay = Math.pow(0.96, ageHours);
  const domainBoost = Math.min(entry.domains.size, 5) * 0.5;
  return (entry.score + entry.frequency * 0.4 + domainBoost) * decay;
}

function brandTerm(result: ExaSearchResult, url: URL): string {
  const hostLabels = normalizedDomain(url)
    .split(".")
    .filter((label) => label.length >= 3 && !["www", "com", "net", "org", "co", "id"].includes(label));
  const titleTokens = normalizePhrase(result.title).split(" ");
  const titleCandidate = titleTokens.find((token) => isBrandCandidate(token));
  const hostCandidate = hostLabels.find((label) => isBrandCandidate(label)) || hostLabels[0] || "";
  return normalizePhrase(hostCandidate || (titleCandidate && !GENERIC_BRANDS.has(titleCandidate) ? titleCandidate : ""));
}

function isBrandCandidate(value: string): boolean {
  const normalized = normalizePhrase(value);
  return /^[a-z0-9]{4,24}$/.test(normalized) && !GENERIC_BRANDS.has(normalized) && !STOPWORDS.has(normalized);
}

function isUsefulTerm(term: string): boolean {
  return (
    Boolean(term) &&
    term.length >= 3 &&
    !STOPWORDS.has(term) &&
    !NOISE_TERMS.includes(term) &&
    !/^\d{1,4}$/.test(term)
  );
}

function protectedPathScore(url: URL): number {
  const parts = url.pathname
    .split("/")
    .map((part) => normalizePhrase(part))
    .filter(Boolean);
  return parts.some((part) => PROTECTED_OPERATIONAL_PATHS.has(part)) ? 2 : 0;
}

function isArticleLike(url: URL, text: string): boolean {
  const path = url.pathname.toLowerCase();
  if (/\/20\d{2}\/(?:0?[1-9]|1[0-2])\/(?:0?[1-9]|[12]\d|3[01])(?:\/|$)/.test(path)) {
    return true;
  }
  if (["/blog/", "/news/", "/artikel/", "/article/", "/category/", "/tag/", "/author/"].some((part) => path.includes(part))) {
    return true;
  }
  return NOISE_TERMS.filter((term) => text.includes(term)).length >= 4;
}

function safeUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function normalizedDomain(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, "");
}

function normalizePhrase(value: string): string {
  return value
    .toLowerCase()
    .replace(/https?:\/\//g, " ")
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeQuery(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9"\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}
