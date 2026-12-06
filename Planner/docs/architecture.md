# Planner (Planbook) architecture contract — v2

Read this before editing anything under `src/`. It is the single source of truth for
the data model, HTTP API, client module layout, CSS classes and i18n keys.

## 0. Hard rules

- The package is `@local/dsh-planner`, a DSH bundle: Host half `index.js`, browser half
  `client.js` (built from `src/client/entry.jsx` by `node tools/build.mjs`).
- Never fabricate work. Daily logs exist only when the user creates them; weekly/monthly
  reviews are assembled from recorded facts and must mark missing records explicitly.
- Plan vs. execution are separate layers: a routine rule is not a task record; every
  dated occurrence keeps its own status and note forever.
- No new runtime dependencies. React comes from the browser module table
  (`--external:react`). Only the host half imports Node built-ins.
- Host writes are atomic (`tmp` + rename). Corrupt state is preserved, never silently lost.
- All user-visible text goes through the client locale service (`t('key')`). Chinese is the
  primary language; keep English complete.
- Keep the host theme: surfaces/text/borders use `--dsw-alias-*` tokens. The violet accent
  (`--pb-accent*`) is intentional and may not replace host tokens.
- Do not edit `client.js` by hand; do not commit `.build/`.

## 1. Platform integration

- `index.js`: `export const name = 'planner'; export const inject = ['connection'];`
  registers `/api/planner/*` through `ctx.connection.fetch.register` and a
  `/planner/health` route through `webServer`.
- `src/client/entry.jsx` registers:
  - `main` keyed slot, key `planbook` → `PlanbookPage`
  - `sidebar.panellist` list entry, id `planbook`, order 40, label `panel.title`
  - locale namespace `planbook`, an owned `<style>` element (cleanup on dispose).
- Current slot contract (verified from the client-runner registry):
  - `main` is keyed by sidebar entry id; it has no Session binding.
  - `sidebar.panellist` entries receive `{ size, active }` and render the icon.

## 2. Persisted state (one JSON document)

`state.json` under `%DSH_HOME%/planner` (configurable). Version 3; v1/v2 documents are
migrated on load (see `store.js#migrate`).

```js
{
  version: 2,
  topics: [{
    id, name, color, folder,
    status: 'planning'|'active'|'paused'|'done'|'archived',
    priority: 1|2|3,               // 1 = highest
    description, goal, startDate,  // startDate = YYYY-MM-DD
    focus: boolean, focusOrder: number,   // 当前重点课题 (pin)
    createdAt, updatedAt,
  }],
  routines: [{
    id, title, topicId|null, description, note,
    time|null, durationMinutes|null, priority: 0|1|2|3,
    active: boolean, deletedAt|null,
    recurrence: { kind: 'daily'|'weekly'|'monthly'|'interval', weekdays:[1..7], dayOfMonth:1..31, everyDays:1..365 },
    start, end|null, priority,
    createdAt, updatedAt,
  }],
  tasks: [{                        // one-off task for exactly one date
    id, title, date, time|null, durationMinutes|null,
    topicId|null, priority: 0|1|2|3, description,
    status: 'todo'|'doing'|'done'|'missed'|'canceled',
    note, noteUpdatedAt, statusUpdatedAt,
    deferredFrom|null, deferredCount,
    createdAt, updatedAt,
  }],
  instances: {                     // recurring occurrences, key `${routineId}@${date}`
    [key]: {
      id,                          // stable, unique: `inst_<hash-ish>` created on first write
      routineId, date,
      status: 'todo'|'doing'|'done'|'missed'|'canceled'|null,
      note, title|null, time|null, durationMinutes|null, priority|null, topicId|null|null,
      movedTo|null, noteUpdatedAt, statusUpdatedAt, updatedAt,
    }
  },
  daily: {                         // hand-written only; never auto-created
    [date]: {
      id, date,
      done, problems, progress, unfinished, tomorrow, notes,  // Markdown strings
      topicIds: [],
      createdAt, updatedAt,
    }
  },
  plans: [{
    id, kind:'week'|'month', start, end,
    goal,                          // overall goal, free text
    objectives: [{ id, text, done }],   // user self-assessment, never a task status
    notes, topicIds: [],
    createdAt, updatedAt,          // one plan per (kind, start); empty save deletes it
  }],
  reports: [{
    id, kind:'week'|'month', start, end, title, text,
    source:'draft'|'model'|'manual', model,
    snapshot: { stats, counts, dailyDates, generatedAt },  // frozen evidence metadata
    createdAt, updatedAt,
  }],
  settings: {
    weekStartsOn: 1..7,
    defaultView: 'today'|'month'|'week'|'day',
    dateFormat: 'iso'|'zh'|'slash',
    timeFormat: '24h'|'12h',
    topicsRoot: string,            // default folder suggestion for new topics
    stateDir: string,              // where state.json lives ('' = DSH home)
    backupDir: string,
  },
  updatedAt,
}
```

### Rest days

- A day is a rest day when state.restDays[date] exists. expandDay then skips the
  recurring-rules loop entirely: no occurrence items, no overdue from them, no effect on
  completion rates. One-off tasks and other days are untouched.
- POST /day/rest { date, rest } marks or clears it (idempotent); expandRange attaches
  est: true to the day so every view (today, calendar cells, day panel, reports) can show it.
- Review drafts list the period's rest days in 概况 and in dataSources.restDays, so a lower
  completion rate is not misread.

### Day ordering

`expandDay` (and every view built on it — calendar cells, the day panel, reports) orders a
day as **P1 → P2 → P3 → unprioritised**, then by time, then routines before one-offs, then
title. The Today page keeps its two sections (常规计划实例 / 单日临时任务), so the P order
applies inside each section; the calendar day panel and month cells are a single list and
follow the order directly. The tasks table sorts by date first, then uses the same priority
rule inside a date. Tests: `a day is ordered P1 → P2 → P3…` (host) and
`each day section is ordered P1 → P2 → P3` (DOM).

### Editing forms seed from the right source

- A one-off task is edited from the stored task record (TaskForm seeds every field, including
  description and 
ote).
- A recurring **occurrence** is edited with scope: 'instance'; RoutineForm therefore seeds
  the editable fields from the *occurrence item* (	itle, description, 
ote, 	ime,
  duration, priority, topic), not from the rule — the rule's own note lives in
  planNote and would otherwise overwrite the day's note on save. Switching the scope
  back to future/all re-seeds from the rule.
- Instance updates are patch-based: #applyInstanceFields only writes keys that are present,
  so omitting a field preserves it.

### Status semantics

| key | 中文 | meaning |
|---|---|---|
| `todo` | 未开始 | planned, not started |
| `doing` | 进行中 | started |
| `done` | 已完成 | finished, counts as completed |
| `missed` | 未完成 | ended without completion (user-declared) |
| `canceled` | 已取消 | intentionally dropped |

- Routine occurrences default to `todo` when no record exists; a past date with `todo`
  is *overdue*, not `missed`. Only the user moves an item to `missed`.
- `canceled` is excluded from the completion-rate denominator; `missed` counts as planned
  but not completed. `movedTo` marks a deferred occurrence (deferred ≠ done).
- Task `note` / occurrence `note` persist independently of status (separate updatedAt).

### Recurrence edit scopes (`POST /routine/update`)

- `scope: 'instance'` + `date`: write a field override into that date's instance only
  (title/time/duration/priority/topic/description), without changing the rule.
- `scope: 'future'` + `date`: close the old routine with `end = date-1`, create a new
  routine (new id) from `date` with the new fields. History keeps its old title/rules.
- `scope: 'all'`: update the rule in place; first snapshot the current title/time/etc. into
  every existing occurrence that has no override, so past records still read as they did.
- Deleting is soft by default (`deletedAt` set, occurrences retained); `purge: true`
  removes the routine and its occurrences, and must be confirmed separately in the UI.

## 3. HTTP API (`/api/planner`)

All mutations answer `{ state, today, ...result }`; reads answer the payload only.

| Method | Path | Body / query | Result |
|---|---|---|---|
| GET | `/health` | — | plugin liveness |
| GET | `/bootstrap` | — | `{ state, today, serverTime }` |
| GET | `/period` | `from`,`to` (≤ 92 days) | `{ days:[{date,weekday,items,daily}], stats, today }` |
| GET | `/stats` | `from`,`to` | `{ stats, byTopic, byDay }` |
| GET | `/day` | `date` | `{ date, items, daily, topics }` |
| POST | `/task` | `{title,date,time?,topicId?,priority?,durationMinutes?,description?,status?}` | `{ task }` |
| POST | `/task/update` | `{id, ...patch}` | `{ task }` |
| POST | `/task/status` | `{id,status,note?}` | `{ task }` |
| POST | `/task/note` | `{id,note}` | `{ task }` |
| POST | `/task/defer` | `{id,date}` | `{ task }` |
| POST | `/task/delete` | `{id}` | `{ ok }` |
| POST | `/routine` | routine fields + `recurrence` | `{ routine }` |
| POST | `/routine/update` | `{id,scope,date?,...fields}` | `{ routine, instance? }` |
| POST | `/routine/toggle` | `{id,active}` | `{ routine }` |
| POST | `/routine/delete` | `{id,purge?}` | `{ ok }` |
| POST | `/instance` | `{routineId,date,status?,note?,title?,time?,...}` | `{ instance }` |
| POST | `/daily` | structured daily fields (creates/updates manually) | `{ daily }` |
| POST | `/daily/delete` | `{date}` | `{ ok }` |
| GET | `/plan` | `kind`(`week`\|`month`),`anchor` | `{ period, plan, stats, byDay, days, topics }` |
| POST | `/plan/save` | `{kind,anchor,goal,objectives,notes,topicIds}` | `{ plan, period }` (upsert by kind+start; empty save deletes) |
| POST | `/plan/delete` | `{id}` | `{ ok }` |
| GET | `/plan/list` | `kind?` | `{ plans }` |
| GET | `/topic/files` | `topic` | `{ topic, files, problem? }` |
| GET | `/topic/file` | `topic`,`path` | `{ path, text, updatedAt }` |
| POST | `/topic/file` | `{topic,path,text}` | `{ file }` |
| POST | `/topic/file/create` | `{topic,path,template?}` | `{ file }` |
| POST | `/topic/init` | `{topic}` | `{ files }` (README/progress/notes/experiments/weekly-records) |
| POST | `/topic/append` | `{topic,date,text}` | `{ file }` (progress.md) |
| POST | `/topic/reveal` | `{topic}` | `{ ok }` opens the folder in the OS file manager |
| POST | `/topic` `/topic/update` `/topic/delete` | topic fields | `{ topic }` |
| POST | `/topic/focus` | `{id,focus}` | `{ topic }` |
| GET | `/dirs` | `path?` | folder browser payload |
| GET | `/report/preview` | `kind`,`anchor` | `{ period, days, stats, draft, saved }` |
| POST | `/report/generate` | `{kind,anchor,mode:'draft'\|'model'}` | `{ period, stats, draft, text, source, model?, error? }` |
| POST | `/report/save` | `{id?,kind,start,end,title,text,source,model?}` | `{ report }` |
| POST | `/report/delete` | `{id}` | `{ ok }` |
| GET | `/report/list` | `kind?` | `{ reports }` |
| POST | `/settings` | settings patch | `{ settings }` |
| GET | `/backup` | — | full state JSON + metadata |
| POST | `/restore` | `{state}` | restores and keeps the previous file as `.bak-<ts>` |

Errors: `{ error, code }` with a real HTTP status; the client surfaces `error` in a toast.

**Route-registration rule (learned the hard way).** The host fetch registry keys exact
routes by **path alone**, not by path+method: registering the same path twice throws
`connection: exact Fetch route "…" is already registered`, and because that happens inside
`apply()` it aborts the whole plugin — no API routes, no health route, and the sidebar icon
never works. Register each path exactly once, list every method it answers in `methods`,
and dispatch on `request.method` in the handler (see `/topic/file`). Both test harnesses
enforce unique paths so this cannot regress.

## 4. Client modules

```
src/client/
  entry.jsx            slot/locale/CSS registration (do not restructure)
  api.js               one function per endpoint above
  dates.js             local-date helpers (add/count/format/monthGrid/isoWeek…)
  i18n.js              merges BASE + every pages/<page>.dict.js
  styles.js            merges BASE_CSS + every pages/<page>.css.js
  icons.jsx            inline SVGs (16/18/20), stroke=currentColor
  ui.jsx               Btn, IconBtn, Field, Input, Select, Seg, Modal, Confirm, Toast,
                       Badge, StatusPill, PriorityMark, Progress, Empty, Spinner, Card,
                       SectionTitle, Menu (anchored popover)
  app.jsx              shell: rail, focus topics, top bar, page routing, data loading,
                       toasts, modal stack, global actions (openTask/openRoutine/delete…)
  components/
    taskitem.jsx       TaskItem (status menu, inline note editor, defer, edit, delete)
    taskform.jsx       TaskForm / RoutineForm (used inside Modal or inline)
    topicpicker.jsx    TopicSelect, TopicDot
    planpanel.jsx      PlanPanel (period goal, objective checklist, notes, topics, execution facts)
    markdown.jsx       MarkdownEditor (toolbar, textarea, preview toggle, dirty state)
  pages/
    today.jsx          today.dict.js  today.css.js
    calendar.jsx       calendar.dict.js  calendar.css.js
    tasks.jsx          tasks.dict.js  tasks.css.js
    topics.jsx         topics.dict.js  topics.css.js
    daily.jsx          daily.dict.js  daily.css.js
    reports.jsx        reports.dict.js  reports.css.js
    settings.jsx       settings.dict.js  settings.css.js
```

Page components receive **exactly** these props from `app.jsx`:

```js
{ state, settings, today, focus, stateFile,
  locale, t, actions, revision,
  route /* {page, params} */, navigate(page, params) }
```

`state` = the whole persisted document (topics, routines, tasks, instances, daily,
reports, settings). Pages fetch derived views themselves with `api` and re-fetch when
`revision` changes; mutations go through `actions` (or `api` + `actions.applyResult`).

`actions` (all async unless noted; errors are toasted by the shell):

```
notify(msg, tone?)             // toast
navigate(page, params?)        // route within the panel
closePanel()                   // back to the conversation
refresh()                      // re-bootstrap
revision                       // number that changes after every mutation
openTask(task|null, date)      // task modal
openRoutine(routine|null, date, initialScope?)
openTopicModal(topic|null)     // topic modal
editItem(item)                 // task or occurrence
setItemStatus(item, status)
saveItemNote(item, note)
deferItem(item, date)          // task → new date; occurrence → missed + task on target date
confirmDeleteItem(item)
confirm(title, body, onConfirm, { danger, confirmLabel })
saveTask(payload) / saveRoutine(payload) / deleteRoutine(routine, purge)
toggleRoutine(routine, active)
saveTopic(payload) / deleteTopic(topic) / setTopicFocus(topic, focus)
chooseFolder(initialPath, applyPath)
saveDaily(date, payload)       // payload = {done, problems, progress, unfinished, tomorrow, notes, topicIds}
deleteDaily(date, after?)
setSettings(patch)
exportMarkdown(name, text)     // browser download
downloadJson(name, value)
backup() / restore(backupJson)
applyResult(resultFromApi)     // merge a mutation result (used with api.*)
api                            // the raw client, for reads
```

### Shared component API (do not reimplement)

```js
import { PageShell, Card, Btn, IconBtn, Seg, Field, TextInput, Select, TextArea,
         Check, Badge, StatusPill, StatusMenu, PriorityMark, Progress, Spinner,
         Empty, Modal, Toast, Disclosure, Toolbar, Popover, MenuItem, useDismiss } from '../ui.jsx';
import { TaskItem } from '../components/taskitem.jsx';
import { TopicSelect, TopicChips, TopicDot, TopicLabel } from '../components/topicpicker.jsx';
import { MarkdownEditor, renderMarkdown } from '../components/markdown.jsx';
import { formatDate, formatTime, formatStamp, monthGrid, weekGrid, shiftMonth, addDays,
         startOfWeek, endOfWeek, startOfMonth, endOfMonth, weekdayOf, weekdayLabels,
         weekdayShort, monthTitle, dayTitle, fullDayTitle, shortDate, todayISO,
         isoWeekNumber, isoWeekKey, dayDiff } from '../dates.js';
```

- `PageShell({title, subtitle, actions, children, contentClass})` renders the standard
  `.pb-top` + `.pb-content` frame. Every page returns it.
- `Card({title, hint, actions, children, className, pad, tone})` — the white card.
- `TaskItem({item, topics, settings, t, locale, actions, showDate})` — full row with
  status menu, inline note editor, postpone, edit, delete.
- `MarkdownEditor({value, onChange, t, toolbarExtra, footer, minHeight, previewDefault, textareaRef, placeholder})`.
- `StatusMenu` / `StatusPill` use the shell `t`; `StatusMenu` renders its own trigger.
- `Popover({trigger({open,toggle,close}), children({close}), align, width})`.
- `Empty({text, hint, action})`, `Progress({value, tone, thin})` (tone: violet|mint|coral|amber).

### Coding conventions

- These files are compiled with `--jsx-factory=h`: write `h(...)` calls (not JSX) and
  import `createElement as h`; lists need stable `key`s. Do not import `Fragment`.
- Never hardcode UI text: add keys to your page dictionary (`<page>.dict.js`) and call
  `t('key', {param})`. Chinese first, English complete.
- Page-specific CSS goes in `<page>.css.js`; reuse the base classes before adding new ones.
- No new dependencies. No `dangerouslySetInnerHTML`. No direct `document.body` writes.
- Keep the page inside the host panel: no fixed full-screen overlays except `Modal`.

## 4b. Page briefs

### Calendar (`pages/calendar.jsx`)
Month/week/day views with a real calendar surface (the largest content area).
- Toolbar: view `Seg` (月/周/日), previous/today/next period nav, period title, filter by
  topic (`TopicSelect` with an all option) and by status (chips), “新建临时任务”,
  “新建常规计划”, “管理常规计划” (opens the routines modal via actions.openRoutine? if no
  such action, render a local modal listing routines with pause/edit/delete).
- Month: `.pb-cal-grid` with weekday header and `.pb-cal-week` rows; each day cell shows
  up to 3 `.pb-cal-chip` entries plus `+N`; today is a filled violet day number; the
  selected day gets a ring; hovering reveals `.pb-cal-dayadd` to add a task that date.
  Chips distinguish routine vs one-off and done/doing/missed/canceled, colored by topic.
- Right `.pb-side-panel` (`pb-cols` layout): selected day summary, quick add, `TaskItem`
  list, and a link to the daily log for that date.
- Week: seven columns (`pb-week-col`) with date headers and full `TaskItem` lists.
- Day: one wide column with the day's items, a completion summary and the daily-log state.
- Clicking a chip selects its date (month) or opens the item (week/day). Every add/edit
  goes through `actions`.
- Fetch `/period` for the visible range whenever `revision`, view or anchor changes.

### Tasks (`pages/tasks.jsx`)
- Toolbar: search box, scope `Seg` (全部/常规计划/临时任务/未完成/已完成), topic filter,
  date range (from/to), “新建临时任务”, “新建常规计划”.
- Dense `.pb-table` of items in range (default last 30 days to today, extended by the
  range filter): status control, title, topic, date/time, priority, and a row action menu.
  Expanding a row shows the execution note and lets the user edit it inline (same data
  path as TaskItem: `actions.saveItemNote`), plus postpone/edit/delete.
- A “常规计划” section listing every routine with its rule summary, enabled toggle,
  next occurrences, edit and delete (keep-history / purge via `actions.deleteRoutine`
  after `actions.confirm`).
- Show real counts in the header (from the fetched stats).

### Topics (`pages/topics.jsx`)
- Two/three-column workspace: left topic list (search, grouped by status, focus pin marks),
  main detail, optional right column for files/metadata. Use the available width.
- Detail header: name, status badge, focus toggle, edit/delete, folder actions
  (“选择文件夹/打开文件夹/初始化建议结构”), weekly progress and recent tasks.
- Markdown workspace: file list (recent first, path + mtime), “新建文件”, and
  `MarkdownEditor` with save (`api.saveTopicFile` with `expectedMtime`), reload, conflict
  handling (409 FILE_CHANGED → show `md.conflict` and offer reload), append-to-progress
  (`api.appendTopic`), live dirty indicator, and preview.
- Empty states: no topics, no folder chosen, folder missing/unreadable (`problem` field
  from `/topic/files`). Never pretend a file saved if the API failed.

### Plans (`components/planpanel.jsx`, embedded in `pages/reports.jsx`)
- The reviews page owns the period kind, date navigation and the `计划 / 复盘` mode switch;
  in plan mode it renders `PlanPanel` and hides the review-only buttons (generate / polish /
  save / export). In plan mode the kind switch is labelled 周计划/月计划, in review mode 周报/月报.
- Main column: overall goal, an objective checklist (checkbox + inline text + add/remove),
  notes/risks, linked topics (`TopicChips`).
- Side column: save/delete actions, execution overview from the period's real items
  (total/done/open/rate), the self-rated objective count shown **separately** from task
  status, a per-day done/planned spread with daily-log marks, and past plans for the kind.
- Saving sends `{kind, anchor, goal, objectives, notes, topicIds}`; the host derives the
  canonical period start/end, upserts by `(kind, start)` and deletes the plan when every
  field is empty. Never let an objective tick change a task's status.
- The Today page shows this week's plan as a card that deep-links to
  `navigate('reports', { kind:'week', anchor, mode:'plan' })`; the daily page shows the same
  week plan in its read-only reference area.

### Daily (`pages/daily.jsx`)
- Left: month index (compact month calendar with a dot on days that have a hand-written
  log) + list of logs in that month + search by date.
- Main: date header with previous/next day, “写日报/编辑日报”, delete.
- When no log exists for the date, show an explicit create CTA — never auto-create.
- Editor: six Markdown fields (done/problems/progress/unfinished/tomorrow/notes), linked
  topics (`TopicChips`), save button, updated-at stamp.
- Reference panel: that day's items with statuses and notes, clearly labelled as
  reference that is **not** written into the log automatically.
- Fetch `/period` for the day (or `/day`) and the month.

### Reports (`pages/reports.jsx`)
- Toolbar: week/month `Seg`, period navigation (`periodFor` boundaries), “汇总生成”,
  “模型润色”, “保存报告”, “导出 Markdown”.
- Left: data overview (planned/done/missed/canceled/rate/daily count), evidence list of
  the period's days with statuses, notes and daily-log presence, and missing-record
  warning.
- Right: `MarkdownEditor` with the assembled draft; generated text is editable; saving
  calls `api.saveReport` (include `source`, `model`, `snapshot` from the generate reply).
- History: saved reviews for the selected kind, open/delete; opening loads text into the
  editor. Never present plan text as completed work; show the “facts only” notice.

### Settings (`pages/settings.jsx`)
- Sections: display (week start, default view, date format, time format), storage
  (current state file path, new state dir, topics root, backup folder note), statuses
  (explain the five statuses and note/status independence), backup/restore (export JSON
  download, import JSON file + confirm before restore), about (plugin, version, data file).
- Every change saves through `actions.setSettings` and shows feedback; storage relocation
  must surface the host error if the path is invalid.
- Restore reads a local JSON file with `FileReader`, confirms with `actions.confirm`, then
  calls `actions.restore(parsed)`.

### i18n convention

- `pages/<page>.dict.js` exports `export const zh = {…}` and `export const en = {…}`;
  keys are `'<page>.<name>'` (camelCase names).
- Shared keys live in `i18n.js`: `nav.*`, `common.*`, `status.*`, `priority.*`,
  `panel.*`, `unit.*`, `weekday.*`, `date.*`.
- Interpolation: `{name}` placeholders, passed as `t('key', { name })`.
- Never hardcode Chinese (or English) text in JSX; every string is a dictionary key.

### CSS convention

- Prefix `pb-`. Base layout/control classes are defined in `styles.js`; page-specific
  rules go in `pages/<page>.css.js` as `export const css = \`…\`` (plain CSS string,
  merged by `styles.js`). Never use `!important`; never restyle host components.
- Tokens: `--pb-accent` (violet), `--pb-accent-soft`, `--pb-accent-ink`,
  `--pb-coral`, `--pb-mint`, `--pb-amber`, `--pb-radius`, `--pb-shadow`,
  `--pb-gap`; surfaces/text from `--dsw-alias-*`.
- Desktop-first: the panel is >= 900px wide. Collapse multi-column grids under 1100px.

## 5. Verification

```bash
node test/host.test.mjs          # host store/recurrence/reports/topics (no child spawn)
node tools/build.mjs             # bundle + wrap into client.js
node tools/dom-test.mjs          # jsdom render + interaction smoke tests
```

Per-page syntax check while developing (writes only to `.build/`, never `client.js`):

```bash
node node_modules/@esbuild/win32-x64/esbuild.exe src/client/entry.jsx --bundle \
  --format=cjs --platform=browser --jsx=transform --jsx-factory=h \
  --jsx-fragment=Fragment --external:react --outfile=.build/check.cjs
```