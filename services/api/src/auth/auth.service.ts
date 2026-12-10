import { Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHmac, timingSafeEqual } from "node:crypto";
import { AuthRole, AuthUser, authRoles } from "./auth.types";

type ConfiguredUser = AuthUser & {
  password: string;
};

type TokenPayload = {
  sub: string;
  email: string;
  name: string;
  role: AuthRole;
  iat: number;
  exp: number;
};

@Injectable()
export class AuthService {
  constructor(private readonly config: ConfigService) {}

  login(email: string, password: string) {
    const user = this.getConfiguredUsers().find((item) => item.email.toLowerCase() === email.toLowerCase());
    if (!user || !this.safeEqual(password, user.password)) {
      throw new UnauthorizedException("Invalid email or password");
    }

    const { password: _password, ...safeUser } = user;
    const expiresIn = this.getTokenTtlSeconds();
    return {
      accessToken: this.signToken(safeUser, expiresIn),
      tokenType: "Bearer",
      expiresIn,
      user: safeUser,
    };
  }

  verifyToken(token: string): AuthUser {
    const [headerPart, payloadPart, signaturePart] = token.split(".");
    if (!headerPart || !payloadPart || !signaturePart) {
      throw new UnauthorizedException("Malformed bearer token");
    }

    const expectedSignature = this.sign(`${headerPart}.${payloadPart}`);
    if (!this.safeEqual(signaturePart, expectedSignature)) {
      throw new UnauthorizedException("Invalid bearer token");
    }

    let payload: TokenPayload;
    try {
      const decoded = Buffer.from(payloadPart, "base64url").toString("utf8");
      payload = JSON.parse(decoded) as TokenPayload;
    } catch {
      throw new UnauthorizedException("Invalid bearer token payload");
    }

    if (payload.exp <= Math.floor(Date.now() / 1000)) {
      throw new UnauthorizedException("Bearer token expired");
    }
    if (!authRoles.includes(payload.role)) {
      throw new UnauthorizedException("Bearer token role is not supported");
    }

    return {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role,
    };
  }

  private signToken(user: AuthUser, expiresInSeconds: number): string {
    const issuedAt = Math.floor(Date.now() / 1000);
    const header = this.encode({ alg: "HS256", typ: "JWT" });
    const payload = this.encode({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      iat: issuedAt,
      exp: issuedAt + expiresInSeconds,
    } satisfies TokenPayload);
    return `${header}.${payload}.${this.sign(`${header}.${payload}`)}`;
  }

  private encode(value: Record<string, unknown>): string {
    return Buffer.from(JSON.stringify(value)).toString("base64url");
  }

  private sign(value: string): string {
    return createHmac("sha256", this.getSecret()).update(value).digest("base64url");
  }

  private getSecret(): string {
    return this.config.get<string>("JWT_SECRET") || "change-me-in-production";
  }

  private getTokenTtlSeconds(): number {
    const value = Number(this.config.get<string>("AUTH_TOKEN_TTL_SECONDS") || "28800");
    return Number.isFinite(value) && value > 0 ? value : 28_800;
  }

  private getConfiguredUsers(): ConfiguredUser[] {
    return [
      {
        id: "user_admin",
        email: this.config.get<string>("AUTH_ADMIN_EMAIL") || "admin@judolhunter.local",
        password: this.config.get<string>("AUTH_ADMIN_PASSWORD") || "judolhunter-admin",
        name: "GamblingSweep Admin",
        role: "admin",
      },
      {
        id: "user_supervisor",
        email: this.config.get<string>("AUTH_SUPERVISOR_EMAIL") || "supervisor@judolhunter.local",
        password: this.config.get<string>("AUTH_SUPERVISOR_PASSWORD") || "judolhunter-supervisor",
        name: "Supervisor Intel",
        role: "supervisor",
      },
      {
        id: "user_analyst",
        email: this.config.get<string>("AUTH_ANALYST_EMAIL") || "analyst@judolhunter.local",
        password: this.config.get<string>("AUTH_ANALYST_PASSWORD") || "judolhunter-analyst",
        name: "Payment Analyst",
        role: "analyst",
      },
      {
        id: "user_investigator",
        email: this.config.get<string>("AUTH_INVESTIGATOR_EMAIL") || "investigator@judolhunter.local",
        password: this.config.get<string>("AUTH_INVESTIGATOR_PASSWORD") || "judolhunter-investigator",
        name: "Investigator",
        role: "investigator",
      },
    ];
  }

  private safeEqual(left: string, right: string): boolean {
    const leftBuffer = Buffer.from(left);
    const rightBuffer = Buffer.from(right);
    if (leftBuffer.length !== rightBuffer.length) {
      return false;
    }
    return timingSafeEqual(leftBuffer, rightBuffer);
  }
}

