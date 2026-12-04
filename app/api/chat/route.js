import { getEditor } from "@/lib/auth";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { resolveChatName } from "@/lib/verified";

// POST /api/chat { author, body, reply_to? } — anyone can post; editors are tagged.
// Verified members post as "Nathan#4821" once (or with their device cookie)
// and get is_verified; anyone else using a verified name is refused.
// Per-IP limits (per server instance): 1 message / 1.5s, 12 / minute.

const recent = new Map(); // ip -> timestamps
const clean = (s, max) =>
  String(s ?? "")
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F​-‏‪-‮]/g, "") // control & bidi chars
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);

export async function POST(request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const times = (recent.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (times.length && now - times.at(-1) < 1500) return Response.json({ error: "Slow down a little" }, { status: 429 });
  if (times.length >= 12) return Response.json({ error: "Too many messages — wait a minute" }, { status: 429 });

  const payload = await request.json().catch(() => ({}));
  const editor = await getEditor();
  const body = clean(payload.body, 500);
  if (!body) return Response.json({ error: "Message is empty" }, { status: 400 });

  const db = getAdminSupabase();
  let author = editor?.name;
  let verified = false;
  if (!author) {
    const who = await resolveChatName(db, clean(payload.author, 48), ip);
    if (who.error) return Response.json({ error: who.error, needsCode: who.needsCode ?? false }, { status: who.status });
    ({ name: author, verified } = who);
  }

  // Reply: keep a short snapshot of the original for the quote.
  const row = { author, body, is_editor: Boolean(editor), ...(verified ? { is_verified: true } : {}) };
  const replyTo = Number(payload.reply_to);
  if (Number.isSafeInteger(replyTo) && replyTo > 0) {
    const { data: orig } = await db.from("chat_messages").select("id, author, body").eq("id", replyTo).maybeSingle();
    if (orig) Object.assign(row, { reply_to: orig.id, reply_author: orig.author, reply_body: orig.body.slice(0, 140) });
  }

  times.push(now);
  recent.set(ip, times);
  if (recent.size > 5000) recent.clear(); // keep memory bounded

  const { data, error } = await db
    .from("chat_messages")
    .insert(row)
    .select()
    .single();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ message: data });
}
