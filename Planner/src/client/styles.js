/** Planbook stylesheet: host theme tokens for surfaces, a violet accent for emphasis. */
import * as calendarCss from './pages/calendar.css.js';
import * as dailyCss from './pages/daily.css.js';
import * as plansCss from './pages/plans.css.js';
import * as reportsCss from './pages/reports.css.js';
import * as settingsCss from './pages/settings.css.js';
import * as tasksCss from './pages/tasks.css.js';
import * as todayCss from './pages/today.css.js';
import * as topicsCss from './pages/topics.css.js';

const BASE = `
.pb-root{
  --pb-accent:#6d4aff; --pb-accent-ink:#4b28d6; --pb-accent-soft:rgba(109,74,255,.10); --pb-accent-soft2:rgba(109,74,255,.18);
  --pb-coral:#f2635a; --pb-coral-soft:rgba(242,99,90,.13);
  --pb-mint:#12a67f; --pb-mint-soft:rgba(18,166,127,.13);
  --pb-amber:#d18a17; --pb-amber-soft:rgba(209,138,23,.16);
  --pb-canvas:var(--dsw-alias-bg-layer-1); --pb-card:var(--dsw-alias-bg-base);
  --pb-line:var(--dsw-alias-border-l2); --pb-line-strong:var(--dsw-alias-border-l3);
  --pb-text:var(--dsw-alias-label-primary); --pb-text2:var(--dsw-alias-label-secondary); --pb-text3:var(--dsw-alias-label-tertiary);
  --pb-hover:var(--dsw-alias-interactive-bg-hover);
  --pb-radius:16px; --pb-radius-sm:11px;
  --pb-shadow:0 1px 2px rgba(24,20,50,.04),0 10px 28px rgba(24,20,50,.055);
  --pb-gap:16px;
  width:100%;height:100%;min-width:0;min-height:0;display:flex;overflow:hidden;
  color:var(--pb-text);background:var(--pb-canvas);font-size:14px;line-height:1.55;
}
[data-ds-dark-theme] .pb-root{--pb-shadow:0 1px 2px rgba(0,0,0,.35),0 12px 32px rgba(0,0,0,.28)}
.pb-root *{box-sizing:border-box}
.pb-root button{font:inherit;color:inherit}
.pb-root input,.pb-root textarea,.pb-root select{font:inherit;color:inherit}
.pb-root ::selection{background:var(--pb-accent-soft2)}

/* ---------------------------------------------------------------- rail */
.pb-rail{width:236px;flex:none;min-height:0;display:flex;flex-direction:column;gap:2px;padding:16px 12px 12px;background:var(--pb-card);border-right:.5px solid var(--pb-line);overflow:auto}
[data-platform=darwin] .pb-rail{padding-top:calc(16px + var(--dsh-frame-top-clearance,0px))}
.pb-brand{display:flex;align-items:center;gap:10px;padding:2px 8px 16px}
.pb-brand-mark{width:34px;height:34px;flex:none;display:flex;align-items:center;justify-content:center;border-radius:11px;background:var(--pb-accent-soft);color:var(--pb-accent);box-shadow:inset 0 0 0 1px var(--pb-accent-soft2)}
.pb-brand-name{font-size:14.5px;font-weight:650;letter-spacing:.01em;line-height:1.25}
.pb-brand-tag{font-size:11px;color:var(--pb-text3);letter-spacing:.02em}
.pb-nav{display:flex;flex-direction:column;gap:2px}
.pb-nav-item{height:38px;display:flex;align-items:center;gap:10px;padding:0 11px;border:0;border-radius:12px;background:transparent;color:var(--pb-text2);font-size:13.5px;cursor:pointer;text-align:left;transition:background .12s ease,color .12s ease}
.pb-nav-item:hover{background:var(--pb-hover);color:var(--pb-text)}
.pb-nav-item.active{background:var(--pb-accent);color:#fff;box-shadow:0 6px 16px rgba(109,74,255,.24)}
.pb-nav-item.active .pb-nav-count{background:rgba(255,255,255,.22);color:#fff}
.pb-nav-item .pb-nav-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pb-nav-count{min-width:18px;height:18px;padding:0 5px;display:inline-flex;align-items:center;justify-content:center;border-radius:9px;background:var(--pb-accent-soft);color:var(--pb-accent);font-size:10.5px;font-weight:600}
.pb-rail-sep{height:.5px;background:var(--pb-line);margin:10px 6px}
.pb-rail-title{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 10px;margin:4px 0 6px;font-size:11px;letter-spacing:.06em;color:var(--pb-text3);text-transform:uppercase}
.pb-rail-title button{border:0;background:transparent;color:var(--pb-accent);font-size:11px;cursor:pointer;padding:0}
.pb-focus-list{display:flex;flex-direction:column;gap:2px}
.pb-focus-item{display:grid;grid-template-columns:9px minmax(0,1fr);gap:9px;align-items:start;width:100%;padding:8px 10px;border:0;border-radius:11px;background:transparent;text-align:left;cursor:pointer}
.pb-focus-item:hover{background:var(--pb-hover)}
.pb-focus-dot{width:9px;height:9px;margin-top:4px;border-radius:50%}
.pb-focus-name{font-size:12.5px;color:var(--pb-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pb-focus-meta{display:flex;align-items:center;gap:6px;font-size:10.5px;color:var(--pb-text3);margin-top:1px}
.pb-focus-bar{margin-top:5px;height:4px;border-radius:2px;background:var(--pb-accent-soft);overflow:hidden}
.pb-focus-bar span{display:block;height:100%;border-radius:2px;background:var(--pb-accent)}
.pb-rail-note{padding:4px 10px;font-size:11.5px;line-height:1.55;color:var(--pb-text3)}
.pb-rail-foot{margin-top:auto;padding-top:10px;border-top:.5px solid var(--pb-line);display:flex;gap:6px}
.pb-rail-foot .pb-btn{flex:1;justify-content:flex-start}

/* --------------------------------------------------------------- stage */
.pb-stage{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column}
.pb-top{flex:none;display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:14px;padding:20px 26px 12px}
[data-platform=darwin] .pb-top{padding-top:calc(20px + var(--dsh-frame-top-clearance,0px))}
.pb-title{min-width:0;margin:0;font-size:21px;font-weight:640;line-height:1.3;letter-spacing:-.01em}
.pb-sub{margin-top:3px;font-size:12.5px;color:var(--pb-text3);display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.pb-top-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.pb-content{flex:1;min-height:0;overflow:auto;padding:4px 26px 28px}
.pb-page{display:flex;flex-direction:column;gap:var(--pb-gap);min-height:0}
.pb-page.tight{gap:10px}
.pb-cols{display:grid;grid-template-columns:minmax(0,1fr) 336px;gap:18px;align-items:start}
.pb-side-panel{position:sticky;top:0;display:flex;flex-direction:column;max-height:calc(100vh - 150px);border:.5px solid var(--pb-line);border-radius:var(--pb-radius);background:var(--pb-card);box-shadow:var(--pb-shadow);overflow:hidden}
.pb-side-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:13px 15px;border-bottom:.5px solid var(--pb-line)}
.pb-side-title{font-size:13.5px;font-weight:620}
.pb-side-body{min-height:0;overflow:auto;padding:12px 14px 16px}

/* ------------------------------------------------------------ controls */
.pb-btn{height:32px;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 12px;border:.5px solid var(--pb-line-strong);border-radius:10px;background:var(--pb-card);color:var(--pb-text);font-size:12.5px;line-height:1;cursor:pointer;white-space:nowrap;transition:background .12s ease,border-color .12s ease}
.pb-btn:hover{background:var(--pb-hover)}
.pb-btn.primary{background:var(--pb-accent);border-color:transparent;color:#fff;box-shadow:0 6px 16px rgba(109,74,255,.22)}
.pb-btn.primary:hover{background:var(--pb-accent-ink)}
.pb-btn.soft{background:var(--pb-accent-soft);border-color:transparent;color:var(--pb-accent-ink)}
.pb-btn.soft:hover{background:var(--pb-accent-soft2)}
.pb-btn.ghost{border-color:transparent;background:transparent}
.pb-btn.danger{color:var(--pb-coral);border-color:var(--pb-coral-soft)}
.pb-btn.danger:hover{background:var(--pb-coral-soft)}
.pb-btn.icon{width:30px;padding:0;flex:none}
.pb-btn.sm{height:27px;padding:0 9px;font-size:12px;border-radius:9px}
.pb-btn.icon.sm{width:27px;padding:0}
.pb-btn.lg{height:38px;padding:0 16px;font-size:13.5px;border-radius:12px}
.pb-btn:disabled{opacity:.45;cursor:default}
.pb-btn.block{width:100%}
.pb-seg{display:inline-flex;gap:2px;padding:3px;border-radius:11px;background:var(--dsw-alias-bg-layer-2)}
.pb-seg button{height:27px;padding:0 11px;border:0;border-radius:9px;background:transparent;color:var(--pb-text2);font-size:12.5px;cursor:pointer;white-space:nowrap}
.pb-seg button.active{background:var(--pb-card);color:var(--pb-text);box-shadow:0 1px 3px rgba(0,0,0,.12)}
.pb-seg.sm button{height:23px;padding:0 9px;font-size:11.5px}
.pb-input,.pb-select{width:100%;height:34px;padding:0 10px;border:.5px solid var(--pb-line-strong);border-radius:10px;background:var(--pb-card);color:var(--pb-text);font-size:13px}
.pb-input::placeholder,.pb-textarea::placeholder{color:var(--pb-text3)}
.pb-input:focus,.pb-select:focus,.pb-textarea:focus{outline:none;border-color:var(--pb-accent);box-shadow:0 0 0 3px var(--pb-accent-soft)}
.pb-textarea{width:100%;padding:10px 11px;border:.5px solid var(--pb-line-strong);border-radius:11px;background:var(--pb-card);color:var(--pb-text);font-size:13px;line-height:1.65;resize:vertical;min-height:76px}
.pb-textarea.mono{font-family:ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;font-size:12.5px;line-height:1.7}
.pb-field{display:grid;grid-template-columns:104px minmax(0,1fr);gap:10px;align-items:start;margin-bottom:11px}
.pb-field>span{padding-top:8px;font-size:12.5px;color:var(--pb-text2)}
.pb-field.wide{grid-template-columns:1fr;gap:5px}
.pb-field.wide>span{padding-top:0}
.pb-field .pb-req{color:var(--pb-coral);font-style:normal;margin-left:2px}
.pb-hint{font-size:11.5px;color:var(--pb-text3);margin-top:4px;line-height:1.5}
.pb-inline{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.pb-grow{flex:1;min-width:0}
.pb-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.pb-check{flex:none;width:19px;height:19px;display:inline-flex;align-items:center;justify-content:center;border:1.5px solid var(--pb-line-strong);border-radius:50%;background:transparent;color:#fff;cursor:pointer;padding:0;transition:background .12s ease,border-color .12s ease}
.pb-check:hover{border-color:var(--pb-mint)}
.pb-check.done{background:var(--pb-mint);border-color:transparent}
.pb-check.doing{border-color:var(--pb-amber);background:var(--pb-amber-soft)}
.pb-check.missed{border-color:var(--pb-coral);background:var(--pb-coral-soft)}
.pb-check.canceled{border-style:dashed;opacity:.6}

/* --------------------------------------------------------- status/badge */
.pb-badge{display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 8px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--pb-text2);font-size:11px;white-space:nowrap}
.pb-badge.violet{background:var(--pb-accent-soft);color:var(--pb-accent-ink)}
.pb-badge.mint{background:var(--pb-mint-soft);color:var(--pb-mint)}
.pb-badge.coral{background:var(--pb-coral-soft);color:var(--pb-coral)}
.pb-badge.amber{background:var(--pb-amber-soft);color:var(--pb-amber)}
.pb-badge.muted{background:var(--dsw-alias-bg-layer-2);color:var(--pb-text3)}
.pb-status{display:inline-flex;align-items:center;height:22px;padding:0 9px;border-radius:999px;font-size:11.5px;white-space:nowrap;border:.5px solid transparent}
.pb-status.sm{height:19px;padding:0 7px;font-size:10.5px}
.pb-status.clickable{cursor:pointer}
.pb-status.clickable:hover{filter:brightness(.97);box-shadow:0 0 0 2px var(--pb-line)}
.pb-status.neutral{background:var(--dsw-alias-bg-layer-2);color:var(--pb-text2)}
.pb-status.amber{background:var(--pb-amber-soft);color:var(--pb-amber)}
.pb-status.mint{background:var(--pb-mint-soft);color:var(--pb-mint)}
.pb-status.coral{background:var(--pb-coral-soft);color:var(--pb-coral)}
.pb-status.muted{background:var(--dsw-alias-bg-layer-2);color:var(--pb-text3);text-decoration:line-through}
.pb-status-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex:none}
.pb-status-dot.neutral{background:var(--pb-text3)}
.pb-status-dot.amber{background:var(--pb-amber)}
.pb-status-dot.mint{background:var(--pb-mint)}
.pb-status-dot.coral{background:var(--pb-coral)}
.pb-status-dot.muted{background:var(--pb-text3);opacity:.5}
.pb-prio{display:inline-flex;align-items:center;height:17px;padding:0 5px;border-radius:5px;font-size:10px;font-weight:650;letter-spacing:.02em}
.pb-prio.p1{background:var(--pb-coral-soft);color:var(--pb-coral)}
.pb-prio.p2{background:var(--pb-amber-soft);color:var(--pb-amber)}
.pb-prio.p3{background:var(--pb-accent-soft);color:var(--pb-accent-ink)}
.pb-kind{display:inline-flex;align-items:center;height:16px;padding:0 5px;border-radius:5px;font-size:10px;font-weight:600;background:var(--dsw-alias-bg-layer-2);color:var(--pb-text3);white-space:nowrap}
.pb-kind.routine{background:var(--pb-accent-soft);color:var(--pb-accent-ink)}
.pb-rest-badge{display:inline-flex;align-items:center;height:16px;padding:0 5px;border-radius:5px;font-size:10px;font-weight:650;background:var(--pb-amber-soft);color:var(--pb-amber);white-space:nowrap}
.pb-rest-banner{display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:8px;background:var(--pb-amber-soft);color:var(--pb-text2);font-size:11.5px;margin-bottom:8px}
.pb-cal-rest{margin-left:4px;font-size:9px;line-height:1;padding:2px 3px;border-radius:4px;background:var(--pb-amber-soft);color:var(--pb-amber);font-weight:650}
.pb-cal-day.rest .pb-cal-daynum{color:var(--pb-amber)}
.pb-progress{height:6px;border-radius:3px;background:var(--dsw-alias-bg-layer-2);overflow:hidden}
.pb-progress.thin{height:4px}
.pb-progress span{display:block;height:100%;border-radius:3px;background:var(--pb-accent);transition:width .2s ease}
.pb-progress span.mint{background:var(--pb-mint)}
.pb-progress span.coral{background:var(--pb-coral)}
.pb-progress span.amber{background:var(--pb-amber)}

/* ----------------------------------------------------------------- card */
.pb-card{min-width:0;border:.5px solid var(--pb-line);border-radius:var(--pb-radius);background:var(--pb-card);box-shadow:var(--pb-shadow);padding:16px 18px}
.pb-card.flush{padding:0;overflow:hidden}
.pb-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:12px}
.pb-card.flush>.pb-card-head{padding:14px 16px 0;margin-bottom:10px}
.pb-card-title{font-size:14px;font-weight:620;line-height:1.4}
.pb-card-actions{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.pb-section-title{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:11.5px;letter-spacing:.05em;color:var(--pb-text3);text-transform:uppercase;margin:2px 0 4px}
.pb-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.pb-stat{position:relative;min-width:0;padding:14px 16px 13px;border-radius:var(--pb-radius);background:var(--pb-card);border:.5px solid var(--pb-line);box-shadow:var(--pb-shadow);overflow:hidden}
.pb-stat .value{font-size:25px;font-weight:660;line-height:1.2;letter-spacing:-.02em}
.pb-stat .label{font-size:12px;color:var(--pb-text3);margin-top:1px}
.pb-stat .pb-stat-foot{display:flex;align-items:center;gap:5px;font-size:11px;color:var(--pb-text3);margin-top:8px}
.pb-stat.accent{background:linear-gradient(135deg,#7b5bff 0%,#5b34ea 100%);border-color:transparent;color:#fff}
.pb-stat.accent .label,.pb-stat.accent .pb-stat-foot{color:rgba(255,255,255,.78)}
.pb-stat.coral{background:linear-gradient(135deg,#ff8b73 0%,#f2635a 100%);border-color:transparent;color:#fff}
.pb-stat.coral .label,.pb-stat.coral .pb-stat-foot{color:rgba(255,255,255,.82)}
.pb-stat.mint{background:var(--pb-mint-soft);border-color:transparent}
.pb-stat.mint .value{color:var(--pb-mint)}
.pb-stat.soft{background:var(--pb-accent-soft);border-color:transparent}
.pb-stat.soft .value{color:var(--pb-accent-ink)}

/* ------------------------------------------------------------- task rows */
.pb-task{display:grid;grid-template-columns:21px minmax(0,1fr) auto;gap:10px;align-items:start;padding:9px 8px;border-radius:11px}
.pb-task:hover{background:var(--pb-hover)}
.pb-task-check{margin-top:1px}
.pb-task-main{min-width:0}
.pb-task-title{font-size:13.5px;line-height:1.5;overflow-wrap:anywhere;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.pb-task.status-done .pb-task-title{color:var(--pb-text3);text-decoration:line-through}
.pb-task.status-canceled .pb-task-title{color:var(--pb-text3);text-decoration:line-through;opacity:.8}
.pb-task-meta{display:flex;flex-wrap:wrap;align-items:center;gap:7px;margin-top:2px;font-size:11.5px;color:var(--pb-text3)}
.pb-task-meta .pb-meta-item{display:inline-flex;align-items:center;gap:3px}
.pb-task-topic{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:var(--pb-text2)}
.pb-task-side{display:flex;align-items:center;gap:2px}
.pb-task-tools{display:flex;align-items:center;gap:2px;opacity:0;transition:opacity .12s ease}
.pb-task:hover .pb-task-tools,.pb-task:focus-within .pb-task-tools{opacity:1}
.pb-task-note{grid-column:2/-1;margin:3px 0 2px;padding:8px 10px;border-radius:9px;background:var(--dsw-alias-bg-layer-2);font-size:12px;color:var(--pb-text2);white-space:pre-wrap;overflow-wrap:anywhere}
.pb-note-editor{grid-column:2/-1;display:flex;flex-direction:column;gap:6px;margin:6px 0 4px;padding:9px 10px;border:.5px dashed var(--pb-line-strong);border-radius:11px;background:var(--dsw-alias-bg-layer-1)}
.pb-note-editor textarea{min-height:72px;background:var(--pb-card)}
.pb-note-editor .pb-row{justify-content:flex-end}
.pb-empty{padding:26px 12px;text-align:center;color:var(--pb-text3);font-size:12.5px;line-height:1.7}
.pb-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 14px}
.pb-modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}
.pb-weekday-picker{display:flex;gap:4px;flex-wrap:wrap}
.pb-weekday{width:33px;height:29px;display:inline-flex;align-items:center;justify-content:center;border:.5px solid var(--pb-line-strong);border-radius:9px;background:transparent;color:var(--pb-text2);font-size:12px;cursor:pointer}
.pb-weekday:hover{background:var(--pb-hover)}
.pb-weekday.on{background:var(--pb-accent);border-color:transparent;color:#fff}
.pb-scope-box{margin:8px 0 12px;padding:11px 13px;border:.5px dashed var(--pb-line-strong);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.pb-switch-row{display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--pb-text2);margin:6px 0 2px;cursor:pointer}
.pb-note-link{border:0;background:none;color:var(--pb-accent);font-size:11.5px;cursor:pointer;padding:0}
.pb-note-link:hover{text-decoration:underline}
.pb-muted{color:var(--pb-text3)}
.pb-topic-dot{display:inline-block;flex:none}
.pb-defer-pop{display:flex;flex-direction:column;gap:5px}
.pb-folder{display:flex;flex-direction:column;gap:10px;min-height:0}
.pb-folder-path{display:flex;gap:6px;align-items:center}
.pb-folder-path .pb-input{flex:1;min-width:0;font-size:12px;font-family:ui-monospace,Consolas,monospace}
.pb-folder-drives{display:flex;gap:5px;flex-wrap:wrap}
.pb-folder-list{min-height:220px;max-height:42vh;overflow:auto;border:.5px solid var(--pb-line);border-radius:11px;padding:5px;background:var(--dsw-alias-bg-layer-1)}
.pb-folder-entry{display:flex;align-items:center;gap:8px;width:100%;padding:7px 9px;border:0;border-radius:8px;background:transparent;color:var(--pb-text2);font-size:12.5px;text-align:left;cursor:pointer}
.pb-folder-entry:hover{background:var(--pb-hover);color:var(--pb-text)}
.pb-folder-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.pb-folder-current{font-size:11px;color:var(--pb-text3);font-family:ui-monospace,Consolas,monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
.pb-folder-field{display:flex;align-items:center;gap:8px}
.pb-folder-value{flex:1;min-width:0;display:flex;align-items:center;gap:7px;padding:8px 10px;border:.5px dashed var(--pb-line-strong);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--pb-text2);font-size:12px;overflow:hidden}
.pb-folder-value code{font-family:ui-monospace,Consolas,monospace;font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pb-centered{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:40px;color:var(--pb-text3);font-size:13px}
.pb-confirm-body{font-size:13px;line-height:1.7;color:var(--pb-text2);white-space:pre-wrap}
.pb-delete-options{display:flex;flex-direction:column;gap:10px}
.pb-delete-option{display:flex;flex-direction:column;gap:3px;padding:12px 14px;border:.5px solid var(--pb-line);border-radius:12px;background:var(--dsw-alias-bg-layer-1);text-align:left;cursor:pointer;color:var(--pb-text)}
.pb-delete-option:hover{background:var(--pb-hover)}
.pb-delete-option strong{font-size:13px;font-weight:620}
.pb-delete-option span{font-size:11.5px;color:var(--pb-text3);line-height:1.5}
.pb-delete-option.danger strong{color:var(--pb-coral)}
.pb-delete-option.danger:hover{background:var(--pb-coral-soft);border-color:var(--pb-coral-soft)}
.pb-focus-body{min-width:0}
.pb-empty-text{font-size:12.5px}
.pb-empty-hint{font-size:11.5px;margin-top:2px;opacity:.85}
.pb-empty-action{margin-top:10px;display:flex;justify-content:center}
.pb-error{padding:6px 0;font-size:12.5px;color:var(--pb-coral)}
.pb-notice{padding:9px 11px;border-radius:10px;border:.5px solid var(--pb-line);background:var(--dsw-alias-bg-layer-1);font-size:12px;color:var(--pb-text2);line-height:1.6}
.pb-notice.warn{border-color:var(--pb-amber-soft);background:var(--pb-amber-soft);color:var(--pb-amber)}
.pb-notice.info{border-color:var(--pb-accent-soft2);background:var(--pb-accent-soft);color:var(--pb-accent-ink)}
.pb-spinner{width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:pb-spin .8s linear infinite;flex:none;display:inline-block}
.pb-spinner.sm{width:11px;height:11px;border-width:1.5px}
@keyframes pb-spin{to{transform:rotate(360deg)}}
.pb-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}

/* -------------------------------------------------------------- popover */
.pb-pop-wrap{position:relative;display:inline-flex}
.pb-pop{position:absolute;top:calc(100% + 6px);z-index:40;padding:5px;border:.5px solid var(--pb-line-strong);border-radius:12px;background:var(--pb-card);box-shadow:0 14px 36px rgba(20,18,40,.18);display:flex;flex-direction:column;gap:1px}
.pb-pop.left{left:0}
.pb-pop.right{right:0}
.pb-menu-item{display:flex;align-items:center;gap:8px;width:100%;height:32px;padding:0 9px;border:0;border-radius:8px;background:transparent;color:var(--pb-text);font-size:12.5px;text-align:left;cursor:pointer}
.pb-menu-item:hover{background:var(--pb-hover)}
.pb-menu-item.selected{color:var(--pb-accent-ink);font-weight:550}
.pb-menu-item.danger{color:var(--pb-coral)}
.pb-menu-icon{display:inline-flex;width:14px;justify-content:center;color:var(--pb-text3)}
.pb-menu-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pb-disclosure{border-radius:11px}
.pb-disclosure-head{display:flex;align-items:center;gap:6px;width:100%;padding:6px 4px;border:0;background:transparent;color:var(--pb-text2);font-size:12px;cursor:pointer;text-align:left}
.pb-disclosure-caret{display:inline-flex;transition:transform .15s ease;color:var(--pb-text3)}
.pb-disclosure.open .pb-disclosure-caret{transform:rotate(180deg)}
.pb-disclosure-summary{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pb-disclosure-body{padding:4px 4px 8px}
.pb-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 14px;border-bottom:.5px solid var(--pb-line);background:var(--pb-card)}
.pb-toolbar .pb-grow{flex:1}
.pb-chip{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 9px;border-radius:999px;border:.5px solid var(--pb-line-strong);background:transparent;color:var(--pb-text2);font-size:11.5px;cursor:pointer;white-space:nowrap}
.pb-chip:hover{background:var(--pb-hover)}
.pb-chip.on{background:var(--pb-accent-soft);border-color:transparent;color:var(--pb-accent-ink)}

/* ---------------------------------------------------------------- table */
.pb-table{width:100%;border-collapse:separate;border-spacing:0;font-size:12.5px}
.pb-table th{position:sticky;top:0;z-index:2;padding:9px 12px;text-align:left;font-size:11px;letter-spacing:.04em;color:var(--pb-text3);background:var(--dsw-alias-bg-layer-1);border-bottom:.5px solid var(--pb-line);white-space:nowrap}
.pb-table td{padding:10px 12px;border-top:.5px solid var(--pb-line);vertical-align:top}
.pb-table tbody tr:hover td{background:var(--pb-hover)}
.pb-table .num{text-align:right;font-variant-numeric:tabular-nums}
.pb-table .narrow{width:1%;white-space:nowrap}

/* ----------------------------------------------------------------- modal */
.pb-mask{position:fixed;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--dsw-alias-bg-mask-3,rgba(20,18,40,.38))}
.pb-modal{width:min(580px,100%);max-height:86vh;display:flex;flex-direction:column;border:.5px solid var(--pb-line-strong);border-radius:18px;background:var(--pb-card);box-shadow:0 24px 70px rgba(20,18,40,.3);overflow:hidden}
.pb-modal.wide{width:min(820px,100%)}
.pb-modal-head{flex:none;display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:16px 20px 13px;border-bottom:.5px solid var(--pb-line)}
.pb-modal-title{font-size:15px;font-weight:640}
.pb-modal-body{min-height:0;overflow:auto;padding:16px 20px}
.pb-modal-foot{flex:none;display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:12px 20px;border-top:.5px solid var(--pb-line);background:var(--dsw-alias-bg-layer-1)}
.pb-modal-foot .left{margin-right:auto}
.pb-toast{position:fixed;right:24px;bottom:22px;z-index:90;display:flex;align-items:center;gap:8px;max-width:420px;padding:9px 8px 9px 14px;border-radius:11px;background:var(--dsw-alias-toast-bg,var(--pb-text));color:var(--dsw-alias-toast-label,var(--pb-card));font-size:12.5px;box-shadow:0 12px 34px rgba(0,0,0,.24)}
.pb-toast.error{background:var(--pb-coral);color:#fff}

/* ------------------------------------------------------------- markdown */
.pb-md{border:.5px solid var(--pb-line);border-radius:var(--pb-radius);background:var(--pb-card);overflow:hidden;display:flex;flex-direction:column;min-height:0}
.pb-md-toolbar{display:flex;align-items:center;gap:2px;flex-wrap:wrap;padding:6px 8px;border-bottom:.5px solid var(--pb-line);background:var(--dsw-alias-bg-layer-1)}
.pb-md-toolbar .pb-seg{margin-left:auto}
.pb-md-body{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);min-height:0;flex:1}
.pb-md-body.single{grid-template-columns:minmax(0,1fr)}
.pb-md-text{width:100%;min-height:440px;height:100%;padding:14px 16px;border:0;background:transparent;color:var(--pb-text);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12.5px;line-height:1.75;resize:none;outline:none}
.pb-md-preview{padding:14px 18px;border-left:.5px solid var(--pb-line);overflow:auto;font-size:13px;line-height:1.75;min-height:440px}
.pb-md-preview :first-child{margin-top:0}
.pb-md-preview h1{font-size:20px;margin:18px 0 8px}
.pb-md-preview h2{font-size:16.5px;margin:16px 0 7px}
.pb-md-preview h3{font-size:14.5px;margin:14px 0 6px}
.pb-md-preview p{margin:7px 0}
.pb-md-preview ul,.pb-md-preview ol{margin:7px 0;padding-left:20px}
.pb-md-preview li{margin:3px 0}
.pb-md-preview code{padding:1px 4px;border-radius:4px;background:var(--dsw-alias-bg-layer-2);font-family:ui-monospace,Consolas,monospace;font-size:12px}
.pb-md-preview pre{padding:10px 12px;border-radius:9px;background:var(--dsw-alias-bg-layer-2);overflow:auto}
.pb-md-preview pre code{padding:0;background:none}
.pb-md-preview blockquote{margin:8px 0;padding:2px 0 2px 12px;border-left:3px solid var(--pb-accent-soft2);color:var(--pb-text2)}
.pb-md-preview a{color:var(--pb-accent-ink);text-decoration:underline}
.pb-md-preview table{border-collapse:collapse;margin:8px 0;font-size:12.5px}
.pb-md-preview th,.pb-md-preview td{border:.5px solid var(--pb-line);padding:5px 8px;text-align:left}
.pb-md-preview hr{border:0;border-top:.5px solid var(--pb-line);margin:14px 0}
.pb-md-preview .pb-md-check{margin-right:5px}
.pb-md-status{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;border-top:.5px solid var(--pb-line);background:var(--dsw-alias-bg-layer-1);font-size:11.5px;color:var(--pb-text3)}

/* ------------------------------------------------------------- calendar */
.pb-cal-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.pb-cal-month{display:flex;align-items:center;gap:8px}
.pb-cal-month-title{font-size:15px;font-weight:620;min-width:128px;text-align:center}
.pb-cal-grid{border:.5px solid var(--pb-line);border-radius:var(--pb-radius);overflow:hidden;background:var(--pb-card);box-shadow:var(--pb-shadow)}
.pb-cal-weekdays{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));height:34px;align-items:center;border-bottom:.5px solid var(--pb-line);background:var(--dsw-alias-bg-layer-1)}
.pb-cal-weekdays span{padding:0 10px;font-size:11.5px;color:var(--pb-text3)}
.pb-cal-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr))}
.pb-cal-day{position:relative;min-height:126px;min-width:0;display:flex;flex-direction:column;gap:3px;padding:6px 8px 8px;border-top:.5px solid var(--pb-line);border-left:.5px solid var(--pb-line);background:transparent;text-align:left;cursor:pointer;overflow:hidden}
.pb-cal-week:first-child .pb-cal-day{border-top:0}
.pb-cal-day:first-child{border-left:0}
.pb-cal-day:hover{background:var(--pb-hover)}
.pb-cal-day.other{opacity:.42}
.pb-cal-day.selected{box-shadow:inset 0 0 0 1.5px var(--pb-accent);background:var(--pb-accent-soft)}
.pb-cal-daynum{width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;font-size:12px;color:var(--pb-text2);font-variant-numeric:tabular-nums}
.pb-cal-day.today .pb-cal-daynum{background:var(--pb-accent);color:#fff;font-weight:600}
.pb-cal-day.weekend .pb-cal-daynum{color:var(--pb-coral)}
.pb-cal-day.today.weekend .pb-cal-daynum{color:#fff}
.pb-cal-chip{display:flex;align-items:center;gap:4px;min-width:0;padding:1px 6px;border-left:2.5px solid var(--pb-line-strong);border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--pb-text2);font-size:11.5px;line-height:17px;white-space:nowrap;overflow:hidden}
.pb-cal-chip span{min-width:0;overflow:hidden;text-overflow:ellipsis}
.pb-cal-chip.routine{border-left-color:var(--pb-accent)}
.pb-cal-chip.done{opacity:.5;text-decoration:line-through}
.pb-cal-chip.doing{border-left-color:var(--pb-amber)}
.pb-cal-chip.missed{border-left-color:var(--pb-coral)}
.pb-cal-chip.canceled{opacity:.45;border-left-style:dashed;text-decoration:line-through}
.pb-cal-chip.more{background:transparent;border-left-color:transparent;color:var(--pb-text3);padding:0 2px}
.pb-cal-dayadd{position:absolute;right:5px;top:5px;width:20px;height:20px;display:none;align-items:center;justify-content:center;border:0;border-radius:6px;background:var(--pb-card);color:var(--pb-text2);cursor:pointer;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.pb-cal-day:hover .pb-cal-dayadd{display:inline-flex}
.pb-cal-legend{display:flex;align-items:center;gap:14px;flex-wrap:wrap;font-size:11.5px;color:var(--pb-text3)}
.pb-cal-legend i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px;vertical-align:middle}
.pb-day-summary{padding:10px 12px;border-radius:11px;background:var(--dsw-alias-bg-layer-1);font-size:11.5px;color:var(--pb-text3);display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px}
.pb-day-summary b{color:var(--pb-text);font-weight:600}

@media (max-width:1240px){
  .pb-cols{grid-template-columns:minmax(0,1fr)}
  .pb-side-panel{position:static;max-height:none}
  .pb-stats{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media (max-width:1000px){
  .pb-rail{width:66px;padding-left:8px;padding-right:8px}
  .pb-brand-name,.pb-brand-tag,.pb-nav-label,.pb-rail-title,.pb-focus-list,.pb-rail-note{display:none}
  .pb-brand{justify-content:center;padding:2px 0 14px}
  .pb-nav-item{justify-content:center;padding:0}
  .pb-rail-foot .pb-btn{justify-content:center}
  .pb-rail-foot .pb-btn span{display:none}
  .pb-content{padding:4px 16px 22px}
  .pb-top{padding:16px 16px 10px}
  .pb-md-body{grid-template-columns:minmax(0,1fr)}
  .pb-md-preview{border-left:0;border-top:.5px solid var(--pb-line)}
}
`;

const PAGE_SHEETS = [todayCss.css, calendarCss.css, plansCss.css, tasksCss.css, topicsCss.css, dailyCss.css, reportsCss.css, settingsCss.css];

export const CSS = [BASE, ...PAGE_SHEETS.filter(Boolean)].join('\n');