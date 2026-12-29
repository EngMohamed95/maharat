import { ExecutionContext, Injectable } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";
import { createHash } from "node:crypto";
import { PUBLIC_ROUTE, SESSION_COOKIE } from "../auth/auth.constants";

const PRIVATE = /^(?:::ffff:)?(?:127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)|^::1$|^f[cd][0-9a-f]{2}:|^fe[89ab][0-9a-f]:/i;

/**
 * Express "trust proxy" value. By default only local hops are trusted: a private address, or no address at all
 * (the hosting server connecting over a socket). TRUST_PROXY_HOPS sets an exact hop count when a CDN sits in front.
 */
export function trustedProxies(hops = process.env.TRUST_PROXY_HOPS): number | ((address?: string) => boolean) {
  if (hops && /^[1-9]$/.test(hops)) return Number(hops);
  return (address) => !address || PRIVATE.test(address);
}

/**
 * Behind the CDN many visitors share one address, so signed-in routes are limited per session.
 * Public routes (sign-in, registration) stay limited per address: a made-up cookie must not reset their limit.
 */
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>, context?: ExecutionContext): Promise<string> {
    const session: unknown = req.cookies?.[SESSION_COOKIE];
    const isPublic = !context || this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, [context.getHandler(), context.getClass()]);
    if (!isPublic && typeof session === "string" && session) {
      return "session:" + createHash("sha256").update(session).digest("hex");
    }
    return super.getTracker(req);
  }
}
