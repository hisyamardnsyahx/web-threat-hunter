export const authRoles = ["investigator", "analyst", "supervisor", "admin"] as const;

export type AuthRole = (typeof authRoles)[number];

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: AuthRole;
};

export type AuthenticatedRequest = {
  headers: Record<string, string | string[] | undefined>;
  user?: AuthUser;
};

