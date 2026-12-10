import { NextResponse } from "next/server";

const API_URL = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

async function getAccessToken(): Promise<string> {
  const credentials = getWebAuthCredentials();
  const response = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(credentials),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Auth failed with status ${response.status}`);
  }

  const payload = (await response.json()) as { accessToken?: string };
  if (!payload.accessToken) {
    throw new Error("Auth response did not include an access token");
  }
  return payload.accessToken;
}

function getWebAuthCredentials(): { email: string; password: string } {
  const email = process.env.WEB_AUTH_EMAIL;
  const password = process.env.WEB_AUTH_PASSWORD;
  if (!email || !password) {
    throw new Error("WEB_AUTH_EMAIL and WEB_AUTH_PASSWORD must be configured for dashboard backend access.");
  }
  return { email, password };
}

export async function authedBackendFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });
}

export async function toProxyResponse(response: Response): Promise<NextResponse> {
  const contentType = response.headers.get("content-type") || "application/json";
  const body = await response.text();
  return new NextResponse(body, {
    status: response.status,
    headers: { "Content-Type": contentType },
  });
}
