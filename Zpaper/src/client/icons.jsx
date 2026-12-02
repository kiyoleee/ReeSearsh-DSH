import { createElement as h } from 'react';

function Svg({ size = 16, className, children, viewBox = '0 0 24 24', fill = 'none' }) {
  return h(
    'svg',
    {
      width: size,
      height: size,
      viewBox,
      className,
      fill,
      stroke: 'currentColor',
      strokeWidth: 1.8,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': true,
      focusable: false,
    },
    children,
  );
}

export function BookIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H11v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z' }),
    h('path', { key: 'b', d: 'M20 5.5A2.5 2.5 0 0 0 17.5 3H13v17h4.5A2.5 2.5 0 0 1 20 22V5.5Z' }),
    h('path', { key: 'c', d: 'M8 8h1M8 12h1M16 8h1M16 12h1' }),
  ]);
}

export function SparkIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z' }),
    h('path', { key: 'b', d: 'M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z' }),
  ]);
}

export function SearchIcon(props) {
  return h(Svg, props, [h('circle', { key: 'c', cx: 11, cy: 11, r: 6.5 }), h('path', { key: 'l', d: 'm16 16 4.5 4.5' })]);
}

export function RefreshIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'M20 11a8 8 0 1 0-2.3 5.7' }),
    h('path', { key: 'b', d: 'M20 4v7h-7' }),
  ]);
}

export function ArrowLeftIcon(props) {
  return h(Svg, props, [h('path', { key: 'a', d: 'M19 12H5' }), h('path', { key: 'b', d: 'm11 6-6 6 6 6' })]);
}

export function ChevronLeftIcon(props) {
  return h(Svg, props, [h('path', { key: 'a', d: 'm15 18-6-6 6-6' })]);
}

export function ChevronRightIcon(props) {
  return h(Svg, props, [h('path', { key: 'a', d: 'm9 18 6-6-6-6' })]);
}

export function ChevronDownIcon(props) {
  return h(Svg, props, [h('path', { key: 'a', d: 'm6 9 6 6 6-6' })]);
}

export function CloseIcon(props) {
  return h(Svg, props, [h('path', { key: 'a', d: 'M18 6 6 18M6 6l12 12' })]);
}

export function PlusIcon(props) {
  return h(Svg, props, [h('path', { key: 'a', d: 'M12 5v14M5 12h14' })]);
}

export function MinusIcon(props) {
  return h(Svg, props, [h('path', { key: 'a', d: 'M5 12h14' })]);
}

export function ExpandIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'M8 3H3v5M16 3h5v5M8 21H3v-5M21 16v5h-5' }),
    h('path', { key: 'b', d: 'M3 8l5-5M21 8l-5-5M3 16l5 5M21 16l-5 5' }),
  ]);
}

export function NoteIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z' }),
    h('path', { key: 'b', d: 'M8 8h8M8 12h8M8 16h5' }),
  ]);
}

export function HighlighterIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'm9 11 4-4 6 6-4 4' }),
    h('path', { key: 'b', d: 'M13 7 7 1 1 7l6 6' }),
    h('path', { key: 'c', d: 'M3 21h7' }),
  ]);
}

export function CopyIcon(props) {
  return h(Svg, props, [
    h('rect', { key: 'a', x: 9, y: 9, width: 12, height: 12, rx: 2 }),
    h('path', { key: 'b', d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }),
  ]);
}

export function CheckIcon(props) {
  return h(Svg, props, [h('path', { key: 'a', d: 'm5 12 4.5 4.5L19 7' })]);
}

export function ExternalIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'M15 3h6v6' }),
    h('path', { key: 'b', d: 'M10 14 21 3' }),
    h('path', { key: 'c', d: 'M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5' }),
  ]);
}

export function DownloadIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'M12 3v12' }),
    h('path', { key: 'b', d: 'm7 10 5 5 5-5' }),
    h('path', { key: 'c', d: 'M4 21h16' }),
  ]);
}

export function GithubIcon(props) {
  return h(Svg, { ...props, fill: 'currentColor', stroke: 'none' }, [
    h('path', {
      key: 'a',
      d: 'M12 2C6.48 2 2 6.58 2 12.25c0 4.53 2.87 8.37 6.84 9.73.5.1.68-.22.68-.49v-1.9c-2.78.62-3.37-1.2-3.37-1.2-.45-1.18-1.11-1.5-1.11-1.5-.91-.63.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.36 1.12 2.94.86.09-.66.35-1.12.63-1.38-2.22-.26-4.55-1.14-4.55-5.07 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.84c.85 0 1.7.12 2.5.36 1.9-1.33 2.74-1.05 2.74-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.94-2.34 4.8-4.57 5.06.36.32.68.94.68 1.9v2.82c0 .27.18.6.69.49A10.26 10.26 0 0 0 22 12.25C22 6.58 17.52 2 12 2Z',
    }),
  ]);
}

export function QuoteIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'M9 7H4v5h5v5H4' }),
    h('path', { key: 'b', d: 'M20 7h-5v5h5v5h-5' }),
  ]);
}

export function LinkIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1 1' }),
    h('path', { key: 'b', d: 'M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1-1' }),
  ]);
}

export function TrashIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14' }),
    h('path', { key: 'b', d: 'M10 11v6M14 11v6' }),
  ]);
}

export function EditIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'M4 20h4l10-10a2.8 2.8 0 0 0-4-4L4 16v4Z' }),
    h('path', { key: 'b', d: 'm13.5 6.5 4 4' }),
  ]);
}

export function SendIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'm3 11 18-8-8 18-2-8-8-2Z' }),
    h('path', { key: 'b', d: 'M11 13 21 3' }),
  ]);
}

export function StopIcon(props) {
  return h(Svg, props, [h('rect', { key: 'a', x: 6, y: 6, width: 12, height: 12, rx: 2, fill: 'currentColor', stroke: 'none' })]);
}

export function AlertIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'M12 3 2 21h20L12 3Z' }),
    h('path', { key: 'b', d: 'M12 9v5M12 18h.01' }),
  ]);
}

export function InfoIcon(props) {
  return h(Svg, props, [h('circle', { key: 'a', cx: 12, cy: 12, r: 9 }), h('path', { key: 'b', d: 'M12 11v5M12 8h.01' })]);
}

export function LayersIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'm12 3 9 5-9 5-9-5 9-5Z' }),
    h('path', { key: 'b', d: 'm3 13 9 5 9-5' }),
  ]);
}

export function FileIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'M6 2h8l4 4v16H6V2Z' }),
    h('path', { key: 'b', d: 'M14 2v5h5M9 12h6M9 16h6' }),
  ]);
}

export function ScrollIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'M6 4h12v16H6z' }),
    h('path', { key: 'b', d: 'M9 8h6M9 12h6M9 16h4' }),
  ]);
}

export function FlowIcon(props) {
  return h(Svg, props, [
    h('rect', { key: 'a', x: 9, y: 2.5, width: 6, height: 4, rx: 1 }),
    h('path', { key: 'b', d: 'M12 6.5v3M12 9.5H6.5v3M12 9.5h5.5v3' }),
    h('rect', { key: 'c', x: 3.5, y: 12.5, width: 6, height: 4, rx: 1 }),
    h('rect', { key: 'd', x: 14.5, y: 12.5, width: 6, height: 4, rx: 1 }),
    h('path', { key: 'e', d: 'M6.5 16.5v3M17.5 16.5v3M6.5 19.5h11' }),
    h('rect', { key: 'f', x: 9, y: 18, width: 6, height: 3.5, rx: 1 }),
  ]);
}

export function ArchiveIcon(props) {
  return h(Svg, props, [
    h('rect', { key: 'a', x: 3, y: 4, width: 18, height: 4, rx: 1 }),
    h('path', { key: 'b', d: 'M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8' }),
    h('path', { key: 'c', d: 'M10 12h4' }),
  ]);
}

export function TranslateIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'M3 5h9M7.5 5v1.5c0 3.5-2 6-4.5 7.5' }),
    h('path', { key: 'b', d: 'M5 9.5c1.2 2.6 3 4.2 5 5' }),
    h('path', { key: 'c', d: 'M13 20l4-11 4 11M14.6 16.2h4.8' }),
  ]);
}

export function BookmarkIcon(props) {  return h(Svg, props, [
    h('path', { key: 'a', d: 'M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z' }),
  ]);
}

export function ListIcon(props) {
  return h(Svg, props, [
    h('path', { key: 'a', d: 'M8 6h13M8 12h13M8 18h13' }),
    h('path', { key: 'b', d: 'M3.5 6h.01M3.5 12h.01M3.5 18h.01' }),
  ]);
}
