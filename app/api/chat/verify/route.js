import { getAdminSupabase } from "@/lib/supabase/admin";
import { resolveChatName } from "@/lib/verified";
import { clientIp, deviceId } from "@/lib/device";

// POST /api/chat/verify { name } — run when someone joins the chat.
// "Nathan#4821" → checks the code, remembers this device, returns { name: "Nathan", verified: true }.
// A plain name that belongs to a verified member is refused (needsCode).
export async function POST(request) {
  const ip = clientIp(request);
  const device = await deviceId();
  const { name } = await request.json().catch(() => ({}));
  const raw = String(name ?? "").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 48);
  const who = await resolveChatName(getAdminSupabase(), raw, ip, device);
  if (who.error) return Response.json({ error: who.error, needsCode: who.needsCode ?? false }, { status: who.status });
  return Response.json({ name: who.name.slice(0, 40), verified: who.verified });
}
