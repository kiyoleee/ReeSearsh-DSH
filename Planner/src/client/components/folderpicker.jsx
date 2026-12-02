/** Folder browser used to attach a Markdown folder to a research topic. */
import { createElement as h, useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { IconChevronLeft, IconFolder, IconHome, IconWarning } from '../icons.jsx';
import { Btn, Empty, Spinner, TextInput } from '../ui.jsx';

export function FolderPicker({ initialPath, t, onPick, onClose }) {
  const [path, setPath] = useState(initialPath || '');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(initialPath || '');

  const load = useCallback(async (target) => {
    setLoading(true);
    setError('');
    try {
      const result = await api.dirs(target);
      setData(result);
      setPath(result.path);
      setDraft(result.path);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(initialPath || '');
  }, [initialPath, load]);

  return h(
    'div',
    { className: 'pb-folder' },
    h(
      'div',
      { className: 'pb-folder-path' },
      h('button', { type: 'button', className: 'pb-btn icon sm ghost', title: 'Home', onClick: () => load(data?.home) }, h(IconHome, { size: 14 })),
      h('button', {
        type: 'button',
        className: 'pb-btn icon sm ghost',
        title: t('common.back'),
        disabled: !data?.parent,
        onClick: () => data?.parent && load(data.parent),
      }, h(IconChevronLeft, { size: 14 })),
      h(TextInput, {
        value: draft,
        spellCheck: false,
        onChange: (event) => setDraft(event.target.value),
        onKeyDown: (event) => {
          if (event.key === 'Enter') load(draft);
        },
      }),
      h(Btn, { size: 'sm', onClick: () => load(draft) }, t('common.open')),
    ),
    data?.drives?.length
      ? h(
          'div',
          { className: 'pb-folder-drives' },
          data.drives.map((drive) =>
            h('button', { key: drive.path, type: 'button', className: 'pb-chip', onClick: () => load(drive.path) }, drive.name),
          ),
        )
      : null,
    h(
      'div',
      { className: 'pb-folder-list' },
      loading
        ? h('div', { className: 'pb-empty' }, h(Spinner, null), ' ', t('common.loading'))
        : error
          ? h('div', { className: 'pb-notice warn' }, h(IconWarning, { size: 13 }), ' ', error)
          : data?.entries?.length
            ? data.entries.map((entry) =>
                h(
                  'button',
                  { key: entry.path, type: 'button', className: 'pb-folder-entry', onClick: () => load(entry.path) },
                  h(IconFolder, { size: 15 }),
                  h('span', { className: 'pb-grow' }, entry.name),
                  entry.markdown ? h('span', { className: 'pb-badge violet' }, `${entry.markdown} md`) : null,
                ),
              )
            : h(Empty, { text: t('common.empty') }),
    ),
    h(
      'div',
      { className: 'pb-folder-foot' },
      h('div', { className: 'pb-folder-current', title: path }, path),
      h(
        'div',
        { className: 'pb-row' },
        h(Btn, { onClick: onClose }, t('common.cancel')),
        h(Btn, { variant: 'primary', disabled: !path, onClick: () => onPick(path) }, t('topic.chooseFolder')),
      ),
    ),
  );
}