import { Injectable } from "@nestjs/common";
import { ExaSearchResult } from "./exa-client";

const blockedDomains = new Set([
  "bankmandiri.co.id",
  "bca.co.id",
  "bisnis.com",
  "cnbcindonesia.com",
  "cnnindonesia.com",
  "detik.com",
  "facebook.com",
  "google.com",
  "kompas.com",
  "kompasiana.com",
  "tempo.co",
  "tribunnews.com",
  "wikipedia.org",
  "youtube.com",
]);
const highSignalTerms = [
  "slot",
  "gacor",
  "rtp",
  "togel",
  "casino",
  "deposit",
  "depo",
  "qris",
  "dana",
  "rekening",
  "pulsa",
  "bank",
  "daftar",
  "login",
];
const lowSignalTerms = [
  "artikel",
  "backlink",
  "berita",
  "blog",
  "blogspot",
  "cara",
  "facebook",
  "forum",
  "mengapa",
  "panduan",
  "review",
  "tips",
  "wikipedia",
  "youtube",
];
const articlePathPattern = /\/20\d{2}\/(?:0?[1-9]|1[0-2])\/(?:0?[1-9]|[12]\d|3[01])(?:\/|$)/;
const articlePathTerms = new Set([
  "article",
  "artikel",
  "berita",
  "blog",
  "cara",
  "mengapa",
  "news",
  "panduan",
  "post",
  "posts",
  "review",
  "tips",
]);
const operationalTerms = [
  "ambil bonus",
  "customer service",
  "daftar",
  "deposit",
  "login",
  "masuk",
  "metode pembayaran",
  "min depo",
  "minimal deposit",
  "qris",
  "rekening",
  "withdraw",
];
const operationalHostTerms = ["slot", "qris", "depo", "deposit", "rtp", "gacor", "togel", "casino"];

@Injectable()
export class ExaResultRanker {
  dedupeAndRank(results: ExaSearchResult[]): ExaSearchResult[] {
    const seen = new Set<string>();
    const ranked = [...results]
      .filter((result) => {
        try {
          const url = new URL(result.url);
          const domain = url.hostname.replace(/^www\./, "");
          const key = `${domain}${url.pathname.replace(/\/$/, "")}`;
          if (isBlockedDomain(domain) || seen.has(key)) {
            return false;
          }
          seen.add(key);
          return true;
        } catch {
          return false;
        }
      })
      .map((result) => this.withAdjustedScore(result))
      .sort((a, b) => (b.score || 0) - (a.score || 0));

    return ranked;
  }

  private withAdjustedScore(result: ExaSearchResult): ExaSearchResult {
    const url = new URL(result.url);
    const haystack = [
      url.hostname,
      url.pathname,
      result.title,
      result.summary || "",
      result.text || "",
      ...(result.highlights || []),
    ]
      .join(" ")
      .toLowerCase();
    const highHits = highSignalTerms.filter((term) => haystack.includes(term)).length;
    const lowHits = lowSignalTerms.filter((term) => haystack.includes(term)).length;
    const score =
      (result.score || 0) +
      highHits * 0.08 +
      operationalLandingBoost(url, haystack) -
      lowHits * 0.12 -
      articlePenalty(url, haystack);

    return {
      ...result,
      score: Math.max(0, Number(score.toFixed(6))),
      crawlIntent: inferCrawlIntent(result),
    };
  }
}

function isBlockedDomain(domain: string): boolean {
  return [...blockedDomains].some((blocked) => domain === blocked || domain.endsWith(`.${blocked}`));
}

export function inferCrawlIntent(result: ExaSearchResult): string {
  const url = new URL(result.url);
  const haystack = [
    url.hostname,
    url.pathname,
    result.title,
    result.summary || "",
    result.text || "",
    ...(result.highlights || []),
  ]
    .join(" ")
    .toLowerCase();

  if (isHostedBlog(url) && !isExplicitOperationalPath(url)) {
    return "public_content_only";
  }
  if (isArticleLike(url, haystack) && !isOperationalPath(url)) {
    return "public_content_only";
  }
  if (["deposit", "depo", "qris", "rekening", "pulsa", "dana"].some((term) => haystack.includes(term))) {
    return "deposit_gated";
  }
  if (["register", "daftar"].some((term) => haystack.includes(term))) {
    return "needs_register";
  }
  if (haystack.includes("login") || haystack.includes("masuk")) {
    return "needs_login";
  }
  return "public_content_only";
}

function articlePenalty(url: URL, haystack: string): number {
  let penalty = 0;
  const path = url.pathname.toLowerCase();
  const pathParts = path.split("/").filter(Boolean);
  const longSlugParts = pathParts.filter((part) => (part.match(/-/g) || []).length >= 4);

  if (articlePathPattern.test(path)) {
    penalty += 0.7;
  }
  if (pathParts.some((part) => articlePathTerms.has(part))) {
    penalty += 0.45;
  }
  if (longSlugParts.length > 0 && [...articlePathTerms].some((term) => haystack.includes(term))) {
    penalty += 0.45;
  }
  if (["/tag/", "/category/", "/author/"].some((term) => path.includes(term))) {
    penalty += 0.35;
  }
  if (lowSignalTerms.filter((term) => haystack.includes(term)).length >= 3) {
    penalty += 0.35;
  }
  return penalty;
}

function operationalLandingBoost(url: URL, haystack: string): number {
  let boost = 0;
  const hostname = url.hostname.toLowerCase();
  const pathParts = url.pathname.split("/").filter(Boolean);
  const shortLandingPath = pathParts.length === 0 || (pathParts.length === 1 && (pathParts[0].match(/-/g) || []).length <= 2);
  const operationalHits = operationalTerms.filter((term) => haystack.includes(term)).length;

  if (shortLandingPath) {
    boost += 0.25;
  }
  if (operationalHostTerms.some((term) => hostname.includes(term))) {
    boost += 0.25;
  }
  if (operationalHits >= 3) {
    boost += 0.45;
  } else if (operationalHits >= 2) {
    boost += 0.25;
  }
  return boost;
}

function isArticleLike(url: URL, haystack: string): boolean {
  return articlePenalty(url, haystack) >= 0.45;
}

function isOperationalPath(url: URL): boolean {
  const pathParts = url.pathname.split("/").filter(Boolean).map((part) => part.toLowerCase());
  if (pathParts.length === 0) {
    return true;
  }
  return pathParts.length === 1 && ["daftar", "deposit", "depo", "login", "masuk", "register"].includes(pathParts[0]);
}

function isHostedBlog(url: URL): boolean {
  const hostname = url.hostname.toLowerCase();
  return ["blogspot.com", "wordpress.com"].some((host) => hostname === host || hostname.endsWith(`.${host}`));
}

function isExplicitOperationalPath(url: URL): boolean {
  const pathParts = url.pathname.split("/").filter(Boolean).map((part) => part.toLowerCase());
  return pathParts.length === 1 && ["daftar", "deposit", "depo", "login", "masuk", "register"].includes(pathParts[0]);
}
