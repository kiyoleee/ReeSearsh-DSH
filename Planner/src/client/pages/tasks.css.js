/** Tasks-page styles: dense table, inline detail and the recurring-plan list. */
export const css = `
.pb-tasks-page{min-width:0}
.pb-tasks-card{padding:0;overflow:visible}
.pb-tasks-toolbar{padding:9px 12px}
.pb-toolbar-field{display:flex;align-items:center}
.pb-toolbar-field .pb-select{width:auto;min-width:148px;height:32px}
.pb-search{position:relative;display:flex;align-items:center}
.pb-search>svg{position:absolute;left:9px;color:var(--pb-text3);pointer-events:none}
.pb-search .pb-input{padding-left:28px;height:32px;width:186px}
.pb-range{display:flex;align-items:center;gap:5px}
.pb-range .pb-input{width:132px;height:32px}
.pb-range-sep{color:var(--pb-text3)}
.pb-toolbar-status{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:var(--pb-text3)}
.pb-toolbar-count{font-size:11.5px;color:var(--pb-text3)}
.pb-table-wrap{min-width:0}
.pb-tasks-table{font-size:12.5px}
.pb-tasks-table th{padding:8px 11px}
.pb-tasks-table td{padding:8px 11px;vertical-align:middle}
.pb-task-row{cursor:pointer}
.pb-task-row.open td{background:var(--pb-accent-soft)}
.pb-task-row.open:hover td{background:var(--pb-accent-soft)}
.pb-task-title-cell{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.pb-task-table-title{font-size:13px;font-weight:520;overflow-wrap:anywhere}
.pb-tasks-table .pb-badge{height:18px;font-size:10.5px}
.pb-task-sub{display:flex;align-items:center;gap:5px;margin-top:2px;font-size:11px;color:var(--pb-text3);min-width:0}
.pb-note-preview{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:420px}
.pb-cell-date{font-variant-numeric:tabular-nums;white-space:nowrap}
.pb-cell-time{font-size:11px;color:var(--pb-text3);margin-top:1px;font-variant-numeric:tabular-nums}
.pb-task-detail td{padding:0;border-top:0}
.pb-task-detail-body{display:flex;flex-direction:column;gap:8px;padding:12px 14px 14px;background:var(--dsw-alias-bg-layer-1);border-left:2px solid var(--pb-accent)}
.pb-detail-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.pb-detail-head .pb-hint{margin-top:0}
.pb-detail-title{font-size:12px;font-weight:620}
.pb-detail-note{min-height:74px;background:var(--pb-card)}
.pb-detail-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.pb-detail-actions .pb-grow{flex:1;min-width:0}
.pb-defer-inline{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.pb-defer-inline .pb-input{width:138px;height:28px}
.pb-detail-error{font-size:11.5px;color:var(--pb-coral)}
.pb-tasks-routine-list{display:flex;flex-direction:column;gap:1px}
.pb-tasks-routine-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px;align-items:start;padding:12px 4px;border-top:.5px solid var(--pb-line)}
.pb-tasks-routine-row:first-child{border-top:0}
.pb-tasks-routine-main{min-width:0;display:flex;flex-direction:column;gap:5px}
.pb-tasks-routine-head{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.pb-tasks-routine-name{font-size:13.5px;font-weight:620}
.pb-tasks-routine-meta-item{display:inline-flex;align-items:center;gap:3px;font-size:11.5px;color:var(--pb-text2)}
.pb-tasks-routine-rule{font-size:12px;color:var(--pb-text2)}
.pb-tasks-routine-meta{display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:11px;color:var(--pb-text3)}
.pb-tasks-routine-next{display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap}
.pb-tasks-routine-next-label{color:var(--pb-text3)}
.pb-tasks-routine-next-chip{display:inline-flex;align-items:center;height:19px;padding:0 7px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--pb-text2);font-size:10.5px;font-variant-numeric:tabular-nums}
.pb-tasks-routine-paused{font-size:11.5px;color:var(--pb-amber)}
.pb-tasks-routine-note{font-size:11.5px;color:var(--pb-text3);line-height:1.6;white-space:pre-wrap}
.pb-tasks-routine-actions{display:flex;align-items:center;gap:4px}
@media (max-width:1100px){
  .pb-tasks-routine-row{grid-template-columns:minmax(0,1fr)}
  .pb-tasks-routine-actions{justify-content:flex-start}
}
`;