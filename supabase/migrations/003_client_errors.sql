-- Client errors reported by /api/log, shown in the admin panel.
-- Run this once in the Supabase SQL editor; it is idempotent.

create table if not exists public.client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text,
  message text,
  route text,
  detail text
);

-- No policies on purpose: browsers cannot read or write this table directly.
-- The server writes with the service key and admins read through /api/errors.
alter table public.client_errors enable row level security;

create index if not exists client_errors_created_at_idx on public.client_errors (created_at desc);
