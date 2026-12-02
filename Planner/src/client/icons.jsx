import { cloneElement, createElement as h } from 'react';

function icon(paths, { size = 16, viewBox = '0 0 24 24', ...rest } = {}) {
  return h(
    'svg',
    {
      viewBox,
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.7,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
      focusable: 'false',
      ...rest,
    },
    paths.map((node, index) => (node?.key != null ? node : cloneElement(node, { key: `i${index}` }))),
  );
}

const p = (d, extra = {}) => h('path', { d, ...extra });
const c = (cx, cy, r, extra = {}) => h('circle', { cx, cy, r, ...extra });
const rect = (x, y, width, height, rx, extra = {}) => h('rect', { x, y, width, height, rx, ...extra });

/** Brand mark: a violet calendar with a check and a status dot. */
export const PlannerIcon = ({ size = 18, ...rest }) =>
  icon(
    [
      rect(2.5, 4.5, 19, 17, 4.5, { fill: 'currentColor', fillOpacity: 0.12, stroke: 'currentColor' }),
      p('M2.5 9.2h19'),
      p('M7.4 3v3.4M16.6 3v3.4'),
      p('M7.4 14.4l2.35 2.35 4.9-4.9', { strokeWidth: 2 }),
      c(16.8, 17.2, 1.45, { fill: 'currentColor', stroke: 'none', opacity: 0.75 }),
    ],
    { size, ...rest },
  );

export const IconHome = ({ size = 16 }) =>
  icon([p('M4 10.6 12 4l8 6.6V19a1.6 1.6 0 0 1-1.6 1.6H5.6A1.6 1.6 0 0 1 4 19z'), p('M9.6 20.6v-5.4h4.8v5.4')], { size });

export const IconCalendar = ({ size = 16 }) =>
  icon(
    [
      rect(3.4, 5.2, 17.2, 15.4, 3.2),
      p('M3.4 10h17.2'),
      p('M8 3.4v3.6M16 3.4v3.6'),
      p('M7.6 13.6h2M11 13.6h2M14.4 13.6h2M7.6 17h2M11 17h2'),
    ],
    { size },
  );

export const IconTasks = ({ size = 16 }) =>
  icon(
    [
      p('M4.5 6.5l1.8 1.8 3-3', { strokeWidth: 2 }),
      p('M12 6.5h8'),
      p('M4.5 13l1.8 1.8 3-3', { strokeWidth: 2 }),
      p('M12 13h8'),
      p('M12 19h8'),
      p('M4.5 19h4'),
    ],
    { size },
  );

export const IconTopics = ({ size = 16 }) =>
  icon(
    [
      p('M4 5.6c2.6-1 5.4-1 8 0v13c-2.6-1-5.4-1-8 0z'),
      p('M20 5.6c-2.6-1-5.4-1-8 0v13c2.6-1 5.4-1 8 0z'),
      p('M12 5.6v13'),
    ],
    { size },
  );

export const IconJournal = ({ size = 16 }) =>
  icon(
    [
      rect(4.4, 3.6, 15.2, 16.8, 2.6),
      p('M8 3.6v16.8'),
      p('M11.4 8.4h5M11.4 12h5M11.4 15.6h3'),
    ],
    { size },
  );

export const IconReport = ({ size = 16 }) =>
  icon(
    [
      rect(4, 3.6, 16, 16.8, 2.6),
      p('M8 15.4v-3M12 15.4V9M16 15.4v-4.6'),
      p('M7.4 18.4h9.2'),
    ],
    { size },
  );

export const IconSettings = ({ size = 16 }) =>
  icon(
    [
      c(12, 12, 3.1),
      p('M19.6 12a7.6 7.6 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7.7 7.7 0 0 0-2-1.2L14.8 3h-4l-.4 2.7a7.7 7.7 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5A7.6 7.6 0 0 0 4.4 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-1a7.7 7.7 0 0 0 2 1.2l.4 2.7h4l.4-2.7a7.7 7.7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c0-.4.1-.8.1-1.2z'),
    ],
    { size },
  );

export const IconPlus = ({ size = 16 }) => icon([p('M12 5v14M5 12h14')], { size });
export const IconMinus = ({ size = 16 }) => icon([p('M5 12h14')], { size });
export const IconCheck = ({ size = 14 }) => icon([p('M5 12.5l4.2 4.2L19 7')], { size, strokeWidth: 2.1 });
export const IconClose = ({ size = 14 }) => icon([p('M6 6l12 12M18 6L6 18')], { size });
export const IconChevronLeft = ({ size = 16 }) => icon([p('M14.5 6l-6 6 6 6')], { size });
export const IconChevronRight = ({ size = 16 }) => icon([p('M9.5 6l6 6-6 6')], { size });
export const IconChevronDown = ({ size = 14 }) => icon([p('M6 9.5l6 6 6-6')], { size });
export const IconArrowRight = ({ size = 16 }) => icon([p('M4.5 12h14M13 6.5l5.5 5.5-5.5 5.5')], { size });
export const IconArrowUpRight = ({ size = 16 }) => icon([p('M7 17 17 7M9 7h8v8')], { size });
export const IconClock = ({ size = 14 }) => icon([c(12, 12, 8.2), p('M12 7.4V12l3.2 2')], { size });
export const IconFlag = ({ size = 14 }) => icon([p('M6 21V4.5c3.2-1.6 6.3 1.6 9.6 0v8.4c-3.3 1.6-6.4-1.6-9.6 0')], { size });
export const IconRepeat = ({ size = 14 }) =>
  icon([p('M4.5 9.5A4.5 4.5 0 0 1 9 5h9.5'), p('M15.5 2.5 19 5l-3.5 2.5'), p('M19.5 14.5A4.5 4.5 0 0 1 15 19H5.5'), p('M8.5 21.5 5 19l3.5-2.5')], { size });
export const IconFolder = ({ size = 15 }) =>
  icon([p('M3.6 7.2A2.2 2.2 0 0 1 5.8 5h3.4l2 2.4h7A2.2 2.2 0 0 1 20.4 9.6v8A2.2 2.2 0 0 1 18.2 20H5.8a2.2 2.2 0 0 1-2.2-2.4z')], { size });
export const IconFile = ({ size = 14 }) =>
  icon([p('M6 3.6h7.4L19 9.2v11.2H6z'), p('M13.2 3.8v5.6H19')], { size });
export const IconSearch = ({ size = 15 }) => icon([c(11, 11, 6.4), p('M15.8 15.8 20 20')], { size });
export const IconMore = ({ size = 16 }) => icon([c(6, 12, 1.3, { fill: 'currentColor' }), c(12, 12, 1.3, { fill: 'currentColor' }), c(18, 12, 1.3, { fill: 'currentColor' })], { size, stroke: 'none' });
export const IconTrash = ({ size = 14 }) =>
  icon([p('M4.5 7h15'), p('M9 7V5.2A1.2 1.2 0 0 1 10.2 4h3.6A1.2 1.2 0 0 1 15 5.2V7'), p('M6.2 7l.9 12.4a1.4 1.4 0 0 0 1.4 1.3h7a1.4 1.4 0 0 0 1.4-1.3L17.8 7'), p('M10.4 11v6M13.6 11v6')], { size });
export const IconEdit = ({ size = 14 }) =>
  icon([p('M4.5 19.5h4L20 8a2.1 2.1 0 0 0-3-3L5.5 16.5z'), p('M14.5 5.5l4 4')], { size });
export const IconPlay = ({ size = 14 }) => icon([p('M8 5.5l10 6.5-10 6.5z')], { size });
export const IconPause = ({ size = 14 }) => icon([p('M9 5.5v13M15 5.5v13')], { size });
export const IconBookmark = ({ size = 14 }) => icon([p('M6.5 4.5h11v15L12 15.5l-5.5 4z')], { size });
export const IconRefresh = ({ size = 14 }) => icon([p('M19 12a7 7 0 1 1-2.05-4.95'), p('M19.5 4.5V9H15')], { size });
export const IconSpark = ({ size = 14 }) =>
  icon([p('M12 3.5l1.7 4.3 4.3 1.7-4.3 1.7L12 15.5l-1.7-4.3L6 9.5l4.3-1.7z'), p('M18.5 15l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z')], { size });
export const IconDownload = ({ size = 14 }) => icon([p('M12 4v10M7.5 10.5 12 15l4.5-4.5'), p('M5 19.5h14')], { size });
export const IconUpload = ({ size = 14 }) => icon([p('M12 15.5v-10M7.5 9.5 12 5l4.5 4.5'), p('M5 19.5h14')], { size });
export const IconLink = ({ size = 14 }) =>
  icon([p('M10 13.8a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7l-1.2 1.2'), p('M14 10.2a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7l1.2-1.2')], { size });
export const IconExternal = ({ size = 14 }) => icon([p('M14 4.5h5.5V10'), p('M19.5 4.5 12 12'), p('M17 14v4.4a1.6 1.6 0 0 1-1.6 1.6H5.6A1.6 1.6 0 0 1 4 18.4V8.6A1.6 1.6 0 0 1 5.6 7H10')], { size });
export const IconBulb = ({ size = 14 }) =>
  icon([p('M9 17.5a5.5 5.5 0 1 1 6 0v1.6a1.4 1.4 0 0 1-1.4 1.4h-3.2A1.4 1.4 0 0 1 9 19.1z'), p('M9.6 21.9h4.8')], { size });
export const IconWarning = ({ size = 14 }) => icon([p('M12 4 3 20h18z'), p('M12 9.5v4.8'), c(12, 17.2, 0.9, { fill: 'currentColor', stroke: 'none' })], { size });
export const IconInbox = ({ size = 16 }) =>
  icon([p('M3.6 13.5 6 5.2A1.8 1.8 0 0 1 7.7 4h8.6a1.8 1.8 0 0 1 1.7 1.2l2.4 8.3'), p('M3.6 13.5V18a2 2 0 0 0 2 2h12.8a2 2 0 0 0 2-2v-4.5'), p('M3.6 13.5h4.2l1.2 2.4h6l1.2-2.4h4.2')], { size });
export const IconMenu = ({ size = 16 }) => icon([p('M4 7h16M4 12h16M4 17h16')], { size });
export const IconTarget = ({ size = 15 }) =>
  icon([c(12, 12, 8), c(12, 12, 4.2), c(12, 12, 1.2, { fill: 'currentColor' })], { size });
