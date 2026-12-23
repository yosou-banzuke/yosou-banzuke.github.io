-- ============================================================
-- 2026-12-23 一般の人が自分のアイコン画像を上げられるようにする
-- （Gaku 12/23「アイコンは別に登録なしでも自由だけど登録はできるようにしたい」）
--
-- 仕組み：
--   画像は Supabase Storage の avatars（公開の入れ物）に、<匿名のuid>/<時刻>.webp で置く。
--   members.avatar_url にその公開URLを書く。上げなければ今までどおり頭文字の丸。
--   画像はブラウザで正方形256pxに切り出して縮めてから送る（元の写真は送らない）。
--
-- 守り（椿）：
--   ・置けるのは自分のuidのフォルダだけ。1人3ファイルまで（古いのは画面側で消す）。1枚200KBまで・webp/jpeg/png だけ（SVGは不可）
--   ・avatar_url は「自分のフォルダの公開URL」以外を入れられない（外のURL＝追跡画像や他人の画像を指させない）
--   ・書き換えは既存の「update own member」（owner_uid = auth.uid()・運営枠は不可）のまま
--   ・不適切な画像は運営が外す：avatar_url を null にして、Storage の画像を消す（service_role・自宅から）
--
-- 流すのは Gaku（SQL Editor）。何度流しても同じ結果になる。
-- ============================================================

-- 1) 列
alter table public.members add column if not exists avatar_url text;

alter table public.members drop constraint if exists members_avatar_url_ours;
alter table public.members add constraint members_avatar_url_ours check (
  avatar_url is null or (
    owner_uid is not null and
    avatar_url like ('https://rdlhhnbwjomlejszmkbv.supabase.co/storage/v1/object/public/avatars/' || owner_uid::text || '/%')
  )
);

-- 2) 入れ物（公開・200KBまで・画像3種だけ）
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 204800, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 3) 自分のフォルダだけ（見る＝一覧・消す・置く）。公開URLで見るのは誰でも（入れ物が公開）
drop policy if exists "avatars select own" on storage.objects;
create policy "avatars select own" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars delete own" on storage.objects;
create policy "avatars delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars insert own" on storage.objects;
create policy "avatars insert own" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (select count(*) from storage.objects o
         where o.bucket_id = 'avatars' and (storage.foldername(o.name))[1] = auth.uid()::text) < 3
  );

-- 確認（流したあとに実行）
-- select column_name from information_schema.columns where table_name = 'members' and column_name = 'avatar_url';   -- 1行
-- select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars';                  -- 1行
-- select policyname from pg_policies where tablename = 'objects' and policyname like 'avatars %';                    -- 3行
