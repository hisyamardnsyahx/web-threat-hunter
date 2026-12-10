import { authedBackendFetch, toProxyResponse } from "../../_lib/backend";

export async function POST() {
  const response = await authedBackendFetch("/api/autonomous/run-once", { method: "POST" });
  return toProxyResponse(response);
}
