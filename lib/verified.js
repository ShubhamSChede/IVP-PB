import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// Verified chat members. A member joins as "Nathan#4821"; the code is checked
// against verified_members.code_hash, then this device gets a signed httpOnly
// cookie so later messages are verified without the code.

export const VERIFIED_COOKIE = "pb_vf";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

const hmac = (s) => createHmac("sha256", process.env.SESSION_SECRET).update(s).digest("base64url");
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

export const nameKey = (name) => String(name ?? "").trim().toLowerCase();
export const hashCode = (name, code) => hmac(`verified:${nameKey(name)}:${code}`);
export const codeMatches = (member, code) => safeEqual(member.code_hash, hashCode(member.name, code));

/** "Nathan#4821" → { name: "Nathan", code: "4821" }; plain names → { name, code: null }. */
export function parseChatName(raw) {
  const s = String(raw ?? "").trim();
  const m = s.match(/^(.*\S)\s*#\s*(\d{4})$/);
  return m ? { name: m[1].trim(), code: m[2] } : { name: s, code: null };
}

export async function findMember(db, name) {
  const { data } = await db.from("verified_members").select("name_key, name, code_hash").eq("name_key", nameKey(name)).maybeSingle();
  return data ?? null;
}

/** Name key this device is verified as (from the cookie), or null. */
export async function verifiedKeyFromCookie() {
  const token = (await cookies()).get(VERIFIED_COOKIE)?.value;
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig || !safeEqual(sig, hmac(payload))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    return data.exp > Date.now() ? data.key : null;
  } catch {
    return null;
  }
}

export async function setVerifiedCookie(name) {
  const payload = Buffer.from(JSON.stringify({ key: nameKey(name), exp: Date.now() + MAX_AGE_SECONDS * 1000 })).toString("base64url");
  (await cookies()).set(VERIFIED_COOKIE, `${payload}.${hmac(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

// Wrong-code guard: 5 misses per IP per 15 minutes (per server instance).
const misses = new Map();
export function tooManyMisses(ip) {
  const now = Date.now();
  const list = (misses.get(ip) ?? []).filter((t) => now - t < 15 * 60_000);
  misses.set(ip, list);
  return list.length >= 5;
}
export function recordMiss(ip) {
  misses.set(ip, [...(misses.get(ip) ?? []), Date.now()]);
  if (misses.size > 5000) misses.clear();
}

/**
 * Resolve the name a chat user typed. Returns
 *   { name, verified }                         ok
 *   { error, status, needsCode? }              refuse
 * Sets the device cookie when a correct code is given.
 */
export async function resolveChatName(db, raw, ip) {
  const { name, code } = parseChatName(raw);
  if (!name) return { error: "Pick a name first", status: 400 };
  const member = await findMember(db, name);

  if (code) {
    if (!member) return { error: `There's no verified member called “${name}”. Remove the #code to join normally.`, status: 400 };
    if (tooManyMisses(ip)) return { error: "Too many wrong codes. Try again in 15 minutes.", status: 429 };
    if (!codeMatches(member, code)) {
      recordMiss(ip);
      return { error: `Wrong code for ${member.name}.`, status: 403 };
    }
    await setVerifiedCookie(member.name);
    return { name: member.name, verified: true };
  }

  if (member) {
    if ((await verifiedKeyFromCookie()) === member.name_key) return { name: member.name, verified: true };
    return { error: `“${member.name}” is a verified name. Join as ${member.name}#<code>, or pick another name.`, status: 403, needsCode: true };
  }
  return { name: name.slice(0, 40), verified: false };
}
