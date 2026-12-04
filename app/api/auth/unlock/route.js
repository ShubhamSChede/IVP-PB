import { cookies } from "next/headers";
import { EDIT_COOKIE, createEditToken, editCookieOptions, isValidEditCode } from "@/lib/auth";
import { clientIp, deviceId, limiter } from "@/lib/device";

// Brute-force guard (per server instance): 8 wrong codes per device and 40 per
// IP per 10 minutes. Per device first, so spectators guessing on the venue
// Wi-Fi (one shared IP) can't lock the organisers out.
const missByDevice = limiter(8, 10 * 60 * 1000);
const missByIp = limiter(40, 10 * 60 * 1000);

export async function POST(request) {
  const ip = clientIp(request);
  const device = await deviceId();
  if (missByDevice.over(device) || missByIp.over(ip)) {
    return Response.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  }

  const { code, name } = await request.json().catch(() => ({}));
  const displayName = String(name ?? "").trim().slice(0, 40) || "Organiser";

  if (!isValidEditCode(String(code ?? "").trim())) {
    missByDevice.hit(device);
    missByIp.hit(ip);
    return Response.json({ error: "Wrong code" }, { status: 401 });
  }

  (await cookies()).set(EDIT_COOKIE, createEditToken(displayName), editCookieOptions);
  return Response.json({ editor: { name: displayName } });
}
