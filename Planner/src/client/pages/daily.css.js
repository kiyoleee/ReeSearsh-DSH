/** Daily-log page styles (month index, editor, read-only reference). */
export const css = `
.pb-daily-layout{display:grid;grid-template-columns:286px minmax(0,1fr) 312px;gap:18px;align-items:start}
.pb-daily-side{position:sticky;top:0;display:flex;flex-direction:column;gap:16px;min-width:0}
.pb-daily-main{min-width:0;display:flex;flex-direction:column;gap:14px}
.pb-daily-ref-col{position:sticky;top:0;min-width:0}
.pb-daily-error{display:flex;flex-direction:column;gap:10px;align-items:flex-start}
.pb-daily-create-hint{display:flex;align-items:flex-start;gap:6px;margin-top:14px;color:var(--pb-text3)}
.pb-daily-create-hint .pb-hint{margin-top:0}

/* ------------------------------------------------------------ mini month */
.pb-mini-nav{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:8px}
.pb-mini-title{flex:1;min-width:0;text-align:center;font-size:12.5px;font-weight:600;color:var(--pb-text)}
.pb-mini-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:2px}
.pb-mini-weekday{padding:2px 0;text-align:center;font-size:10px;color:var(--pb-text3)}
.pb-mini-day{position:relative;height:29px;display:flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:8px;background:transparent;color:var(--pb-text2);font-size:11.5px;font-variant-numeric:tabular-nums;cursor:pointer}
.pb-mini-day:hover{background:var(--pb-hover);color:var(--pb-text)}
.pb-mini-day.other{opacity:.35}
.pb-mini-day.selected{background:var(--pb-accent-soft);color:var(--pb-accent-ink);box-shadow:inset 0 0 0 1px var(--pb-accent)}
.pb-mini-day.today .pb-mini-num{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:var(--pb-accent);color:#fff;font-weight:600}
.pb-mini-dot{display:inline-block;width:4px;height:4px;border-radius:50%;background:var(--pb-mint);flex:none}
.pb-mini-day .pb-mini-dot{position:absolute;left:50%;bottom:2px;transform:translateX(-50%)}
.pb-mini-legend{display:flex;align-items:center;gap:6px;margin-top:10px;font-size:11px;color:var(--pb-text3)}
.pb-mini-search{display:flex;flex-direction:column;gap:5px;margin-top:12px;padding-top:12px;border-top:.5px solid var(--pb-line)}
.pb-mini-search .pb-input{height:31px;font-size:12px}

/* ------------------------------------------------------------- log list */
.pb-log-list{display:flex;flex-direction:column;gap:4px;max-height:330px;overflow:auto}
.pb-log-item{display:flex;flex-direction:column;gap:3px;width:100%;padding:8px 9px;border:0;border-radius:10px;background:transparent;text-align:left;cursor:pointer;color:var(--pb-text)}
.pb-log-item:hover{background:var(--pb-hover)}
.pb-log-item.active{background:var(--pb-accent-soft)}
.pb-log-item-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.pb-log-item-date{font-size:12px;font-weight:560;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pb-log-item-preview{font-size:11.5px;line-height:1.5;color:var(--pb-text3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

/* --------------------------------------------------------------- editor */
.pb-daily-fields{display:flex;flex-direction:column;gap:14px}
.pb-daily-field-head{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:5px}
.pb-daily-field-label{font-size:12.5px;font-weight:600;color:var(--pb-text)}
.pb-daily-field-head .pb-hint{margin-top:0}
.pb-daily-field .pb-md-text{min-height:132px}
.pb-daily-topics{display:flex;flex-direction:column;gap:6px;margin-top:16px;padding-top:14px;border-top:.5px solid var(--pb-line)}
.pb-daily-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:16px;padding-top:14px;border-top:.5px solid var(--pb-line)}
.pb-daily-actions .pb-hint{flex:1;min-width:180px;margin-top:0}

/* ------------------------------------------------------------ reference */
.pb-ref-notice{display:flex;align-items:flex-start;gap:6px;padding:8px 10px;border-radius:9px;background:var(--pb-amber-soft);color:var(--pb-amber);font-size:11.5px;line-height:1.5}
.pb-ref-meta-hint{margin:7px 0 10px}
.pb-ref-list{display:flex;flex-direction:column;gap:8px}
.pb-ref-item{padding:8px 10px;border-radius:10px;background:var(--dsw-alias-bg-layer-1);border:.5px solid var(--pb-line)}
.pb-ref-head{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.pb-ref-title{font-size:12.5px;line-height:1.5;overflow-wrap:anywhere;flex:1;min-width:0}
.pb-ref-item-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:3px;font-size:11px;color:var(--pb-text3)}
.pb-ref-topic{display:inline-flex;align-items:center;gap:4px;color:var(--pb-text2)}
.pb-ref-note{margin-top:5px;padding:6px 8px;border-radius:7px;background:var(--pb-card);font-size:11.5px;line-height:1.55;color:var(--pb-text2);white-space:pre-wrap;overflow-wrap:anywhere}
.pb-ref-note.pb-muted{color:var(--pb-text3);font-style:italic}

@media (max-width:1500px){
  .pb-daily-layout{grid-template-columns:270px minmax(0,1fr)}
  .pb-daily-ref-col{grid-column:1/-1;position:static}
}
@media (max-width:1180px){
  .pb-daily-layout{grid-template-columns:minmax(0,1fr)}
  .pb-daily-side{position:static}
  .pb-daily-ref-col{grid-column:auto}
  .pb-log-list{max-height:none}
}
`;