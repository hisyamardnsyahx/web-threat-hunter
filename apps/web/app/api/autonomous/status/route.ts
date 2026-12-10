import { authedBackendFetch, toProxyResponse } from "../../_lib/backend";

export async function GET() {
  const response = await authedBackendFetch("/api/autonomous/status");
  return toProxyResponse(response);
}
