-- ============================================================
-- 2026-12-23 「誰でも書ける」決まりの残りを外す（椿）
--
-- 見つけた経緯：アイコンの通し確認で、匿名の仮ユーザーが運営枠（久保優太）の行に
-- 書き込もうとしたら「0行」ではなく制約違反になった＝書き換えの決まりを通っていた。
-- pg_policies を読んで確認（12/23）：
--   members  … "anyone create members"（INSERT・check true）／"anyone update members"（UPDATE・using true）
--   supports … "anyone write / update / delete supports"（全部 true）
-- 8/31 に締めたはずの members に、8/6 の「誰でも」が残っていた（いつ戻ったかは記録なし。
-- 候補＝古いSQL〔2026-08-06_guest_members.sql・_RUN_ALL_pending.sql〕の流し直し）。
-- 決まりは OR でつながるので、1つでも「誰でも」があれば持ち主の決まりは意味を失う。
--
-- 放っておくと：誰でも、他人の名前を書き換える／持ち主（owner_uid）を自分に付け替えて
-- その名前で予想を入れる／運営枠を名乗る名前を作る／他人の応援を消す、ができる。
--
-- 外したあとに残るもの：
--   members  … 作成＝自分名義だけ（create own member）／変更＝自分のものだけ（update own member）／運営（admin write）
--   supports … 書けるのは、その名前で書いてよい人だけ（owns_member＝作ったブラウザ・美食会は鍵で登録した端末）
-- 見るのは今までどおり誰でも。
--
-- 流すのは Gaku（SQL Editor）。何度流しても同じ結果になる。
-- ============================================================

drop policy if exists "anyone create members" on public.members;
drop policy if exists "anyone update members" on public.members;

drop policy if exists "anyone write supports"  on public.supports;
drop policy if exists "anyone update supports" on public.supports;
drop policy if exists "anyone delete supports" on public.supports;

drop policy if exists "own support (insert)" on public.supports;
drop policy if exists "own support (update)" on public.supports;
drop policy if exists "own support (delete)" on public.supports;
create policy "own support (insert)" on public.supports for insert
  with check (public.owns_member(member_id));
create policy "own support (update)" on public.supports for update
  using (public.owns_member(member_id)) with check (public.owns_member(member_id));
create policy "own support (delete)" on public.supports for delete
  using (public.owns_member(member_id));

-- 確認（流したあとに実行）：「anyone」で始まる書き込みの決まりが0行
-- select tablename, policyname, cmd from pg_policies
--  where schemaname = 'public' and policyname like 'anyone%';
