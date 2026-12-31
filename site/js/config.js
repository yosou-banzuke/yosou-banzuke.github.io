// Supabase接続設定。空のままだとデモモード（ブラウザ内保存）で動く。
// SUPABASE_ANON_KEY は publishable key（RLS前提でクライアント公開が前提の公開キー）。
// ※ secret / service_role キーは絶対にここへ書かない。
window.PORTAL_CONFIG = {
  // 匿名サインイン。**2026-09-09 有効化**（RLS強化SQLが本番に適用済みであることを確認）。
  // trueにすると全訪問者が role=authenticated になり、既存の
  // 『admin write ... to authenticated』ポリシーを通ってしまう（2026-09-02に発見）。
  ENABLE_ANON_AUTH: true,
  // Xでつなぐ（12/31 Gaku）。X側のアプリと Supabase の X プロバイダ・手動の紐付けがオンになるまで false＝ボタンを出さない
  X_LOGIN: false,
  SUPABASE_URL: "https://rdlhhnbwjomlejszmkbv.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_cvxikKeodmwyBZI9X5kLNQ_KU87pMHq",
};
// 公開前の試し：?xtest=1 で開いたブラウザにだけ「Xでつなぐ」を出す（?xtest=0 で戻す）
try {
  const t = new URLSearchParams(location.search).get("xtest");
  if (t !== null) localStorage.setItem("yb_xtest", t);
  if (localStorage.getItem("yb_xtest") === "1") window.PORTAL_CONFIG.X_LOGIN = true;
} catch (e) {}
