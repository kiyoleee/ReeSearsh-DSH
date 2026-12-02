import { createElement as h } from 'react';
import { PlanbookPage } from './app.jsx';
import { PlannerIcon } from './icons.jsx';
import { dictionaries, NS } from './i18n.js';
import { CSS } from './styles.js';

export const PACKAGE_ID = '@local/dsh-planner';
export const PANEL_ID = 'planbook';
const CSS_ID = `${PACKAGE_ID}/planbook.css`;

export const inject = ['slots', 'locale', 'layout'];

export function apply(ctx) {
  const t = ctx.locale.bind(NS);

  const activeLanguage = () => {
    try {
      const active = ctx.locale.getLocale?.()?.active ?? '';
      return String(active).toLowerCase().startsWith('zh') ? 'zh' : 'en';
    } catch {
      return 'zh';
    }
  };

  ctx.effect(() => ctx.locale.register(NS, dictionaries), 'planbook: locale dictionaries');

  ctx.effect(() => {
    if (typeof document === 'undefined') return () => {};
    if (document.querySelector(`style[data-plugin-css="${CSS_ID}"]`)) return () => {};
    const style = document.createElement('style');
    style.dataset.plugin = PACKAGE_ID;
    style.dataset.pluginCss = CSS_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
    return () => style.remove();
  }, 'planbook: styles');

  ctx.effect(
    () =>
      ctx.slots.inject('main', () =>
        ctx.slots.register(
          {
            name: 'main',
            key: PANEL_ID,
            locale: NS,
            inject: () => ({
              t,
              getLocale: activeLanguage,
              closePanel: () => ctx.layout.selectPanel(null),
            }),
          },
          PlanbookPage,
        ),
      ),
    'planbook: main panel',
  );

  ctx.effect(
    () =>
      ctx.slots.inject('sidebar.panellist', () =>
        ctx.slots.register(
          {
            name: 'sidebar.panellist',
            id: PANEL_ID,
            order: 40,
            locale: NS,
            label: () => t('panel.title'),
          },
          PlannerIcon,
        ),
      ),
    'planbook: sidebar entry',
  );
}