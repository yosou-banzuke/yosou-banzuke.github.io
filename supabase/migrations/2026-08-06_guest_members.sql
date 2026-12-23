-- ★★★ 再実行禁止（2026-12-23）★★★
-- このファイルには「誰でも書ける」古い決まり（using true / check true）が入っている。
-- いま流すと、締めた決まり（2026-08-31_public_launch_rls.sql・2026-11-07_bishoku_link.sql・
-- 2026-12-23_close_anyone_policies.sql）を開け直し、誰でも他人の名前・予想・応援を書き換えられる状態に戻る。
-- 12/23 に実際に members と supports で戻っていたのを見つけて閉じた。履歴として残すだけ。

-- ゲスト登録：一般ユーザーが名前だけで自分のメンバーを作れるようにする。
-- 予想テーブルと同じ「匿名でも投稿可」の方針（仲間内・noindex前提）。Supabase SQL Editor で1回実行。
alter table members enable row level security;
drop policy if exists "public read members"    on members;
drop policy if exists "anyone create members"  on members;
drop policy if exists "anyone update members"  on members;
create policy "public read members"   on members for select using (true);
create policy "anyone create members" on members for insert with check (true);
create policy "anyone update members" on members for update using (true);
-- ※現状「誰でも作成/改名できる」ゆるい設定。将来アカウント連携時に
--   「自分のゲストメンバーだけ改名/削除できる」へ締める（auth.uid()紐付け）。
