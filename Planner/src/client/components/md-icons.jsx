/** Toolbar icons for the Markdown editor. */
import { createElement as h } from 'react';

function glyph(children, size = 14) {
  return h(
    'svg',
    {
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.7,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
    },
    children,
  );
}

export const IconBold = ({ size }) =>
  glyph(
    [
      h('path', { key: 'a', d: 'M7 5.5h6a3.2 3.2 0 0 1 0 6.4H7z' }),
      h('path', { key: 'b', d: 'M7 11.9h6.8a3.4 3.4 0 0 1 0 6.6H7z' }),
    ],
    size,
  );

export const IconItalic = ({ size }) =>
  glyph([h('path', { key: 'a', d: 'M10 5.5h7M7 18.5h7M14 5.5l-4 13' })], size);

export const IconHeading = ({ size }) =>
  glyph([h('path', { key: 'a', d: 'M6 5.5v13M14 5.5v13M6 12h8M18 9.5c0-2-2.6-2.4-3.6-1' }), h('path', { key: 'b', d: 'M18 12v6.5' })], size);

export const IconList = ({ size }) =>
  glyph(
    [
      h('path', { key: 'a', d: 'M9 6.5h11M9 12h11M9 17.5h11' }),
      h('circle', { key: 'b', cx: 5, cy: 6.5, r: 1.1, fill: 'currentColor', stroke: 'none' }),
      h('circle', { key: 'c', cx: 5, cy: 12, r: 1.1, fill: 'currentColor', stroke: 'none' }),
      h('circle', { key: 'd', cx: 5, cy: 17.5, r: 1.1, fill: 'currentColor', stroke: 'none' }),
    ],
    size,
  );

export const IconQuote = ({ size }) =>
  glyph([h('path', { key: 'a', d: 'M9 7c-2.4.6-3.6 2.3-3.6 5.2V17H9v-4.6H6.6M20 7c-2.4.6-3.6 2.3-3.6 5.2V17H20v-4.6h-2.4' })], size);

export const IconCode = ({ size }) =>
  glyph([h('path', { key: 'a', d: 'M9 8 5 12l4 4M15 8l4 4-4 4M13.6 5.5l-3.2 13' })], size);

export const IconLink = ({ size }) =>
  glyph(
    [
      h('path', { key: 'a', d: 'M10.4 13.6a3.6 3.6 0 0 0 5.1 0l2.3-2.3a3.6 3.6 0 0 0-5.1-5.1l-1 1' }),
      h('path', { key: 'b', d: 'M13.6 10.4a3.6 3.6 0 0 0-5.1 0l-2.3 2.3a3.6 3.6 0 0 0 5.1 5.1l1-1' }),
    ],
    size,
  );