import { getAdminSupabase } from "@/lib/supabase/admin";
import { clientIp, deviceId, limiter } from "@/lib/device";

// Reactions. Each device gets a random httpOnly cookie; the public table only
// ever sees a hash of it ("reactor"), so nobody can react on someone's behalf.
//   GET  /api/chat/react                          → { reactor }
//   POST /api/chat/react { messageId, emoji }     → set / change reaction
//   POST /api/chat/react { messageId, emoji: null } → remove it

const EMOJIS = new Set(["like", "dislike", "heart", "laugh", "cry"]);
const perDevice = limiter(30, 60_000);
const perIp = limiter(300, 60_000); // a whole venue shares one IP

const reactorId = deviceId;

export async function GET() {
  return Response.json({ reactor: await reactorId() });
}

export async function POST(request) {
  const ip = clientIp(request);
  const me = await reactorId();
  if (perDevice.over(me) || perIp.over(ip)) return Response.json({ error: "Too many reactions — wait a minute" }, { status: 429 });
  perDevice.hit(me);
  perIp.hit(ip);

  const { messageId, emoji } = await request.json().catch(() => ({}));
  const id = Number(messageId);
  if (!Number.isSafeInteger(id) || id <= 0) return Response.json({ error: "Bad message" }, { status: 400 });
  if (emoji != null && !EMOJIS.has(emoji)) return Response.json({ error: "Bad reaction" }, { status: 400 });

  const reactor = await reactorId();
  const key = `${id}:${reactor}`;
  const db = getAdminSupabase();

  if (emoji == null) {
    const { error } = await db.from("chat_reactions").delete().eq("id", key);
    if (error) return Response.json({ error: error.message }, { status: 500 });
    return Response.json({ reactor, removed: key });
  }

  const { data, error } = await db
    .from("chat_reactions")
    .upsert({ id: key, message_id: id, reactor, emoji, created_at: new Date().toISOString() })
    .select()
    .single();
  if (error) {
    const gone = error.code === "23503"; // message deleted meanwhile
    return Response.json({ error: gone ? "That message was deleted" : error.message }, { status: gone ? 404 : 500 });
  }
  return Response.json({ reactor, row: data });
}
