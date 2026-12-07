-- YouTube account link (OAuth, server-managed).
--
-- Only the refresh token lives here: one small row per user (~1 KB). The
-- library itself is never cached in Postgres — it is pulled on demand from the
-- YouTube Data API so the database stays small.
--
-- RLS is enabled with no policies on purpose: the browser can never read the
-- token. The API routes use the service role key and return only safe status
-- fields through /api/yt-status.

create table if not exists public.youtube_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  refresh_token text not null,
  channel_title text,
  channel_id text,
  scope text,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.youtube_accounts enable row level security;

comment on table public.youtube_accounts is 'YouTube OAuth refresh tokens; accessed only by serverless API routes using the service role key.';
