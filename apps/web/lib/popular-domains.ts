const popularDomains = new Set([
  "google.com",
  "youtube.com",
  "facebook.com",
  "instagram.com",
  "x.com",
  "twitter.com",
  "tiktok.com",
  "linkedin.com",
  "whatsapp.com",
  "wa.me",
  "telegram.org",
  "wikipedia.org",
  "reddit.com",
  "github.com",
  "gitlab.com",
  "stackoverflow.com",
  "microsoft.com",
  "apple.com",
  "amazon.com",
  "cloudflare.com",
  "netflix.com",
  "openai.com",
  "go.id",
  "komdigi.go.id",
  "polri.go.id",
  "bca.co.id",
  "bri.co.id",
  "bankmandiri.co.id",
  "bni.co.id",
  "cimbniaga.co.id",
  "tokopedia.com",
  "shopee.co.id",
  "bukalapak.com",
  "lazada.co.id",
  "blibli.com",
  "detik.com",
  "kompas.com",
  "cnnindonesia.com",
  "tempo.co",
  "tribunnews.com",
  "kumparan.com",
  "liputan6.com",
  "antara.id",
]);

export function normalizeDomainForLookup(value: string): string {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) {
    return "";
  }

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    return new URL(withProtocol).hostname.replace(/^www\./, "");
  } catch {
    return trimmed.replace(/^www\./, "").split("/")[0];
  }
}

export function isPopularDomain(value: string): boolean {
  const domain = normalizeDomainForLookup(value);
  if (!domain) {
    return false;
  }

  return [...popularDomains].some((popularDomain) => domain === popularDomain || domain.endsWith(`.${popularDomain}`));
}
