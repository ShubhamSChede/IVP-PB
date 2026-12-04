-- Verified chat members: "Nathan#4821" in the chat name → "Nathan ✓".
-- Run once in Supabase → SQL Editor. Safe to run again.

-- Messages remember whether the sender was verified when they posted.
alter table chat_messages add column if not exists is_verified boolean not null default false;

-- Who is verified. code_hash is an HMAC of the 4-digit code (keyed with the
-- server's SESSION_SECRET), never the code itself.
create table if not exists verified_members (
  name_key    text primary key,              -- lower-cased name, e.g. 'nathan'
  name        text not null check (char_length(name) between 1 and 40),
  code_hash   text not null,
  created_by  text,
  created_at  timestamptz not null default now()
);

-- RLS on with NO policies: the public (anon) key can't read or write it at
-- all. Only the server (service role) uses this table.
alter table verified_members enable row level security;
