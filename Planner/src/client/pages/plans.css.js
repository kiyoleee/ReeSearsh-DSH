/** Period-plan page styles. */
export const css = `
.pb-objective-list{display:flex;flex-direction:column;gap:6px;margin-bottom:10px}
.pb-objective{display:grid;grid-template-columns:20px minmax(0,1fr) 28px;gap:8px;align-items:center;padding:4px 6px;border-radius:10px}
.pb-objective:hover{background:var(--pb-hover)}
.pb-objective.done .pb-input{color:var(--pb-text3);text-decoration:line-through}
.pb-objective-add{display:flex;gap:6px}
.pb-objective-add .pb-input{flex:1;min-width:0}
.pb-plan-panel{display:flex;flex-direction:column;gap:10px}
.pb-plan-actions{display:flex;gap:6px;margin-bottom:4px}
.pb-daily-plan{border-top:.5px solid var(--pb-line);padding-top:8px;margin:8px 0}
.pb-plan-objective-list{display:flex;flex-direction:column;gap:2px;margin-top:4px}
.pb-plan-overview{display:flex;flex-direction:column;gap:10px}
.pb-plan-figures{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.pb-plan-figures div{display:flex;flex-direction:column;font-size:11px;color:var(--pb-text3)}
.pb-plan-figures b{font-size:19px;color:var(--pb-text);font-weight:650;line-height:1.3}
.pb-plan-objective-progress{display:flex;align-items:center;justify-content:space-between;font-size:11.5px;color:var(--pb-text3);padding-top:2px;border-top:.5px solid var(--pb-line)}
.pb-plan-objective-progress b{color:var(--pb-text);font-weight:600}
.pb-plan-dist{display:flex;flex-direction:column;gap:1px}
.pb-plan-dist-row{display:flex;align-items:center;gap:6px;padding:3px 4px;border-radius:8px;font-size:11.5px;color:var(--pb-text2)}
.pb-plan-dist-row:hover{background:var(--pb-hover)}
.pb-plan-dist-date{color:var(--pb-text3);font-variant-numeric:tabular-nums;min-width:74px}
.pb-plan-dist-count{font-variant-numeric:tabular-nums;color:var(--pb-text);font-weight:550}
.pb-plan-history{display:flex;flex-direction:column;gap:6px}
.pb-plan-history-row{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:8px;align-items:center;width:100%;padding:7px 9px;border:.5px solid var(--pb-line);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--pb-text);font-size:12px;text-align:left;cursor:pointer}
.pb-plan-history-row:hover{background:var(--pb-hover)}
.pb-plan-history-range{color:var(--pb-text3);font-variant-numeric:tabular-nums;white-space:nowrap}
.pb-plan-history-goal{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pb-today-plan{display:flex;flex-direction:column;gap:8px}
.pb-today-plan-goal{margin:0;font-size:12.5px;line-height:1.6;color:var(--pb-text2);white-space:pre-wrap;max-height:76px;overflow:hidden}
.pb-today-plan-foot{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--pb-text3)}
.pb-today-plan-foot b{color:var(--pb-text)}
`;