import { authedBackendFetch, toProxyResponse } from "../../../_lib/backend";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const response = await authedBackendFetch(`/api/investigations/${encodeURIComponent(id)}/retry`, {
    method: "POST",
  });
  return toProxyResponse(response);
}
