/** Settings-page styles. */
export const css = `
.pb-settings{display:flex;flex-direction:column;gap:16px;max-width:1000px;min-width:0}
.pb-settings-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 22px}
.pb-settings-grid .pb-field{margin-bottom:10px}
.pb-settings-saving{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:var(--pb-text3)}
.pb-setting-block{display:flex;flex-direction:column;gap:6px;padding-top:12px;margin-top:12px;border-top:.5px solid var(--pb-line)}
.pb-setting-block:first-child{padding-top:0;margin-top:0;border-top:0}
.pb-setting-block-title{font-size:12.5px;font-weight:620}
.pb-settings-path{display:flex;align-items:center;gap:8px;padding:9px 11px;border:.5px dashed var(--pb-line-strong);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--pb-text2);font-size:12px;min-width:0}
.pb-settings-path code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11.5px;overflow-wrap:anywhere}
.pb-settings-current{font-size:11.5px;color:var(--pb-text3)}
.pb-settings-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.pb-settings-actions .pb-input{flex:1;min-width:220px}
.pb-status-legend{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-bottom:12px}
.pb-status-legend-item{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border:.5px solid var(--pb-line);border-radius:11px;background:var(--dsw-alias-bg-layer-1)}
.pb-status-legend-head{display:flex;align-items:center;gap:7px}
.pb-status-legend-item p{margin:0;font-size:11.5px;line-height:1.6;color:var(--pb-text2)}
.pb-backup-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.pb-file-input{display:none}
.pb-about-rows{display:flex;flex-direction:column;gap:8px}
.pb-about-row{display:grid;grid-template-columns:104px minmax(0,1fr);gap:10px;align-items:baseline;font-size:12.5px}
.pb-about-row>span{font-size:11.5px;color:var(--pb-text3)}
.pb-about-code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11.5px;overflow-wrap:anywhere}
.pb-about-text{margin:14px 0 0;font-size:12.5px;line-height:1.7;color:var(--pb-text2)}
@media (max-width:1100px){
  .pb-settings-grid{grid-template-columns:minmax(0,1fr)}
}
`;