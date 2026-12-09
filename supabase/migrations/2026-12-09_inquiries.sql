-- 2026-12-09 お問い合わせの受け口（Gaku 12/9「規約はもう適当に書いといて」→ 窓口＝サイト内のフォーム）
-- 誰でも書ける・誰も読めない（読むのは運営＝Supabase のダッシュボード Table Editor の inquiries）。
-- 何度流してもOK。

create table if not exists public.inquiries (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  kind text check (kind is null or char_length(kind) <= 40),
  body text not null check (char_length(body) between 1 and 2000),
  reply_to text check (reply_to is null or char_length(reply_to) <= 200),
  page text check (page is null or char_length(page) <= 300),
  uid uuid default auth.uid()
);

alter table public.inquiries enable row level security;

drop policy if exists "anyone can send inquiry" on public.inquiries;
create policy "anyone can send inquiry" on public.inquiries
  for insert to anon, authenticated with check (true);
-- select / update / delete の方針は作らない＝公開キーでは読めない・消せない

grant insert on table public.inquiries to anon, authenticated;
grant usage on sequence public.inquiries_id_seq to anon, authenticated;

-- 確認（流したあとに実行・1行返れば成功）
-- select tablename from pg_tables where tablename = 'inquiries';
