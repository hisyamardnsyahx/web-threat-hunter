import { NextResponse } from "next/server";

export const runtime = "nodejs";

const TRUSTPOSITIF_URL = "https://trustpositif.komdigi.go.id/Rest_server/getrecordsname_home";
const TRUSTPOSITIF_CSRF_TOKEN = "cd026521a59e988d4d1bb0a7da683252";

type TrustPositifRecord = {
  Domain?: string;
  domain?: string;
  Status?: string;
  status?: string;
};

function normalizeDomain(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    return new URL(withProtocol).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return trimmed.replace(/^www\./, "").toLowerCase();
  }
}

function readRecords(payload: unknown): TrustPositifRecord[] {
  if (!payload || typeof payload !== "object") {
    return [];
  }

  const objectPayload = payload as Record<string, unknown>;
  const values = objectPayload.values || objectPayload.data || objectPayload.results || objectPayload.result;

  if (Array.isArray(values)) {
    return values.filter((item): item is TrustPositifRecord => Boolean(item) && typeof item === "object");
  }

  if ("Status" in objectPayload || "status" in objectPayload) {
    return [objectPayload as TrustPositifRecord];
  }

  return [];
}

function isBlockedStatus(status: string | undefined): boolean {
  return (status || "").trim().toLowerCase() === "ada";
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { url?: string; domain?: string; name?: string } | null;
  const domain = normalizeDomain(body?.name || body?.domain || body?.url || "");

  if (!domain) {
    return NextResponse.json({ error: "URL/domain wajib diisi." }, { status: 400 });
  }

  const response = await fetch(TRUSTPOSITIF_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      csrf_token: TRUSTPOSITIF_CSRF_TOKEN,
      name: domain,
    }),
    cache: "no-store",
  });

  const payload = (await response.json().catch(() => null)) as unknown;

  if (!response.ok) {
    return NextResponse.json(
      {
        error: "Pengecekan TrustPositif gagal.",
        status: response.status,
        payload,
      },
      { status: 502 },
    );
  }

  const records = readRecords(payload);
  const matchedRecord = records.find((record) => {
    const recordDomain = normalizeDomain(record.Domain || record.domain || "");
    return recordDomain === domain;
  }) || records[0];
  const status = matchedRecord?.Status || matchedRecord?.status || "";

  return NextResponse.json({
    domain,
    blocked: isBlockedStatus(status),
    status: status || "Tidak Ada",
    source: "trustpositif",
  });
}
