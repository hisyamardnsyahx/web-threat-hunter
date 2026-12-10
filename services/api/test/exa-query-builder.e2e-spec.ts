import { ExaSearchResult } from "../src/services/exa/exa-client";
import { ExaQueryBuilder } from "../src/services/exa/query-builder";

describe("ExaQueryBuilder adaptive intelligence", () => {
  it("generates diverse transactional queries with anti-noise operators", () => {
    const queries = new ExaQueryBuilder().build("slot qris");

    expect(queries.length).toBeGreaterThanOrEqual(14);
    expect(new Set(queries).size).toBe(queries.length);
    expect(queries.every((query) => query.includes("-news"))).toBe(true);
    expect(queries.every((query) => query.includes("-blog"))).toBe(true);
    expect(queries.every((query) => query.includes("-kompas"))).toBe(true);
    expect(queries.some((query) => query.includes('"slot qris"'))).toBe(true);
    expect(queries.some((query) => query.includes("link alternatif"))).toBe(true);
    expect(queries.some((query) => query.includes("deposit qris"))).toBe(true);
    expect(queries.some((query) => query.includes("depo dana"))).toBe(true);
    expect(queries.some((query) => query.includes("pgsoft") || query.includes("pragmatic"))).toBe(true);
  });

  it("learns payment, provider, game, and operational terms from results", () => {
    const builder = new ExaQueryBuilder();
    const followUps = builder.buildFromResults(
      [
        result({
          title: "Raja Maxwin Login Deposit QRIS",
          url: "https://rajawin88.example/login",
          summary: "Slot PGSoft mahjong ways scatter hitam maxwin deposit qris dana wd cepat.",
          highlights: ["bonus new member", "anti rungkat", "depo 5k", "gopay ovo"],
          text: "Daftar akun lalu pilih deposit QRIS atau DANA tanpa potongan.",
        }),
      ],
      20,
    );

    expect(followUps.length).toBeGreaterThanOrEqual(8);
    expect(followUps.some((query) => query.includes("rajawin88 login deposit"))).toBe(true);
    expect(followUps.some((query) => query.includes("pgsoft") && query.includes("qris"))).toBe(true);
    expect(followUps.some((query) => query.includes("mahjong") && query.includes("deposit"))).toBe(true);
    expect(followUps.some((query) => query.includes("scatter") && query.includes("maxwin"))).toBe(true);
    expect(followUps.some((query) => query.includes("wd cepat") || query.includes("depo 5k"))).toBe(true);
    expect(followUps.every((query) => query.includes("-artikel"))).toBe(true);
  });

  it("suppresses article spam but preserves operational login and deposit paths", () => {
    const builder = new ExaQueryBuilder();
    const followUps = builder.buildFromResults(
      [
        result({
          title: "Artikel berita slot dan ekonomi digital",
          url: "https://media.example.com/blog/2026/05/28/cara-main-slot-qris",
          summary: "Artikel news blog review tips backlink media.",
          highlights: ["category tag author read more"],
        }),
        result({
          title: "Login Member Deposit Dana",
          url: "https://operasional88.example/deposit",
          summary: "Daftar login deposit dana qris rekening admin slot gacor.",
          highlights: ["register", "withdraw", "bonus member baru"],
        }),
      ],
      20,
    );

    expect(followUps.some((query) => query.startsWith("media "))).toBe(false);
    expect(followUps.some((query) => query.includes("operasional88 login deposit"))).toBe(true);
    expect(followUps.some((query) => query.includes("operasional88 daftar depo"))).toBe(true);
  });

  it("extracts brands from hostnames when titles start with generic terms", () => {
    const followUps = new ExaQueryBuilder().buildFromResults(
      [
        result({
          title: "Login daftar deposit slot gacor",
          url: "https://bintangwd777.example/register",
          summary: "Daftar deposit qris dana pgsoft pragmatic.",
        }),
      ],
      10,
    );

    expect(followUps.some((query) => query.startsWith("bintangwd777 "))).toBe(true);
    expect(followUps.some((query) => query.startsWith("login "))).toBe(false);
    expect(followUps.some((query) => query.startsWith("slot "))).toBe(false);
  });
});

function result(overrides: Partial<ExaSearchResult>): ExaSearchResult {
  return {
    title: "Result",
    url: "https://example.com",
    summary: "",
    highlights: [],
    text: "",
    score: 0.5,
    ...overrides,
  };
}
