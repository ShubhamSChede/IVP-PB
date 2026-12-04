import { getEditor } from "@/lib/auth";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { hashCode, nameKey } from "@/lib/verified";

// Organisers manage verified chat members. Codes are never returned.
//   GET                          → { members: [{ name, created_by, created_at }] }
//   POST   { name, code }        → add, or change the code of an existing member
//   DELETE { name }              → remove (their old messages keep the tick)

async function guard() {
  const editor = await getEditor();
  return editor ? { editor, db: getAdminSupabase() } : null;
}
const unauthorised = () => Response.json({ error: "Edit mode is locked" }, { status: 401 });

export async function GET() {
  const g = await guard();
  if (!g) return unauthorised();
  const { data, error } = await g.db.from("verified_members").select("name, created_by, created_at").order("name");
  if (error) return Response.json({ error: "Run supabase/migrations/003_verified_members.sql first." }, { status: 500 });
  return Response.json({ members: data });
}

export async function POST(request) {
  const g = await guard();
  if (!g) return unauthorised();
  const { name, code } = await request.json().catch(() => ({}));
  const clean = String(name ?? "").replace(/[#\u0000-\u001F\u007F]/g, "").trim().slice(0, 40);
  if (!clean) return Response.json({ error: "Enter a name" }, { status: 400 });
  if (!/^\d{4}$/.test(String(code ?? ""))) return Response.json({ error: "The code must be 4 digits" }, { status: 400 });
  const { error } = await g.db
    .from("verified_members")
    .upsert({ name_key: nameKey(clean), name: clean, code_hash: hashCode(clean, code), created_by: g.editor.name });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true, name: clean });
}

export async function DELETE(request) {
  const g = await guard();
  if (!g) return unauthorised();
  const { name } = await request.json().catch(() => ({}));
  const { error } = await g.db.from("verified_members").delete().eq("name_key", nameKey(name));
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
