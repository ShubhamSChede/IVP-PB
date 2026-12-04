import { getAdminSupabase } from "@/lib/supabase/admin";
import { deviceId } from "@/lib/device";

// POST /api/viewers — heartbeat from an open page; returns { count } of
// devices seen in the last WINDOW. Replaces realtime presence (see migration 004).
// Until the migration is run, returns { count: null } and the header hides it.

const WINDOW_MS = 100_000;

export async function POST() {
  const db = getAdminSupabase();
  const device = await deviceId();
  const now = Date.now();

  const { error } = await db.from("site_viewers").upsert({ device, seen_at: new Date(now).toISOString() });
  if (error) return Response.json({ count: null });

  const { count } = await db
    .from("site_viewers")
    .select("device", { count: "exact", head: true })
    .gt("seen_at", new Date(now - WINDOW_MS).toISOString());

  // Occasionally tidy up devices not seen for a day.
  if (Math.random() < 0.02) {
    await db.from("site_viewers").delete().lt("seen_at", new Date(now - 86_400_000).toISOString());
  }
  return Response.json({ count: count ?? null });
}
