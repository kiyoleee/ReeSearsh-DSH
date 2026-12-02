/** Local-calendar helpers for the browser half (dates are plain YYYY-MM-DD). */

export function fromISO(iso) {
  const [year, month, day] = String(iso).split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function isoOf(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayISO() {
  return isoOf(new Date());
}

export function addDays(iso, amount) {
  const date = fromISO(iso);
  date.setDate(date.getDate() + Number(amount));
  return isoOf(date);
}

export function dayDiff(from, to) {
  const a = fromISO(from);
  const b = fromISO(to);
  return Math.round((b - a) / 86_400_000);
}

/** ISO weekday: Monday 1 … Sunday 7. */
export function weekdayOf(iso) {
  const day = fromISO(iso).getDay();
  return day === 0 ? 7 : day;
}

export function daysInMonth(iso) {
  const date = fromISO(iso);
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

export function shiftMonth(iso, delta, keepDay = false) {
  const date = fromISO(iso);
  const day = keepDay ? date.getDate() : 1;
  date.setDate(1);
  date.setMonth(date.getMonth() + Number(delta));
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, last));
  return isoOf(date);
}

export function startOfWeek(iso, weekStartsOn = 1) {
  const start = Math.min(7, Math.max(1, Number(weekStartsOn) || 1));
  const offset = (weekdayOf(iso) - start + 7) % 7;
  return addDays(iso, -offset);
}

export function endOfWeek(iso, weekStartsOn = 1) {
  return addDays(startOfWeek(iso, weekStartsOn), 6);
}

export function startOfMonth(iso) {
  return `${String(iso).slice(0, 7)}-01`;
}

export function endOfMonth(iso) {
  const date = fromISO(iso);
  return isoOf(new Date(date.getFullYear(), date.getMonth() + 1, 0));
}

/** The weeks covering a month, padded to full weeks. */
export function monthGrid(anchorISO, weekStartsOn = 1) {
  const date = fromISO(anchorISO);
  const first = isoOf(new Date(date.getFullYear(), date.getMonth(), 1));
  const total = daysInMonth(first);
  const offset = (weekdayOf(first) - weekStartsOn + 7) % 7;
  const start = addDays(first, -offset);
  const cells = Math.ceil((offset + total) / 7) * 7;
  const weeks = [];
  for (let index = 0; index < cells; index += 7) {
    weeks.push(Array.from({ length: 7 }, (_, day) => addDays(start, index + day)));
  }
  return { start, end: addDays(start, cells - 1), weeks, month: first, offset };
}

/** The seven days of the week containing `iso`. */
export function weekGrid(iso, weekStartsOn = 1) {
  const start = startOfWeek(iso, weekStartsOn);
  return {
    start,
    end: addDays(start, 6),
    days: Array.from({ length: 7 }, (_, index) => addDays(start, index)),
  };
}

export function isoWeekNumber(iso) {
  const date = fromISO(iso);
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil(((utc - yearStart) / 86_400_000 + 1) / 7);
}

export function isoWeekKey(iso) {
  const date = fromISO(iso);
  return `${date.getFullYear()}-W${String(isoWeekNumber(iso)).padStart(2, '0')}`;
}

const WEEKDAY_ZH = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const WEEKDAY_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function weekdayLabels(weekStartsOn = 1, locale = 'zh') {
  const labels = locale === 'zh' ? WEEKDAY_ZH : WEEKDAY_EN;
  return Array.from({ length: 7 }, (_, index) => labels[(weekStartsOn - 1 + index) % 7]);
}

export function weekdayShort(iso, locale = 'zh') {
  const index = weekdayOf(iso) - 1;
  return locale === 'zh' ? WEEKDAY_ZH[index] : WEEKDAY_EN[index];
}

export function monthTitle(iso, locale = 'zh') {
  const date = fromISO(iso);
  return locale === 'zh'
    ? `${date.getFullYear()} 年 ${date.getMonth() + 1} 月`
    : date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function dayTitle(iso, locale = 'zh') {
  const date = fromISO(iso);
  if (locale === 'zh') return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function fullDayTitle(iso, locale = 'zh') {
  return `${dayTitle(iso, locale)} ${weekdayShort(iso, locale)}`;
}

export function shortDate(iso) {
  return String(iso).slice(5);
}

export function isSameMonth(iso, anchorISO) {
  return iso.slice(0, 7) === anchorISO.slice(0, 7);
}

/** Format a date per the user setting: iso, zh (2026 年 1 月 5 日) or slash. */
export function formatDate(iso, format = 'zh', locale = 'zh') {
  if (!iso) return '';
  if (format === 'iso') return iso;
  const [year, month, day] = iso.split('-').map(Number);
  if (format === 'slash') return `${year}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`;
  return locale === 'zh' ? `${year} 年 ${month} 月 ${day} 日` : `${month}/${day}/${year}`;
}

export function formatTime(time, format = '24h') {
  if (!time) return '';
  if (format !== '12h') return time;
  const [hour, minute] = time.split(':').map(Number);
  const suffix = hour < 12 ? 'AM' : 'PM';
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display}:${String(minute).padStart(2, '0')} ${suffix}`;
}

/** Minutes → “1 小时 30 分钟” kept locale-free: the caller formats the unit. */
export function splitDuration(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

/** Local `MM-DD HH:mm` for an ISO timestamp (used for “saved at” labels). */
export function formatStamp(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
