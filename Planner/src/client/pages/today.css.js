/** Today-page styles. */
export const css = `
.pb-greeting-name{color:var(--pb-text3);font-weight:500}
.pb-sub-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.pb-sub-dot{opacity:.45}
.pb-day-nav{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.pb-day-nav .pb-date-input{width:150px;height:32px}
.pb-stack{display:flex;flex-direction:column;gap:16px;min-width:0}
.pb-tasklist{display:flex;flex-direction:column;gap:1px}
.pb-taskgroup{display:flex;flex-direction:column}
.pb-quickadd{display:flex;gap:6px;margin-bottom:10px}
.pb-quickadd .pb-input{flex:1;min-width:0}
.pb-overdue-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:6px;border-top:.5px solid var(--pb-line)}
.pb-overdue-row:first-child{border-top:0}
.pb-move-today{border:.5px solid var(--pb-line-strong);background:var(--pb-card);border-radius:8px;font-size:11px;color:var(--pb-accent-ink);padding:4px 8px;cursor:pointer;white-space:nowrap;margin-right:6px}
.pb-move-today:hover{background:var(--pb-accent-soft)}
.pb-focus-cards{display:flex;flex-direction:column;gap:8px}
.pb-focus-card{text-align:left;border:.5px solid var(--pb-line);background:var(--dsw-alias-bg-layer-1);border-radius:12px;padding:10px 12px;cursor:pointer;display:flex;flex-direction:column;gap:6px;color:var(--pb-text)}
.pb-focus-card:hover{background:var(--pb-hover)}
.pb-focus-card-head{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:560}
.pb-focus-card-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pb-focus-card-meta{font-size:11px;color:var(--pb-text3)}
.pb-focus-card-foot{display:flex;align-items:center;gap:4px;font-size:11px;color:var(--pb-accent-ink)}
.pb-daily-mini{display:flex;flex-direction:column;gap:8px}
.pb-daily-mini-head{display:flex;align-items:center;gap:7px;font-size:11.5px;color:var(--pb-text3)}
.pb-daily-mini-text{margin:0;font-size:12px;line-height:1.65;color:var(--pb-text2);white-space:pre-wrap;max-height:96px;overflow:hidden}
.pb-daily-empty{display:flex;flex-direction:column;gap:10px;align-items:flex-start}
.pb-week-brief{display:flex;flex-direction:column;gap:9px}
.pb-week-figures{display:flex;gap:22px}
.pb-week-figures div{display:flex;flex-direction:column;font-size:11px;color:var(--pb-text3)}
.pb-week-figures b{font-size:20px;color:var(--pb-text);font-weight:650;line-height:1.3}
.pb-link-btn{display:inline-flex;align-items:center;gap:4px;border:0;background:none;padding:0;color:var(--pb-accent-ink);font-size:11.5px;cursor:pointer}
.pb-link-btn:hover{text-decoration:underline}
.pb-card .pb-card-actions .pb-progress{width:86px}
.pb-today-tasks .pb-card-head{align-items:center}
`;