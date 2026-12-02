/** Reports page styles (data overview, evidence list, editor, history). */
export const css = `
.pb-report-toolbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.pb-report-layout{display:grid;grid-template-columns:352px minmax(0,1fr);gap:18px;align-items:start}
.pb-report-side{display:flex;flex-direction:column;gap:16px;min-width:0}
.pb-report-main{min-width:0;display:flex;flex-direction:column;gap:12px}
.pb-report-overview{display:flex;flex-direction:column;gap:10px}
.pb-report-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.pb-report-stat{display:flex;align-items:baseline;justify-content:space-between;gap:6px;min-width:0;padding:7px 9px;border-radius:9px;background:var(--dsw-alias-bg-layer-1);border:.5px solid var(--pb-line)}
.pb-report-stat .value{font-size:16px;font-weight:640;line-height:1.2;font-variant-numeric:tabular-nums}
.pb-report-stat .label{font-size:10.5px;color:var(--pb-text3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pb-report-stat.violet .value{color:var(--pb-accent-ink)}
.pb-report-stat.mint .value{color:var(--pb-mint)}
.pb-report-stat.amber .value{color:var(--pb-amber)}
.pb-report-stat.coral .value{color:var(--pb-coral)}
.pb-report-stat.muted .value{color:var(--pb-text3)}
.pb-report-stat.neutral .value{color:var(--pb-text2)}
.pb-report-missing{display:flex;align-items:flex-start;gap:6px}

/* ------------------------------------------------------------- evidence */
.pb-evidence{display:flex;flex-direction:column;gap:10px;max-height:520px;overflow:auto}
.pb-evidence-day{display:flex;flex-direction:column;gap:5px;padding-bottom:9px;border-bottom:.5px solid var(--pb-line)}
.pb-evidence-day:last-child{padding-bottom:0;border-bottom:0}
.pb-evidence-day-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.pb-evidence-date{font-size:12px;font-weight:600;font-variant-numeric:tabular-nums;margin-right:2px}
.pb-evidence-empty{font-size:11.5px;color:var(--pb-text3);padding:2px 0}
.pb-evidence-item{padding:6px 8px;border-radius:9px;background:var(--dsw-alias-bg-layer-1)}
.pb-evidence-item-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.pb-evidence-title{flex:1;min-width:0;font-size:12px;line-height:1.5;overflow-wrap:anywhere}
.pb-evidence-item-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:2px;font-size:10.5px;color:var(--pb-text3)}
.pb-evidence-note{margin-top:4px;padding:5px 7px;border-radius:6px;background:var(--pb-card);font-size:11px;line-height:1.55;color:var(--pb-text2);white-space:pre-wrap;overflow-wrap:anywhere}

/* --------------------------------------------------------------- editor */
.pb-report-editor{display:flex;flex-direction:column;gap:8px;padding:0 16px 16px}
.pb-report-title-row{display:flex;align-items:center;gap:10px;padding:4px 0 2px}
.pb-report-title-label{font-size:12.5px;color:var(--pb-text2);white-space:nowrap}
.pb-report-title-row .pb-input{flex:1;min-width:0}
.pb-report-editor .pb-md-text{min-height:520px}
.pb-report-footer{display:flex;align-items:center;gap:12px;flex-wrap:wrap}

/* -------------------------------------------------------------- history */
.pb-history{display:flex;flex-direction:column;gap:7px;max-height:360px;overflow:auto}
.pb-history-item{display:flex;flex-direction:column;gap:4px;padding:8px 9px;border-radius:10px;border:.5px solid var(--pb-line);background:var(--dsw-alias-bg-layer-1)}
.pb-history-main{min-width:0}
.pb-history-title{font-size:12px;font-weight:560;line-height:1.5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pb-history-meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:3px;font-size:10.5px;color:var(--pb-text3)}
.pb-history-actions{display:flex;align-items:center;justify-content:flex-end;gap:5px}
.pb-history-confirm{display:flex;align-items:center;justify-content:flex-end;gap:5px;flex-wrap:wrap;padding-top:3px}
.pb-history-confirm .pb-hint{margin-top:0;flex:1;min-width:0}

@media (max-width:1360px){
  .pb-report-layout{grid-template-columns:minmax(0,1fr)}
  .pb-evidence{max-height:none}
  .pb-history{max-height:none}
}
`;