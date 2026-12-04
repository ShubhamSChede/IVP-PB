-- "Devices watching" counter without realtime presence (presence fans out to
-- every viewer and can push a crowd past Supabase's realtime limits, which
-- disconnects live scores). Each open device pings /api/viewers every 45s;
-- the count is devices seen in the last 100s.
-- Run once in Supabase → SQL Editor. Safe to run again.

create table if not exists site_viewers (
  device   text primary key,                  -- hash of the device cookie
  seen_at  timestamptz not null default now()
);
create index if not exists site_viewers_seen_idx on site_viewers(seen_at);

-- RLS on with NO policies: only the server (service role) touches this table.
alter table site_viewers enable row level security;
