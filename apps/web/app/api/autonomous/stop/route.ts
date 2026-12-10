import { authedBackendFetch, toProxyResponse } from "../../_lib/backend";

export async function POST() {
  const response = await authedBackendFetch("/api/autonomous/stop", { method: "POST" });
  return toProxyResponse(response);
}
