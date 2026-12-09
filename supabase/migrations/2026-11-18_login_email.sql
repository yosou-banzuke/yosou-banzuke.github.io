-- ============================================================
-- 2026-11-18 名前＋パスワードでログイン（Gaku 11/18「右上にログインと新規登録」）
--
-- 仕組み：
--   記録はブラウザごとの匿名ユーザー（auth.uid）に紐づいている。別のブラウザ
--   （Xのアプリ内ブラウザ→Safari 等）から同じ人に戻れるように、自分のページで
--   パスワードを決めた人だけ、その匿名ユーザーにメールとパスワードを付けて
--   普通のユーザーに変える（uid は変わらない＝members.owner_uid もそのまま）。
--   メールは画面に出さない合成のもの（u<ランダム12字>@login.yosou-banzuke.invalid）。
--   .invalid は届かないと決まっている名前（RFC 2606）＝第三者にメールが飛ばない。
--   ログイン画面は「名前」から members.login_email を引いて signInWithPassword する。
--
-- なぜメールにランダムを混ぜるか：
--   member_id から作るメールにすると、本人がパスワードを決める前に他人が同じメールで
--   アカウントを作れてしまう（乗っ取りにはならないが、本人がパスワードを決められなくなる）。
--   ランダムにして、決めた瞬間に members に書く。
--
-- 前提（11/18 Gaku 済み）：Supabase の Auth で「Confirm email」を OFF。
-- 11/18 本番で確認：合成メールが通る・別ブラウザから同じ uid に戻る・管理者扱いにならない。
--
-- 書き込みの権限は既存の「update own member」（owner_uid = auth.uid()）のまま。新しい方針は要らない。
-- ============================================================

alter table public.members add column if not exists login_email text;

-- 同じログイン用メールを2人が持てない
create unique index if not exists members_login_email_uniq
  on public.members (login_email) where login_email is not null;

-- 確認（流したあとに実行・1行返れば成功）
-- select column_name from information_schema.columns where table_name = 'members' and column_name = 'login_email';
