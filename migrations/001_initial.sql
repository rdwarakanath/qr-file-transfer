-- LetsTransfer v2 — Initial Schema Migration
-- Run this in the Supabase SQL Editor before deploying.

-- ─────────────────────────────────────────────────────────────────────────────
-- transfers: one row per active transfer
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists transfers (
  id              text primary key,               -- 6-char Transfer Code, e.g. "AB4KD9"
  storage_path    text not null,                  -- internal Supabase Storage path, NEVER sent to client
  original_name   text not null,                  -- sanitized original filename
  mime_type       text not null,
  file_size       bigint not null,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null,           -- created_at + 10 minutes
  download_count  int not null default 0
);

create index if not exists transfers_expires_at_idx on transfers (expires_at);

-- ─────────────────────────────────────────────────────────────────────────────
-- rate_limits: sliding-window upload counter per client key
-- client_key = SHA-256 of IP address (+ optional User-Agent)
-- Policy: max 10 uploads per 10-minute window
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists rate_limits (
  client_key      text primary key,               -- hashed IP (+ UA)
  window_start    timestamptz not null,
  request_count   int not null default 1
);

-- ─────────────────────────────────────────────────────────────────────────────
-- upsert_rate_limit: atomic sliding-window counter update
-- Called by api/_lib/rateLimit.js via supabase.rpc()
-- Single round-trip — safe under concurrent serverless invocations
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function upsert_rate_limit(
  p_client_key     text,
  p_window_start   timestamptz,
  p_window_seconds int,
  p_max_count      int
) returns void
language plpgsql
as $$
begin
  insert into rate_limits (client_key, window_start, request_count)
  values (p_client_key, p_window_start, 1)
  on conflict (client_key) do update
    set
      window_start  = case
                        when now() - rate_limits.window_start > (p_window_seconds || ' seconds')::interval
                        then p_window_start          -- window expired: reset
                        else rate_limits.window_start -- still in same window: keep
                      end,
      request_count = case
                        when now() - rate_limits.window_start > (p_window_seconds || ' seconds')::interval
                        then 1                        -- new window: reset count
                        else rate_limits.request_count + 1  -- same window: increment
                      end;
end;
$$;
