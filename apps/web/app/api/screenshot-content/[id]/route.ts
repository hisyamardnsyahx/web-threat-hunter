import { authedBackendFetch } from "../../_lib/backend";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const response = await authedBackendFetch(
    `/api/screenshots/${encodeURIComponent(id)}/content`,
    { redirect: "manual" },
  );
  const location = response.headers.get("location");
  if (location && response.status >= 300 && response.status < 400) {
    return Response.redirect(location, response.status);
  }

  const headers = new Headers();
  headers.set(
    "Content-Type",
    response.headers.get("content-type") || "application/octet-stream",
  );
  const cacheControl = response.headers.get("cache-control");
  if (cacheControl) {
    headers.set("Cache-Control", cacheControl);
  }
  return new Response(response.body, {
    status: response.status,
    headers,
  });
}
