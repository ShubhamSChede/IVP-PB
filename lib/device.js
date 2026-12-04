import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";

// One random httpOnly cookie per device ("pb_cid"); routes only ever see a hash
// of it. Used for reactions, viewer counting and per-device rate limits — at
// the venue many phones share ONE public IP, so per-IP limits alone would
// throttle the whole crowd as if it were one person.

const COOKIE = "pb_cid";

export async function deviceId() {
  const jar = await cookies();
  let cid = jar.get(COOKIE)?.value;
  if (!cid || !/^[a-f0-9]{32}$/.test(cid)) {
    cid = randomBytes(16).toString("hex");
    jar.set(COOKIE, cid, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  }
  return createHash("sha256").update(cid).digest("hex").slice(0, 24);
}

export const clientIp = (request) => request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

/**
 * Sliding-window limiter (per server instance). `hit(key)` records an event and
 * returns true when the key is over `max` events in `windowMs`.
 */
export function limiter(max, windowMs) {
  const seen = new Map();
  return {
    count(key) {
      const now = Date.now();
      const list = (seen.get(key) ?? []).filter((t) => now - t < windowMs);
      seen.set(key, list);
      if (seen.size > 20000) seen.clear(); // keep memory bounded
      return list;
    },
    over(key) {
      return this.count(key).length >= max;
    },
    hit(key) {
      this.count(key).push(Date.now());
    },
  };
}
