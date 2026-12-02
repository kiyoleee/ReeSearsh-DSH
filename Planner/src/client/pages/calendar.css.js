/** Calendar-page styles (month grid extras, week columns, day view, routine manager). */
export const css = `
.pb-cal-sub{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.pb-cal-sub-dot{opacity:.45}

/* --------------------------------------------------------------- toolbar */
.pb-cal-tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:flex-end}
.pb-cal-filters{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.pb-cal-filter{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--pb-text3)}
.pb-cal-filter-label{white-space:nowrap}
.pb-cal-topic{width:168px}
.pb-cal-topic .pb-select{height:30px;font-size:12px}
.pb-cal-status{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.pb-cal-status .pb-chip{height:24px}
.pb-cal-status .pb-status-dot{width:7px;height:7px}
.pb-cal-notice{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}

/* ----------------------------------------------------------- month grid */
.pb-cal-main{min-width:0;display:flex;flex-direction:column;gap:10px}
.pb-cal-grid .pb-cal-day{min-height:132px}
.pb-cal-grid .pb-cal-day:focus-visible{outline:2px solid var(--pb-accent);outline-offset:-2px}
.pb-cal-grid .pb-cal-chip{cursor:pointer}
.pb-cal-grid .pb-cal-chip .pb-cal-chip-kind{display:inline-flex;flex:none;color:var(--pb-accent)}
.pb-cal-dayadd{z-index:1}
.pb-cal-legend{padding:0 2px}
.pb-cal-legend i.routine{background:var(--pb-accent)}
.pb-cal-legend i.task{background:var(--pb-text3)}
.pb-cal-legend i.done{background:var(--pb-mint)}
.pb-cal-legend i.missed{background:var(--pb-coral)}

/* ------------------------------------------------------------ day panel */
.pb-cal-side{max-width:100%}
.pb-cal-side .pb-task{grid-template-columns:19px minmax(0,1fr);gap:7px;padding:7px 5px}
.pb-cal-side .pb-task-side{grid-column:2;grid-row:2;justify-content:flex-start}
.pb-cal-side .pb-task-tools{opacity:1}
.pb-cal-quick{display:flex;align-items:center;gap:6px;margin:0 0 10px}
.pb-cal-quick .pb-input{flex:1;min-width:0}
.pb-cal-list{display:flex;flex-direction:column;gap:1px}
.pb-cal-group{display:flex;flex-direction:column;gap:1px;min-width:0}
.pb-cal-dailybox{margin-top:14px;padding-top:12px;border-top:.5px solid var(--pb-line);display:flex;flex-direction:column;gap:7px}
.pb-cal-dailybox-head{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:560}
.pb-cal-dailybox-head .pb-badge{margin-left:auto}

/* ---------------------------------------------------------------- week */
.pb-cal-week-scroll{overflow-x:auto;padding-bottom:4px}
.pb-week-grid{display:grid;grid-template-columns:repeat(7,minmax(168px,1fr));gap:10px;min-width:0}
.pb-week-col{min-width:0;min-height:360px;display:flex;flex-direction:column;gap:6px;padding:8px 9px 10px;border:.5px solid var(--pb-line);border-radius:var(--pb-radius);background:var(--pb-card);box-shadow:var(--pb-shadow)}
.pb-week-col.today{border-color:var(--pb-accent-soft2)}
.pb-week-col.selected{box-shadow:inset 0 0 0 1.5px var(--pb-accent)}
.pb-week-col-head{display:flex;align-items:center;gap:6px;padding-bottom:6px;border-bottom:.5px solid var(--pb-line)}
.pb-week-col-date{display:flex;align-items:baseline;gap:5px;padding:0;border:0;background:transparent;color:var(--pb-text);cursor:pointer;text-align:left}
.pb-week-col-weekday{font-size:11.5px;color:var(--pb-text3);white-space:nowrap}
.pb-week-col-daynum{font-size:17px;font-weight:620;line-height:1.2;font-variant-numeric:tabular-nums}
.pb-week-col.today .pb-week-col-daynum{color:var(--pb-accent)}
.pb-week-col-count{margin-left:auto;font-size:10.5px;color:var(--pb-text3);font-variant-numeric:tabular-nums}
.pb-week-add{width:20px;height:20px;flex:none;display:inline-flex;align-items:center;justify-content:center;padding:0;border:.5px solid var(--pb-line-strong);border-radius:6px;background:var(--pb-card);color:var(--pb-text2);cursor:pointer}
.pb-week-add:hover{background:var(--pb-accent-soft);border-color:transparent;color:var(--pb-accent-ink)}
.pb-week-col-body{display:flex;flex-direction:column;gap:1px;min-width:0}
.pb-week-item{border-radius:9px;cursor:pointer}
.pb-week-item:hover{background:var(--pb-hover)}
.pb-week-col .pb-task{grid-template-columns:19px minmax(0,1fr);gap:6px;padding:6px 5px}
.pb-week-col .pb-task-side{grid-column:2;grid-row:2;justify-content:flex-start}
.pb-week-col .pb-task-tools{display:none}
.pb-week-col .pb-task-title{font-size:12.5px}
.pb-week-col .pb-task-meta{font-size:10.5px;gap:5px}
.pb-week-empty{padding:12px 4px;font-size:11.5px;line-height:1.6;color:var(--pb-text3);text-align:center}
.pb-week-addbtn{display:flex;align-items:center;justify-content:center;gap:4px;margin-top:auto;height:26px;border:.5px dashed var(--pb-line-strong);border-radius:8px;background:transparent;color:var(--pb-text3);font-size:11.5px;cursor:pointer}
.pb-week-addbtn:hover{background:var(--pb-accent-soft);border-color:transparent;color:var(--pb-accent-ink)}

/* ----------------------------------------------------------------- day */
.pb-cal-dayview{display:flex;flex-direction:column;gap:16px;min-width:0}
.pb-cal-daily{display:flex;flex-direction:column;gap:7px;padding:10px 12px;border:.5px solid var(--pb-line);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.pb-cal-daily-head{display:flex;align-items:center;gap:7px;font-size:12px;color:var(--pb-text2)}
.pb-cal-daily-head .pb-badge{margin-left:auto}
.pb-cal-daily-text{margin:0;max-height:140px;overflow:hidden;font-size:12.5px;line-height:1.7;color:var(--pb-text2);white-space:pre-wrap}

/* ------------------------------------------------------ routine manager */
.pb-routine-list{display:flex;flex-direction:column;gap:8px}
.pb-routine-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;padding:11px 13px;border:.5px solid var(--pb-line);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.pb-routine-row.paused{opacity:.72}
.pb-routine-main{min-width:0;display:flex;flex-direction:column;gap:4px}
.pb-routine-title{display:flex;align-items:center;gap:6px;min-width:0;font-size:13px;font-weight:560}
.pb-routine-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pb-routine-meta{display:flex;align-items:center;gap:9px;flex-wrap:wrap;font-size:11.5px;color:var(--pb-text3)}
.pb-routine-topic{display:inline-flex;align-items:center;gap:4px;color:var(--pb-text2)}
.pb-routine-actions{display:flex;align-items:center;gap:4px;flex-wrap:wrap}

@media (max-width:1240px){
  .pb-week-grid{grid-template-columns:repeat(7,minmax(150px,1fr))}
  .pb-cal-tools{justify-content:flex-start}
}
@media (max-width:1000px){
  .pb-cal-filters{gap:6px}
  .pb-cal-topic{width:140px}
}
`;