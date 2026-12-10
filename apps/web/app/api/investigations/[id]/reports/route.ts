import { authedBackendFetch, toProxyResponse } from "../../../_lib/backend";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const body = await request.text();
  const response = await authedBackendFetch(`/api/investigations/${encodeURIComponent(id)}/reports`, {
    method: "POST",
    headers: { "Content-Type": request.headers.get("content-type") || "application/json" },
    body,
  });
  return toProxyResponse(response);
}
