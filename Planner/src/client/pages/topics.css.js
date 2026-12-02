/** Topics page: list + detail + Markdown workspace. */
export const css = `
.pb-topic-ws{display:grid;grid-template-columns:262px minmax(0,1fr);gap:16px;align-items:start;min-width:0}
.pb-topic-panel{max-height:calc(100vh - 190px);display:flex;flex-direction:column;overflow:hidden}
.pb-topic-searchbar{flex:none;display:flex;align-items:center;gap:7px;padding:9px 11px;border-bottom:.5px solid var(--pb-line);color:var(--pb-text3)}
.pb-topic-searchbar .pb-input{height:30px;font-size:12px}
.pb-topic-clear{flex:none;border:0;background:none;padding:0;color:var(--pb-accent-ink);font-size:11px;cursor:pointer}
.pb-topic-clear:hover{text-decoration:underline}
.pb-topic-list{min-height:0;overflow:auto;padding:8px;display:flex;flex-direction:column;gap:8px}
.pb-topic-group{display:flex;flex-direction:column;gap:1px;min-width:0}
.pb-topic-grouphead{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 8px 2px;font-size:10.5px;letter-spacing:.06em;color:var(--pb-text3);text-transform:uppercase}
.pb-topic-item{display:grid;grid-template-columns:9px minmax(0,1fr) auto;align-items:center;gap:8px;width:100%;padding:7px 8px;border:0;border-radius:10px;background:transparent;color:var(--pb-text);text-align:left;cursor:pointer}
.pb-topic-item:hover{background:var(--pb-hover)}
.pb-topic-item.active{background:var(--pb-accent-soft)}
.pb-topic-itemmain{min-width:0}
.pb-topic-itemname{display:block;font-size:12.8px;line-height:1.45;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pb-topic-item.active .pb-topic-itemname{color:var(--pb-accent-ink);font-weight:560}
.pb-topic-itemmeta{display:flex;align-items:center;gap:5px;margin-top:1px;font-size:10.5px;color:var(--pb-text3);overflow:hidden;white-space:nowrap}
.pb-topic-pin{display:inline-flex;color:var(--pb-accent)}
.pb-topic-detail{display:flex;flex-direction:column;gap:14px;min-width:0}
.pb-topic-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:2px 2px 0}
.pb-topic-headmain{min-width:0}
.pb-topic-title{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0;font-size:19px;font-weight:640;line-height:1.3;letter-spacing:-.01em}
.pb-topic-subline{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin-top:5px;font-size:11.5px;color:var(--pb-text3)}
.pb-topic-sep{opacity:.45}
.pb-topic-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.pb-topic-meta{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:14px;align-items:stretch}
.pb-topic-block{display:flex;flex-direction:column;gap:12px;min-width:0}
.pb-topic-label{font-size:11px;letter-spacing:.05em;color:var(--pb-text3);text-transform:uppercase;margin-bottom:3px}
.pb-topic-text{font-size:12.5px;line-height:1.7;color:var(--pb-text2);white-space:pre-wrap;overflow-wrap:anywhere}
.pb-topic-folder{display:flex;align-items:center;gap:6px;min-width:0;font-size:11.5px;color:var(--pb-text3)}
.pb-topic-folder code{font-family:ui-monospace,Consolas,monospace;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pb-topic-figs{display:flex;align-items:flex-end;gap:18px;flex-wrap:wrap;margin-bottom:9px}
.pb-topic-figs>div{display:flex;flex-direction:column;font-size:10.5px;color:var(--pb-text3)}
.pb-topic-figs b{font-size:20px;font-weight:650;line-height:1.25;color:var(--pb-text);font-variant-numeric:tabular-nums}
.pb-topic-tasklist{display:flex;flex-direction:column;gap:1px;max-height:266px;overflow:auto}
.pb-topic-link{display:inline-flex;align-items:center;gap:4px;border:0;background:none;padding:0;color:var(--pb-accent-ink);font-size:11.5px;cursor:pointer}
.pb-topic-link:hover{text-decoration:underline}
.pb-topic-files{display:grid;grid-template-columns:repeat(auto-fill,minmax(196px,1fr));gap:6px;max-height:168px;overflow:auto;padding:10px 12px;border-bottom:.5px solid var(--pb-line);background:var(--dsw-alias-bg-layer-1)}
.pb-topic-filesloading,.pb-topic-filesempty{display:flex;flex-direction:column;justify-content:center;align-items:center;gap:4px;min-height:96px;font-size:11.5px;color:var(--pb-text3)}
.pb-topic-file{display:flex;flex-direction:column;gap:2px;min-width:0;padding:6px 8px;border:.5px solid var(--pb-line);border-radius:9px;background:var(--pb-card);color:var(--pb-text);text-align:left;cursor:pointer}
.pb-topic-file:hover{background:var(--pb-hover)}
.pb-topic-file.active{border-color:var(--pb-accent);background:var(--pb-accent-soft);color:var(--pb-accent-ink)}
.pb-topic-filepath{display:flex;align-items:center;gap:5px;min-width:0;font-size:11.5px;line-height:1.4}
.pb-topic-filepath>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:ui-monospace,Consolas,monospace}
.pb-topic-filetime{font-size:10px;color:var(--pb-text3);padding-left:16px}
.pb-topic-problem{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:10px 12px 0;font-size:11.5px;overflow-wrap:anywhere}
.pb-topic-problembtn{margin-left:auto}
.pb-topic-newfile{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-bottom:.5px solid var(--pb-line);background:var(--dsw-alias-bg-layer-1)}
.pb-topic-newfile-actions{display:flex;justify-content:flex-end;gap:6px;flex-wrap:wrap}
.pb-topic-editor{min-width:0;padding:12px;display:flex;flex-direction:column;gap:10px}
.pb-topic-conflict{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.pb-topic-mdwrap{min-width:0}
.pb-topic-mdwrap .pb-md-text{min-height:520px}
.pb-topic-mdwrap .pb-md-preview{min-height:520px}
.pb-topic-mdfoot{display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-width:0}
.pb-topic-mdfoot code{font-family:ui-monospace,Consolas,monospace;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pb-topic-append{padding:0 12px 12px;display:flex;flex-direction:column;gap:6px}
.pb-topic-appendbox{display:flex;flex-direction:column;gap:6px;padding-top:4px}
@media (max-width:1100px){
  .pb-topic-ws{grid-template-columns:minmax(0,1fr)}
  .pb-topic-panel{max-height:320px}
  .pb-topic-meta{grid-template-columns:minmax(0,1fr)}
  .pb-topic-actions{justify-content:flex-start}
}
`;
