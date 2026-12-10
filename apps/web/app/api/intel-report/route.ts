import { authedBackendFetch, toProxyResponse } from "../_lib/backend";

export const runtime = "nodejs";

export async function GET() {
  const response = await authedBackendFetch("/api/intel-report", {
    method: "GET",
  });
  return toProxyResponse(response);
}
