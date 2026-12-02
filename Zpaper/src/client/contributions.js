import { NS } from './namespace.js';

/**
 * Order of the reader's icon in the left sidebar's panel list.
 *
 * The shipped panels occupy 0 (`dsh-client-ui-plugin-manager`) and 10
 * (`dsh-client-ui-schedule`, "Automation tasks"), so 11 puts the reader
 * immediately below "Automation tasks".
 */
export const PANEL_ORDER = 11;

/** Cell component the entry needs; `icon` for the sidebar glyph, `view` for a page. */
export const ICON_CELL = 'icon';
export const VIEW_CELL = 'view';

/**
 * Every slot this plugin contributes, as plain data.
 *
 * Keeping this list free of React and the PDF viewer is what makes the
 * placement testable: `tools/test-entry-placement.mjs` asserts it without
 * building the browser bundle.
 *
 * @param {(key: string) => string} t Locale lookup bound to this plugin's namespace.
 * @param {string} packageId Module id, also the sidebar entry id and main key.
 */
export function contributions(t, packageId) {
  return [
    {
      // Primary entry point: an icon in the left sidebar, below Automation tasks.
      slot: 'sidebar.panellist',
      cell: ICON_CELL,
      options: {
        id: packageId,
        order: PANEL_ORDER,
        label: () => t('panel.label'),
        locale: NS,
      },
    },
    {
      // The page the sidebar entry opens. Its id addresses this exact key.
      slot: 'main',
      cell: VIEW_CELL,
      options: {
        key: packageId,
        locale: NS,
      },
    },
    {
      // Secondary: the same reader as a right-sidebar pane, next to the chat.
      slot: 'sidebar.right.pane.tab',
      cell: VIEW_CELL,
      options: {
        key: packageId,
        locale: NS,
      },
    },
  ];
}

/** Slot keys this plugin must never occupy. */
export const FORBIDDEN_SLOTS = ['conversation.composer.dock'];
