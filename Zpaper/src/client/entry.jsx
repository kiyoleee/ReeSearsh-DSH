import { createElement as h } from 'react';
import { contributions, ICON_CELL } from './contributions.js';
import { dictionaries, NS } from './i18n.js';
import { BookIcon } from './icons.jsx';
import { ReaderView } from './reader.jsx';
import { CSS } from './styles.js';

export const PACKAGE_ID = '@local/dsh-zotero-reader';
export const READER_KIND = 'zotero-reader';
const CSS_ID = `${PACKAGE_ID}/reader.css`;

export const inject = ['slots', 'locale', 'sidebarRightTabs', 'sidebarRight'];

/**
 * The left sidebar renders this cell as the panel's glyph and passes the size
 * it wants, so the icon is the whole component.
 */
function ReaderPanelIcon({ size = 18 }) {
  return h(BookIcon, { size });
}

export function apply(ctx) {
  const t = ctx.locale.bind(NS);

  ctx.effect(
    () => ctx.locale.register(NS, dictionaries),
    'zotero-reader: locale dictionaries',
  );

  ctx.effect(() => {
    if (typeof document === 'undefined') return () => {};
    const existing = document.querySelector(`style[data-plugin-css="${CSS_ID}"]`);
    if (existing) return () => {};
    const style = document.createElement('style');
    style.dataset.plugin = PACKAGE_ID;
    style.dataset.pluginCss = CSS_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
    return () => style.remove();
  }, 'zotero-reader: styles');

  // Registers the sidebar icon (which opens the reader as a main page) and the
  // right-sidebar pane variant. See contributions.js for the exact placement.
  for (const contribution of contributions(t, PACKAGE_ID)) {
    ctx.effect(
      () => ctx.slots.inject(contribution.slot, () => ctx.slots.register(
        { name: contribution.slot, ...contribution.options },
        contribution.cell === ICON_CELL ? ReaderPanelIcon : ReaderView,
      )),
      `zotero-reader: ${contribution.slot}`,
    );
  }

  // The right-sidebar tab type lets the pane above be opened by kind.
  ctx.effect(
    () => ctx.sidebarRightTabs.register({
      id: PACKAGE_ID,
      kind: READER_KIND,
      title: () => t('tab.title'),
      guide: [
        {
          id: 'open',
          order: 20,
          title: () => t('guide.title'),
          description: () => t('guide.description'),
          icon: BookIcon,
        },
      ],
    }),
    'zotero-reader: sidebar tab type',
  );
}