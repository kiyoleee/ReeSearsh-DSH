export const CSS = String.raw`
.zr-root {
  --zr-bg: var(--dsw-alias-bg-base, #ffffff);
  --zr-layer: var(--dsw-alias-bg-layer-1, #f7f8fa);
  --zr-layer-2: var(--dsw-alias-bg-layer-2, #ffffff);
  --zr-border: var(--dsw-alias-border-l3, #e5e7eb);
  --zr-border-soft: var(--dsw-alias-border-l2, #eef0f3);
  --zr-text: var(--dsw-alias-label-primary, #1f2430);
  --zr-muted: var(--dsw-alias-label-secondary, #667085);
  --zr-faint: var(--dsw-alias-label-tertiary, #98a2b3);
  --zr-hover: var(--dsw-alias-interactive-bg-hover, rgba(15, 23, 42, .055));
  --zr-active: var(--dsw-alias-interactive-bg-active, rgba(47, 95, 227, .1));
  --zr-brand: var(--dsw-alias-brand-primary, #2f5fe3);
  --zr-brand-soft: color-mix(in srgb, var(--zr-brand) 10%, transparent);
  --zr-danger: var(--dsw-alias-label-danger, #d92d20);
  --zr-radius: var(--dsw-radius-m, 10px);
  --zr-shadow: 0 10px 30px rgba(15, 23, 42, .12);
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  color: var(--zr-text);
  background: var(--zr-bg);
  font-size: 13px;
  line-height: 1.5;
  container-type: inline-size;
}
body[data-ds-dark-theme] .zr-root {
  --zr-shadow: 0 12px 32px rgba(0, 0, 0, .45);
}
.zr-root *, .zr-root *::before, .zr-root *::after { box-sizing: border-box; }
.zr-root button, .zr-root input, .zr-root textarea, .zr-root select { font: inherit; color: inherit; }
.zr-root button { cursor: pointer; }
.zr-root ::-webkit-scrollbar { width: 9px; height: 9px; }
.zr-root ::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--zr-faint) 40%, transparent);
  border-radius: 99px;
  border: 2px solid transparent;
  background-clip: content-box;
}
.zr-root ::-webkit-scrollbar-thumb:hover { background-color: color-mix(in srgb, var(--zr-faint) 65%, transparent); }

/* Common controls */
.zr-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 28px;
  padding: 4px 9px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--zr-muted);
  white-space: nowrap;
  transition: background .12s ease, color .12s ease, border-color .12s ease;
}
.zr-btn:hover:not(:disabled) { background: var(--zr-hover); color: var(--zr-text); }
.zr-btn:focus-visible { outline: 2px solid var(--zr-brand); outline-offset: 1px; }
.zr-btn:disabled { opacity: .45; cursor: default; }
.zr-btn.primary {
  background: var(--zr-brand);
  border-color: var(--zr-brand);
  color: #fff;
}
.zr-btn.primary:hover:not(:disabled) { background: color-mix(in srgb, var(--zr-brand) 88%, #000); color: #fff; }
.zr-btn.soft { background: var(--zr-brand-soft); color: var(--zr-brand); }
.zr-btn.outline { border-color: var(--zr-border); background: var(--zr-layer-2); color: var(--zr-text); }
.zr-btn.danger:hover:not(:disabled) { background: color-mix(in srgb, var(--zr-danger) 10%, transparent); color: var(--zr-danger); }
.zr-btn.icon { width: 28px; min-width: 28px; padding: 0; }
.zr-btn.small { min-height: 24px; padding: 2px 7px; font-size: 11.5px; border-radius: 7px; }
.zr-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 20px;
  padding: 0 7px;
  border-radius: 6px;
  background: var(--zr-hover);
  color: var(--zr-muted);
  font-size: 10.5px;
  white-space: nowrap;
}
.zr-chip.brand { background: var(--zr-brand-soft); color: var(--zr-brand); }
.zr-chip.warn { background: color-mix(in srgb, #f79009 12%, transparent); color: #b54708; }
.zr-input {
  width: 100%;
  min-height: 30px;
  padding: 5px 9px;
  border: 1px solid var(--zr-border);
  border-radius: 8px;
  background: var(--zr-layer-2);
  outline: none;
  transition: border-color .12s ease, box-shadow .12s ease;
}
.zr-input::placeholder, .zr-textarea::placeholder { color: var(--zr-faint); }
.zr-input:focus, .zr-textarea:focus { border-color: var(--zr-brand); box-shadow: 0 0 0 3px var(--zr-brand-soft); }
.zr-textarea {
  width: 100%;
  min-height: 68px;
  padding: 8px 9px;
  border: 1px solid var(--zr-border);
  border-radius: 8px;
  background: var(--zr-layer-2);
  outline: none;
  resize: vertical;
}
.zr-select {
  min-height: 28px;
  padding: 3px 8px;
  border: 1px solid var(--zr-border);
  border-radius: 7px;
  background: var(--zr-layer-2);
  color: var(--zr-text);
  outline: none;
}
.zr-muted { color: var(--zr-muted); }
.zr-faint { color: var(--zr-faint); }
.zr-small { font-size: 11.5px; }
.zr-mono { font-family: var(--dsw-font-mono, ui-monospace, SFMono-Regular, Consolas, monospace); }
.zr-spin { animation: zr-spin 1s linear infinite; }
@keyframes zr-spin { to { transform: rotate(360deg); } }
@keyframes zr-pulse { 0%, 100% { opacity: .38; } 50% { opacity: .8; } }
.zr-skeleton { background: var(--zr-hover); border-radius: 6px; animation: zr-pulse 1.5s ease-in-out infinite; }

/* Header */
/* Header: one row in both states. With a paper open it shares the row with the
   paper title and actions, so nothing above the document repeats. */
.zr-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 40px;
  padding: 0 8px 0 10px;
  border-bottom: 1px solid var(--zr-border-soft);
  background: var(--zr-bg);
  min-width: 0;
}
.zr-head.compact { flex-basis: 38px; }
.zr-head.compact .zr-paper-title { font-size: 13px; }
.zr-head-actions { display: flex; align-items: center; gap: 1px; flex: none; }
.zr-logo {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  flex: none;
  border-radius: 8px;
  color: #fff;
  background: linear-gradient(145deg, #3f6df0, #2347c4);
  box-shadow: 0 3px 8px rgba(47, 95, 227, .22);
}
.zr-head-title { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
.zr-head-title strong { font-size: 13px; font-weight: 600; letter-spacing: .1px; }
.zr-head-sub { font-size: 10.5px; color: var(--zr-faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.zr-head-spacer { flex: 1; min-width: 8px; }
.zr-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  max-width: 180px;
  padding: 3px 8px;
  border-radius: 99px;
  background: var(--zr-hover);
  color: var(--zr-muted);
  font-size: 10.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* With a paper open the pill collapses to just the connectivity dot. */
.zr-status.icon-only {
  max-width: 18px;
  padding: 3px;
  background: transparent;
  justify-content: center;
}
.zr-dot { width: 6px; height: 6px; border-radius: 50%; flex: none; background: #12b76a; }
.zr-dot.off { background: #f04438; }
.zr-dot.busy { background: #f79009; animation: zr-pulse 1.2s infinite; }

/* Library */
.zr-library { display: flex; flex-direction: column; min-height: 0; flex: 1; }
.zr-lib-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--zr-border-soft);
}
.zr-search { position: relative; flex: 1; min-width: 0; }
.zr-search > svg { position: absolute; left: 9px; top: 50%; transform: translateY(-50%); color: var(--zr-faint); pointer-events: none; }
.zr-search .zr-input { padding-left: 30px; }
.zr-lib-body { display: grid; grid-template-columns: 210px minmax(0, 1fr); min-height: 0; flex: 1; }
.zr-collections {
  border-right: 1px solid var(--zr-border-soft);
  padding: 10px 8px 18px;
  overflow: auto;
  background: color-mix(in srgb, var(--zr-layer) 60%, var(--zr-bg));
}
.zr-side-title {
  padding: 4px 8px 8px;
  color: var(--zr-faint);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: .08em;
  text-transform: uppercase;
}
.zr-collection {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: 28px;
  padding: 4px 7px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--zr-muted);
  text-align: left;
  font-size: 12px;
}
.zr-collection:hover { background: var(--zr-hover); color: var(--zr-text); }
.zr-collection.active { background: var(--zr-brand-soft); color: var(--zr-brand); font-weight: 550; }
.zr-collection-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.zr-collection-count { color: var(--zr-faint); font-size: 10px; font-variant-numeric: tabular-nums; }
.zr-collection.active .zr-collection-count { color: var(--zr-brand); }
.zr-lib-results { min-width: 0; overflow: auto; padding: 10px 12px 24px; }
.zr-lib-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 2px 10px;
  color: var(--zr-faint);
  font-size: 11px;
}
.zr-lib-summary strong { color: var(--zr-text); font-weight: 600; }
.zr-filter-chips { display: flex; gap: 5px; flex-wrap: wrap; }
.zr-filter-chip {
  border: 1px solid var(--zr-border);
  background: transparent;
  color: var(--zr-muted);
  border-radius: 99px;
  padding: 2px 9px;
  font-size: 11px;
}
.zr-filter-chip.active { border-color: var(--zr-brand); color: var(--zr-brand); background: var(--zr-brand-soft); }
.zr-item-list { display: flex; flex-direction: column; gap: 6px; }
.zr-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  padding: 10px 11px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: var(--zr-layer);
  text-align: left;
  transition: background .12s ease, border-color .12s ease, transform .12s ease;
}
.zr-item:hover { background: var(--zr-layer-2); border-color: var(--zr-border); transform: translateY(-1px); }
.zr-item-main { min-width: 0; flex: 1; }
.zr-item-title {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  color: var(--zr-text);
  font-size: 12.5px;
  font-weight: 550;
  line-height: 1.4;
}
.zr-item-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 8px;
  margin-top: 4px;
  color: var(--zr-faint);
  font-size: 10.5px;
}
.zr-item-tags { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 6px; }
.zr-item-tag {
  max-width: 170px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--zr-hover);
  color: var(--zr-muted);
  font-size: 9.5px;
}
.zr-item-side { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; flex: none; }
.zr-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 220px;
  padding: 30px 22px;
  color: var(--zr-muted);
  text-align: center;
}
.zr-empty-icon {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  margin-bottom: 2px;
  border-radius: 12px;
  background: var(--zr-brand-soft);
  color: var(--zr-brand);
}
.zr-empty strong { font-size: 13px; color: var(--zr-text); font-weight: 600; }
.zr-empty p { margin: 0; max-width: 360px; font-size: 11.5px; line-height: 1.65; }
.zr-connect {
  margin: 14px;
  padding: 18px;
  border: 1px solid color-mix(in srgb, #f79009 25%, var(--zr-border));
  border-radius: 12px;
  background: color-mix(in srgb, #f79009 6%, var(--zr-bg));
}
.zr-connect h3 { margin: 0 0 6px; font-size: 13px; }
.zr-connect p { margin: 0 0 10px; color: var(--zr-muted); font-size: 12px; line-height: 1.7; }
.zr-codebox {
  padding: 8px 10px;
  border-radius: 7px;
  background: var(--zr-layer);
  border: 1px solid var(--zr-border-soft);
  font-size: 11px;
  color: var(--zr-muted);
  word-break: break-all;
}

/* Paper */
.zr-paper { display: flex; flex-direction: column; flex: 1; min-height: 0; }
/* Only rendered while the reader expands the details; the title row itself
   lives in the shared header above. */
.zr-paper-head {
  flex: none;
  padding: 6px 12px 7px 12px;
  border-bottom: 1px solid var(--zr-border-soft);
  background: color-mix(in srgb, var(--zr-layer) 55%, var(--zr-bg));
}
.zr-paper-head-row { display: flex; align-items: center; gap: 8px; }
.zr-paper-title {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 13px;
  line-height: 1.35;
  font-weight: 600;
  letter-spacing: -.005em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.zr-paper-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 5px; }
.zr-paper-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 8px;
  color: var(--zr-faint);
  font-size: 10.5px;
  align-items: center;
}
.zr-paper-meta a { color: var(--zr-brand); text-decoration: none; }
.zr-paper-actions { display: flex; align-items: center; gap: 1px; flex: none; }
.zr-flip { transform: rotate(-90deg); }
.zr-tabs {
  display: flex;
  align-items: center;
  gap: 1px;
  padding: 0 8px;
  border-bottom: 1px solid var(--zr-border-soft);
  overflow-x: auto;
  scrollbar-width: none;
  flex: none;
}
.zr-tabs::-webkit-scrollbar { display: none; }
.zr-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 7px 8px 8px;
  border: 0;
  background: transparent;
  color: var(--zr-muted);
  font-size: 11.5px;
  white-space: nowrap;
  border-radius: 7px 7px 0 0;
}
.zr-tab:hover { background: var(--zr-hover); color: var(--zr-text); }
.zr-tab.active { color: var(--zr-brand); font-weight: 600; }
.zr-tab.active::after {
  content: "";
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: -1px;
  height: 2px;
  border-radius: 2px;
  background: var(--zr-brand);
}
.zr-tab-badge {
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 99px;
  background: var(--zr-brand-soft);
  color: var(--zr-brand);
  font-size: 9.5px;
  display: grid;
  place-items: center;
}
.zr-paper-body { display: flex; flex: 1; min-height: 0; position: relative; }
.zr-doc-pane { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; background: #eef0f4; }
body[data-ds-dark-theme] .zr-doc-pane { background: #17181b; }
.zr-insight {
  position: relative;
  width: 355px;
  flex: none;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--zr-border-soft);
  background: var(--zr-bg);
  overflow: hidden;
}
/* A grab strip on the panel's left edge; it overhangs slightly so it is easy
   to hit without stealing clicks from the panel content. */
.zr-split-handle {
  position: absolute;
  left: -3px;
  top: 0;
  bottom: 0;
  width: 6px;
  z-index: 5;
  cursor: col-resize;
  background: transparent;
  transition: background .12s ease;
}
.zr-split-handle:hover, .zr-split-handle:active {
  background: color-mix(in srgb, var(--zr-brand) 45%, transparent);
}
.zr-insight-body { flex: 1; overflow: auto; padding: 12px 13px 30px; }
/* The analysis tab manages its own scrolling so the composer stays pinned. */
.zr-insight-body.no-scroll {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 12px 13px 10px;
}
.zr-insight-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 12px;
  border-bottom: 1px solid var(--zr-border-soft);
  min-height: 39px;
}
.zr-insight-title { font-size: 12px; font-weight: 600; }
.zr-insight-actions { margin-left: auto; display: flex; gap: 2px; }
.zr-section { margin-bottom: 16px; }
.zr-section:last-child { margin-bottom: 0; }
.zr-section-title {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 0 0 7px;
  color: var(--zr-faint);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: .07em;
  text-transform: uppercase;
}
.zr-hint {
  display: flex;
  gap: 7px;
  padding: 8px 9px;
  border: 1px solid var(--zr-border-soft);
  border-radius: 8px;
  background: var(--zr-layer);
  color: var(--zr-muted);
  font-size: 10.8px;
  line-height: 1.6;
}
.zr-hint svg { flex: none; margin-top: 1px; color: var(--zr-faint); }

/* PDF */
.zr-pdf { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.zr-pdf-bar {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 38px;
  padding: 0 8px;
  border-bottom: 1px solid rgba(0,0,0,.07);
  background: color-mix(in srgb, var(--zr-bg) 94%, transparent);
  backdrop-filter: blur(8px);
  color: var(--zr-muted);
  font-size: 11px;
}
body[data-ds-dark-theme] .zr-pdf-bar { border-bottom-color: rgba(255,255,255,.07); }
.zr-pdf-bar .zr-btn { min-height: 24px; }
.zr-page-input {
  width: 38px;
  height: 24px;
  padding: 1px 4px;
  border: 1px solid var(--zr-border);
  border-radius: 6px;
  background: var(--zr-layer-2);
  text-align: center;
  font-size: 11px;
  outline: none;
}
.zr-zoom-label { min-width: 38px; text-align: center; font-variant-numeric: tabular-nums; }
.zr-pdf-scroll {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 18px 20px 36px;
  scroll-behavior: smooth;
}
.zr-pdf-pages { display: flex; flex-direction: column; align-items: center; gap: 14px; min-height: 100%; }
.zr-pdf-page {
  position: relative;
  flex: none;
  background: #fff;
  box-shadow: 0 1px 3px rgba(15, 23, 42, .14), 0 12px 34px rgba(15, 23, 42, .1);
  border-radius: 2px;
  overflow: hidden;
}
.zr-pdf-page canvas { display: block; width: 100%; height: 100%; }
.zr-pdf-placeholder {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: #c6cad2;
  background: #fff;
  font-size: 11px;
}
body[data-ds-dark-theme] .zr-pdf-page { box-shadow: 0 1px 4px rgba(0,0,0,.5), 0 14px 40px rgba(0,0,0,.35); }
.zr-textLayer {
  position: absolute;
  inset: 0;
  overflow: clip;
  opacity: 1;
  line-height: 1;
  text-align: initial;
  text-size-adjust: none;
  forced-color-adjust: none;
  transform-origin: 0 0;
  z-index: 2;
  caret-color: CanvasText;
}
.zr-textLayer :is(span, br) {
  color: transparent;
  position: absolute;
  white-space: pre;
  cursor: text;
  transform-origin: 0% 0%;
}
.zr-textLayer ::selection { background: rgba(47, 95, 227, .26); }
.zr-anno-layer { position: absolute; inset: 0; z-index: 3; pointer-events: none; }
.zr-anno {
  position: absolute;
  border-radius: 2px;
  pointer-events: auto;
  cursor: pointer;
  transition: box-shadow .12s ease, filter .12s ease;
}
.zr-anno:hover { box-shadow: 0 0 0 1.5px rgba(47,95,227,.55); filter: saturate(1.15); }
.zr-anno.zotero { opacity: .78; }
.zr-anno.note::after {
  content: "";
  position: absolute;
  right: -3px;
  top: -3px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #2f5fe3;
  box-shadow: 0 0 0 1.5px #fff;
}
.zr-sel-toolbar {
  position: fixed;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 5px;
  border: 1px solid var(--zr-border);
  border-radius: 9px;
  background: var(--zr-layer-2);
  box-shadow: var(--zr-shadow);
  transform: translate(-50%, -100%);
  animation: zr-pop .12s ease-out;
}
@keyframes zr-pop { from { opacity: 0; transform: translate(-50%, -94%) scale(.97); } }
.zr-color {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1.5px solid rgba(0,0,0,.12);
  padding: 0;
  cursor: pointer;
}
.zr-color:hover { transform: scale(1.12); }
.zr-toolbar-divider { width: 1px; height: 18px; background: var(--zr-border); margin: 0 2px; }
.zr-note-editor { display: flex; flex-direction: column; gap: 6px; width: 250px; padding: 4px; }
.zr-note-editor .zr-textarea { min-height: 60px; }
.zr-note-editor-row { display: flex; align-items: center; justify-content: flex-end; gap: 4px; }
.zr-anno-pop {
  position: fixed;
  z-index: 41;
  width: 280px;
  padding: 10px;
  border: 1px solid var(--zr-border);
  border-radius: 10px;
  background: var(--zr-layer-2);
  box-shadow: var(--zr-shadow);
}

/* Selection translation popover */
.zr-translate-pop {
  position: fixed;
  z-index: 42;
  width: 320px;
  max-width: calc(100vw - 16px);
  padding: 10px;
  border: 1px solid var(--zr-border);
  border-radius: 10px;
  background: var(--zr-layer-2);
  box-shadow: var(--zr-shadow);
  animation: zr-pop .12s ease-out;
}
.zr-translate-head {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 6px;
  color: var(--zr-brand);
}
.zr-translate-title {
  color: var(--zr-text);
  font-size: 11.5px;
  font-weight: 600;
}
.zr-translate-quote {
  max-height: 70px;
  overflow: auto;
  margin-bottom: 7px;
  padding-left: 7px;
  border-left: 2px solid var(--zr-brand);
  color: var(--zr-muted);
  font-size: 10.5px;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
}
.zr-translate-body {
  max-height: 240px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.65;
}
.zr-translate-text { white-space: pre-wrap; color: var(--zr-text); }
.zr-translate-actions {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
  margin-top: 8px;
  padding-top: 7px;
  border-top: 1px solid var(--zr-border-soft);
}
.zr-anno-pop-quote {
  max-height: 92px;
  overflow: auto;
  margin-bottom: 7px;
  padding-left: 7px;
  border-left: 2px solid var(--zr-border);
  color: var(--zr-muted);
  font-size: 11px;
  line-height: 1.55;
}
.zr-anno-pop-note { color: var(--zr-text); font-size: 12px; line-height: 1.6; white-space: pre-wrap; }
.zr-anno-pop-meta { display: flex; align-items: center; gap: 5px; margin-top: 7px; color: var(--zr-faint); font-size: 10px; }
.zr-anno-pop-actions { display: flex; gap: 4px; justify-content: flex-end; margin-top: 7px; }
.zr-pdf-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 100%;
  color: var(--zr-muted);
  font-size: 12px;
}
.zr-pdf-error {
  max-width: 420px;
  margin: auto;
  padding: 20px;
  text-align: center;
  color: var(--zr-muted);
}
.zr-pdf-error h3 { color: var(--zr-text); font-size: 13px; margin: 8px 0 5px; }
.zr-pdf-error p { margin: 0 0 12px; font-size: 11.5px; line-height: 1.6; }

/* AI / panels */
.zr-task-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; }
.zr-task-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 8px;
  border: 1px solid var(--zr-border);
  border-radius: 8px;
  background: var(--zr-layer-2);
  color: var(--zr-muted);
  font-size: 11.5px;
  text-align: left;
}
.zr-task-btn:hover { border-color: color-mix(in srgb, var(--zr-brand) 40%, var(--zr-border)); color: var(--zr-text); }
.zr-task-btn.active { border-color: var(--zr-brand); background: var(--zr-brand-soft); color: var(--zr-brand); font-weight: 550; }
.zr-task-btn svg { flex: none; }
.zr-analysis-toolbar {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}
.zr-analysis-toolbar .zr-select { max-width: 170px; font-size: 10.5px; }
/* Analysis: the answer scrolls inside its own pane so the task picker and the
   follow-up composer never scroll away with the generated text. */
.zr-analysis {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.zr-analysis-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding-bottom: 4px;
}
.zr-analysis-body {
  min-height: 90px;
  border-radius: 9px;
  font-size: 12.2px;
  line-height: 1.68;
}
.zr-analysis-body .streaming { opacity: .96; }
.zr-stream-cursor {
  display: inline-block;
  width: 5px;
  height: 13px;
  margin-left: 2px;
  vertical-align: -2px;
  background: var(--zr-brand);
  animation: zr-blink 1s steps(2) infinite;
}
@keyframes zr-blink { 50% { opacity: 0; } }
.zr-analysis-empty {
  padding: 18px 12px;
  border: 1px dashed var(--zr-border);
  border-radius: 9px;
  color: var(--zr-faint);
  font-size: 11.5px;
  line-height: 1.65;
  text-align: center;
}
.zr-error-box {
  display: flex;
  gap: 7px;
  padding: 8px 9px;
  margin: 8px 0;
  border: 1px solid color-mix(in srgb, var(--zr-danger) 30%, var(--zr-border));
  border-radius: 8px;
  background: color-mix(in srgb, var(--zr-danger) 6%, transparent);
  color: var(--zr-danger);
  font-size: 11px;
  line-height: 1.55;
}
.zr-error-box svg { flex: none; margin-top: 1px; }
.zr-ask {
  flex: none;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--zr-border-soft);
  background: var(--zr-bg);
}
.zr-ask-row { display: flex; gap: 5px; align-items: flex-end; }
.zr-ask-row .zr-textarea { min-height: 54px; flex: 1; font-size: 11.5px; }
.zr-author { display: flex; gap: 8px; padding: 7px 0; border-bottom: 1px solid var(--zr-border-soft); }
.zr-author:last-child { border-bottom: 0; }
.zr-avatar {
  display: grid;
  place-items: center;
  width: 25px;
  height: 25px;
  flex: none;
  border-radius: 50%;
  background: var(--zr-brand-soft);
  color: var(--zr-brand);
  font-size: 10px;
  font-weight: 700;
}
.zr-author-name { font-size: 11.8px; font-weight: 550; }
.zr-author-aff { margin-top: 1px; color: var(--zr-faint); font-size: 10.5px; line-height: 1.5; }
.zr-work-card {
  display: block;
  padding: 8px 9px;
  margin-bottom: 6px;
  border: 1px solid var(--zr-border-soft);
  border-radius: 8px;
  background: var(--zr-layer);
  text-decoration: none;
  color: inherit;
}
.zr-work-card:hover { border-color: var(--zr-border); background: var(--zr-layer-2); }
.zr-work-title { font-size: 11.5px; font-weight: 550; line-height: 1.45; color: var(--zr-text); }
.zr-work-meta { display: flex; gap: 6px; margin-top: 2px; color: var(--zr-faint); font-size: 10px; }
.zr-work-abstract {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  margin-top: 4px;
  color: var(--zr-muted);
  font-size: 10.5px;
  line-height: 1.55;
}
.zr-repo {
  display: flex;
  gap: 8px;
  padding: 8px 9px;
  margin-bottom: 5px;
  border: 1px solid var(--zr-border-soft);
  border-radius: 8px;
  text-decoration: none;
  color: inherit;
}
.zr-repo:hover { border-color: var(--zr-border); background: var(--zr-hover); }
.zr-repo-icon { color: var(--zr-muted); flex: none; margin-top: 1px; }
.zr-repo-name { font-size: 11.5px; font-weight: 600; }
.zr-repo-desc { margin-top: 1px; color: var(--zr-muted); font-size: 10.5px; line-height: 1.5; }
.zr-repo-meta { margin-top: 3px; color: var(--zr-faint); font-size: 10px; }
.zr-terms-toolbar { display: flex; align-items: center; gap: 5px; margin-bottom: 8px; }
.zr-term-card {
  margin-bottom: 6px;
  border: 1px solid var(--zr-border-soft);
  border-radius: 9px;
  background: var(--zr-layer);
  overflow: hidden;
}
.zr-term-card:hover { border-color: var(--zr-border); }
.zr-term-main {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  width: 100%;
  padding: 8px 9px 4px;
  border: 0;
  background: transparent;
  text-align: left;
  color: inherit;
}
.zr-term-main:hover { background: var(--zr-layer-2); }

/* Flowchart */
.zr-flow {
  --zr-flow-start-fill: color-mix(in srgb, var(--zr-brand) 14%, transparent);
  --zr-flow-start-stroke: color-mix(in srgb, var(--zr-brand) 55%, transparent);
  --zr-flow-process-fill: var(--zr-layer);
  --zr-flow-process-stroke: var(--zr-border);
  --zr-flow-decision-fill: color-mix(in srgb, #f79009 14%, transparent);
  --zr-flow-decision-stroke: color-mix(in srgb, #f79009 62%, transparent);
  --zr-flow-io-fill: color-mix(in srgb, #12b76a 12%, transparent);
  --zr-flow-io-stroke: color-mix(in srgb, #12b76a 55%, transparent);
  --zr-flow-edge: color-mix(in srgb, var(--zr-faint) 85%, transparent);
  margin-bottom: 12px;
  padding: 10px;
  border: 1px solid var(--zr-border-soft);
  border-radius: 10px;
  background: var(--zr-layer-2);
}
.zr-flow-title {
  margin-bottom: 8px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--zr-text);
}
.zr-flow-canvas {
  overflow-x: auto;
  display: flex;
  justify-content: center;
}
.zr-flow-canvas svg { max-width: 100%; height: auto; }
.zr-flow-label {
  fill: var(--zr-text);
  font-size: 10.5px;
  text-anchor: middle;
  dominant-baseline: middle;
  pointer-events: none;
}
.zr-flow-edge-label {
  fill: var(--zr-faint);
  font-size: 9px;
  text-anchor: middle;
}
.zr-flow-node:hover path { filter: brightness(1.06); }
.zr-flow-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 7px;
  color: var(--zr-faint);
  font-size: 9.5px;
}
.zr-flow-legend-item { display: inline-flex; align-items: center; gap: 4px; }
.zr-flow-swatch {
  width: 9px;
  height: 9px;
  border-radius: 2px;
  border: 1px solid;
}
.zr-term-abbr {
  min-width: 38px;
  padding: 1px 5px;
  height: 19px;
  border-radius: 5px;
  background: var(--zr-brand-soft);
  color: var(--zr-brand);
  font-size: 10px;
  font-weight: 700;
  text-align: center;
}
.zr-term-name { font-size: 11.5px; font-weight: 600; }
.zr-term-def { margin-top: 2px; color: var(--zr-muted); font-size: 10.5px; line-height: 1.5; }
.zr-notes-toolbar { display: flex; align-items: center; gap: 5px; margin-bottom: 8px; }
.zr-note-card {
  padding: 9px 10px;
  margin-bottom: 6px;
  border: 1px solid var(--zr-border-soft);
  border-radius: 9px;
  background: var(--zr-layer);
}
.zr-note-card.zotero { border-style: dashed; background: transparent; }
.zr-note-quote {
  padding-left: 7px;
  border-left: 3px solid var(--zr-brand);
  color: var(--zr-muted);
  font-size: 11px;
  line-height: 1.55;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.zr-note-text { margin-top: 5px; color: var(--zr-text); font-size: 11.5px; line-height: 1.55; white-space: pre-wrap; }
.zr-note-meta { display: flex; align-items: center; gap: 5px; margin-top: 6px; color: var(--zr-faint); font-size: 10px; }
.zr-note-actions { margin-left: auto; display: flex; gap: 2px; }
.zr-note-new { margin-bottom: 10px; padding: 9px; border: 1px solid var(--zr-border); border-radius: 9px; background: var(--zr-layer-2); }
.zr-note-new-row { display: flex; align-items: center; justify-content: flex-end; gap: 5px; margin-top: 5px; }
.zr-bib {
  max-height: 240px;
  overflow: auto;
  padding: 8px 9px;
  border: 1px solid var(--zr-border-soft);
  border-radius: 8px;
  background: var(--zr-layer);
  color: var(--zr-muted);
  font-size: 10.5px;
  line-height: 1.55;
}
.zr-bib div { padding: 4px 0; border-bottom: 1px solid var(--zr-border-soft); }
.zr-bib div:last-child { border-bottom: 0; }

/* Markdown */
.zr-markdown { overflow-wrap: anywhere; }
.zr-markdown > :first-child { margin-top: 0; }
.zr-markdown > :last-child { margin-bottom: 0; }
.zr-md-h { margin: 13px 0 5px; line-height: 1.4; font-weight: 650; color: var(--zr-text); }
.zr-md-h1 { font-size: 15px; }
.zr-md-h2 { font-size: 13.5px; }
.zr-md-h3 { font-size: 12.5px; }
.zr-md-h4, .zr-md-h5, .zr-md-h6 { font-size: 12px; }
.zr-md-p { margin: 0 0 8px; }
.zr-md-list { margin: 2px 0 8px; padding-left: 19px; }
.zr-md-list li { margin: 2px 0; }
.zr-md-quote {
  margin: 6px 0 9px;
  padding: 6px 9px;
  border-left: 3px solid var(--zr-border);
  background: var(--zr-layer);
  border-radius: 0 6px 6px 0;
  color: var(--zr-muted);
}
.zr-md-pre {
  position: relative;
  margin: 7px 0 9px;
  padding: 9px 10px;
  overflow: auto;
  border-radius: 8px;
  background: #15171c;
  color: #d8dee9;
  font-size: 10.8px;
  line-height: 1.55;
}
.zr-md-pre code { font-family: var(--dsw-font-mono, ui-monospace, Consolas, monospace); white-space: pre; }
.zr-md-lang {
  display: block;
  margin-bottom: 4px;
  color: #8b93a3;
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: .07em;
}
.zr-md-code {
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--zr-hover);
  font-family: var(--dsw-font-mono, ui-monospace, Consolas, monospace);
  font-size: .92em;
}
.zr-md-table-wrap { margin: 7px 0 10px; overflow-x: auto; border: 1px solid var(--zr-border-soft); border-radius: 7px; }
.zr-md-table { width: 100%; border-collapse: collapse; font-size: 10.8px; line-height: 1.45; }
.zr-md-table th { background: var(--zr-layer); color: var(--zr-text); font-weight: 600; text-align: left; }
.zr-md-table th, .zr-md-table td { padding: 5px 7px; border-bottom: 1px solid var(--zr-border-soft); vertical-align: top; }
.zr-md-table tr:last-child td { border-bottom: 0; }
.zr-md-hr { border: 0; border-top: 1px solid var(--zr-border-soft); margin: 10px 0; }
.zr-markdown a { color: var(--zr-brand); text-decoration: none; }
.zr-markdown a:hover { text-decoration: underline; }

/* Archive */
.zr-archive-toolbar { display: flex; align-items: center; gap: 5px; margin-bottom: 8px; }
.zr-archive-card {
  margin-bottom: 6px;
  border: 1px solid var(--zr-border-soft);
  border-radius: 9px;
  background: var(--zr-layer);
  overflow: hidden;
}
.zr-archive-card:hover { border-color: var(--zr-border); }
.zr-archive-main {
  display: block;
  width: 100%;
  padding: 8px 9px;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
}
.zr-archive-main:hover { background: var(--zr-layer-2); }
.zr-archive-title { display: flex; align-items: center; gap: 5px; }
.zr-archive-kind { font-size: 11.8px; font-weight: 600; }
.zr-archive-meta { margin-top: 2px; color: var(--zr-faint); font-size: 10px; }
.zr-archive-preview {
  margin-top: 4px;
  color: var(--zr-muted);
  font-size: 10.5px;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.zr-archive-body {
  padding: 0 9px 9px;
  border-top: 1px solid var(--zr-border-soft);
}
.zr-archive-body > .zr-markdown {
  max-height: 300px;
  overflow: auto;
  margin: 8px 0;
  padding: 8px 9px;
  border-radius: 8px;
  background: var(--zr-layer-2);
  font-size: 11.5px;
  line-height: 1.6;
}
.zr-archive-actions {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
  flex-wrap: wrap;
}

@container (max-width: 760px) {
  .zr-lib-body { grid-template-columns: 160px minmax(0, 1fr); }
  .zr-insight { width: 320px; }
}
@container (max-width: 620px) {
  .zr-lib-body { grid-template-columns: 1fr; }
  .zr-collections {
    display: flex;
    gap: 4px;
    overflow-x: auto;
    border-right: 0;
    border-bottom: 1px solid var(--zr-border-soft);
    padding: 6px 8px;
  }
  .zr-collections .zr-side-title { display: none; }
  .zr-collection { width: auto; flex: none; border: 1px solid var(--zr-border); }
  .zr-collection-name { max-width: 140px; }
  .zr-paper-body.narrow-split .zr-doc-pane { display: none; }
  .zr-insight { width: 100%; border-left: 0; }
  .zr-paper-body .zr-doc-pane { display: flex; }
  .zr-paper-body.show-insight .zr-doc-pane { display: none; }
}
`;
