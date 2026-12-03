/* ============================================================
   MaktabaPlay — Admin styles (هوية المنصة نفسها)
   ============================================================ */

export const ADMIN_CSS = `:root{
  --bg:#070c15; --panel:#0b1220; --panel-2:#0f1a2f; --line:#1e293b;
  --text:#e2e8f0; --muted:#94a3b8; --brand:#22c55e; --brand-2:#06b6d4;
  --warn:#fbbf24; --danger:#f87171; --ok:#86efac;
  --grad:linear-gradient(135deg,#22c55e,#06b6d4);
  --radius:16px;
}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{
  background:radial-gradient(1200px 600px at 80% -10%, rgba(6,182,212,.12), transparent 60%), var(--bg);
  color:var(--text); font-family:'Tajawal', system-ui, -apple-system, 'Segoe UI', sans-serif;
  min-height:100vh; line-height:1.7;
}
a{color:#67e8f9}
.skip{position:absolute;inset-inline-start:-9999px}
.skip:focus{inset-inline-start:12px;top:12px;background:#0b1220;padding:8px 14px;border-radius:10px;z-index:99}
[hidden]{display:none !important}
code{background:rgba(148,163,184,.15);padding:2px 6px;border-radius:6px;font-size:13px}
.muted{color:var(--muted)}
.error{color:#fca5a5;font-size:13px}

/* ── login / setup ── */
.login-wrap{min-height:100vh;display:grid;place-items:center;padding:24px}
.login-card{
  width:100%;max-width:430px;background:var(--panel);border:1px solid var(--line);
  border-radius:22px;padding:30px;box-shadow:0 24px 60px rgba(0,0,0,.45);
}
.login-brand{display:flex;align-items:center;gap:12px;margin-bottom:18px}
.login-brand small{display:block;color:var(--muted);font-size:12px}
.mark{
  width:44px;height:44px;border-radius:14px;display:grid;place-items:center;
  background:var(--grad);color:#041014;font-weight:800;font-size:20px;flex:0 0 auto;
}
.login-card h1{font-size:22px;margin:0 0 6px}
.login-card label{display:block;margin:14px 0;font-size:14px;color:#cbd5e1}
input,select,textarea{
  width:100%;margin-top:6px;background:#070f1b;border:1px solid var(--line);
  color:var(--text);border-radius:12px;padding:11px 13px;font-family:inherit;font-size:14px;
}
input:focus,select:focus,textarea:focus,button:focus-visible,a:focus-visible{
  outline:2px solid #67e8f9;outline-offset:2px;
}
textarea{min-height:110px;resize:vertical}

/* ── app shell ── */
.app{display:grid;grid-template-columns:260px minmax(0,1fr);min-height:100vh}
.app>*{min-width:0}
.sidebar{
  background:linear-gradient(180deg,#0b1220,#070f1b);border-inline-end:1px solid var(--line);
  padding:22px 16px;display:flex;flex-direction:column;gap:18px;position:sticky;top:0;height:100vh;
}
.brand{display:flex;gap:10px;align-items:center}
.brand b{display:block;font-size:15px}
.brand small{color:var(--muted);font-size:11.5px}
#nav{display:flex;flex-direction:column;gap:4px}
.nav-btn{
  text-align:start;background:transparent;border:1px solid transparent;color:#cbd5e1;
  padding:10px 12px;border-radius:11px;font-family:inherit;font-size:14px;cursor:pointer;
}
.nav-btn:hover{background:rgba(148,163,184,.09)}
.nav-btn.is-active{background:rgba(6,182,212,.12);border-color:rgba(6,182,212,.35);color:#a5f3fc;font-weight:700}
.sidebar-foot{margin-top:auto;display:flex;flex-direction:column;gap:8px;font-size:12.5px}
main{padding:26px 30px 60px;max-width:1200px;width:100%;min-width:0}
h1.page-title{font-size:24px;margin:0 0 4px}
.page-sub{color:var(--muted);font-size:13.5px;margin:0 0 22px}

/* ── cards & grid ── */
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:14px;margin-bottom:22px}
.kpi{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:16px}
.kpi b{display:block;font-size:26px;line-height:1.3}
.kpi span{color:var(--muted);font-size:12.5px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:18px;margin-bottom:18px;min-width:0}
.card h2{font-size:16px;margin:0 0 12px}
.grid-2{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.spacer{flex:1}

/* ── tables ── */
.table-wrap{overflow-x:auto;max-width:100%;border:1px solid var(--line);border-radius:14px}
table{width:100%;border-collapse:collapse;font-size:13.5px;min-width:560px}
th,td{padding:10px 12px;text-align:start;border-bottom:1px solid rgba(148,163,184,.14);vertical-align:top}
th{color:var(--muted);font-weight:600;font-size:12px;background:rgba(148,163,184,.05)}
tr:last-child td{border-bottom:0}
.pill{display:inline-block;padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:700;border:1px solid transparent}
.pill.ok{background:rgba(34,197,94,.12);color:#86efac;border-color:rgba(34,197,94,.35)}
.pill.warn{background:rgba(251,191,36,.12);color:#fcd34d;border-color:rgba(251,191,36,.35)}
.pill.muted{background:rgba(148,163,184,.12);color:#cbd5e1;border-color:rgba(148,163,184,.3)}
.pill.bad{background:rgba(248,113,113,.12);color:#fca5a5;border-color:rgba(248,113,113,.35)}

/* ── buttons ── */
.btn{
  font-family:inherit;font-size:13.5px;font-weight:700;border-radius:11px;padding:9px 16px;
  border:1px solid transparent;cursor:pointer;background:rgba(148,163,184,.12);color:#e2e8f0;
}
.btn:hover{filter:brightness(1.08)}
.btn-primary{background:var(--grad);color:#041014;width:100%;margin-top:8px}
.btn-sm{padding:5px 11px;font-size:12.5px;border-radius:9px}
.btn-ghost{background:transparent;border-color:var(--line);color:#cbd5e1}
.btn-danger{background:rgba(248,113,113,.15);color:#fca5a5;border-color:rgba(248,113,113,.35)}
.btn:disabled{opacity:.5;cursor:not-allowed}

/* ── forms ── */
.filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}
.filters label{font-size:12px;color:var(--muted)}
.field{margin-bottom:12px}
.field label{display:block;font-size:12.5px;color:#cbd5e1;margin-bottom:4px}

/* ── modal ── */
.modal-backdrop{
  position:fixed;inset:0;background:rgba(3,7,14,.72);display:grid;place-items:center;padding:20px;z-index:60;
}
.modal{
  width:100%;max-width:680px;max-height:88vh;overflow:auto;background:var(--panel);
  border:1px solid var(--line);border-radius:20px;padding:22px;
}
.modal h2{font-size:17px;margin:0 0 14px}

.toast{
  position:fixed;inset-inline-start:50%;transform:translateX(50%);bottom:22px;z-index:80;
  background:#0f1a2f;border:1px solid rgba(6,182,212,.4);padding:10px 18px;border-radius:999px;
  font-size:13.5px;box-shadow:0 12px 30px rgba(0,0,0,.45);
}
.empty{color:var(--muted);text-align:center;padding:26px;font-size:13.5px}
.note{margin:0 0 16px;font-size:12.5px;color:var(--muted);line-height:1.9;
  background:rgba(6,182,212,.06);border:1px solid rgba(6,182,212,.22);border-radius:12px;padding:10px 14px}
.table-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
.table-wrap table{width:100%;border-collapse:collapse}
.pager{display:flex;gap:8px;justify-content:center;margin-top:14px}

@media (max-width:900px){
  .app{grid-template-columns:minmax(0,1fr)}
  .sidebar{position:static;height:auto;flex-direction:column}
  .kpis{grid-template-columns:repeat(auto-fit,minmax(135px,1fr))}
  table{min-width:520px}
  #nav{flex-direction:row;flex-wrap:wrap}
  main{padding:18px 16px 48px}
  .grid-2{grid-template-columns:1fr}
}
@media (max-width:430px){
  .kpis{grid-template-columns:1fr}
  .kpi b{font-size:22px}
  table{min-width:440px}
  .page-title{font-size:20px}
  .modal{padding:16px;max-height:92vh}
  .login-card{padding:20px}
  main{padding:14px 12px 40px}
  .toast{max-width:calc(100vw - 24px);text-align:center}
}
@media (min-width:1440px){
  main{padding:32px 40px 64px}
  .kpis{grid-template-columns:repeat(5,minmax(0,1fr))}
}
@media (prefers-reduced-motion:reduce){*{transition:none !important;animation:none !important}}
`;
