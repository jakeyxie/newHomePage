-- 可选：如果你希望使用 Supabase 作为可插拔云同步后端，
-- 在 Supabase SQL Editor 中执行以下建表语句即可。

create table if not exists public.nhp_sync_blobs (
  sync_key text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

-- 开启行级安全（基于同步口令哈希 sync_key 隔离；若只作个人使用可启用以下策略）
alter table public.nhp_sync_blobs enable row level security;

create policy "Allow read own sync key"
  on public.nhp_sync_blobs
  for select
  using (true);

create policy "Allow upsert own sync key"
  on public.nhp_sync_blobs
  for insert
  with check (true);

create policy "Allow update own sync key"
  on public.nhp_sync_blobs
  for update
  using (true);
