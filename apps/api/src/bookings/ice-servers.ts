import { createHmac } from "node:crypto";

type IceServer = { urls: string[]; username?: string; credential?: string };
const list = (value?: string) => (value ?? "").split(",").map((url) => url.trim()).filter(Boolean);

/**
 * STUN lets both sides discover their public address. TURN relays the call when a direct path is blocked
 * (many mobile and office networks). TURN_SECRET matches coturn's `static-auth-secret` and gives every
 * participant a credential that expires after the lesson. Hosted services that hand out a fixed login
 * use TURN_USERNAME and TURN_CREDENTIAL instead.
 */
export function iceServers(userId: string, endsAt: Date): IceServer[] {
  const stun = list(process.env.STUN_URLS ?? "stun:stun.cloudflare.com:3478,stun:stun.l.google.com:19302");
  const servers: IceServer[] = stun.length ? [{ urls: stun }] : [];
  const urls = list(process.env.TURN_URLS);
  const { TURN_SECRET: secret, TURN_USERNAME: login, TURN_CREDENTIAL: password } = process.env;
  if (urls.length && secret) {
    const username = Math.ceil(+endsAt / 1000) + 600 + ":" + userId;
    servers.push({ urls, username, credential: createHmac("sha1", secret).update(username).digest("base64") });
  } else if (urls.length && login && password) {
    servers.push({ urls, username: login, credential: password });
  }
  return servers;
}
