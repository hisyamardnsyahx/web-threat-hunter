import { authedBackendFetch, toProxyResponse } from "../_lib/backend";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.text();
  const response = await authedBackendFetch("/api/investigations", {
    method: "POST",
    headers: { "Content-Type": request.headers.get("content-type") || "application/json" },
    body,
  });
  return toProxyResponse(response);
}

