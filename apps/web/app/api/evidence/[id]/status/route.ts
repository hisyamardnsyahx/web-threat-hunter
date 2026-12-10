import { authedBackendFetch, toProxyResponse } from "../../../_lib/backend";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const body = await request.text();
  const response = await authedBackendFetch(`/api/evidence/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body,
  });
  return toProxyResponse(response);
}
