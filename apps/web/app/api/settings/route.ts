import { authedBackendFetch, toProxyResponse } from "../_lib/backend";

export const runtime = "nodejs";

export async function GET() {
  const response = await authedBackendFetch("/api/settings", {
    method: "GET",
  });
  return toProxyResponse(response);
}

export async function PATCH(request: Request) {
  const body = await request.text();
  const response = await authedBackendFetch("/api/settings", {
    method: "PATCH",
    headers: { "Content-Type": request.headers.get("content-type") || "application/json" },
    body,
  });
  return toProxyResponse(response);
}
