import {
  createElement as h,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as pdfjsLib from 'pdfjs-dist/build/pdf.mjs';
import { api } from './api.js';
import {
  AlertIcon,
  ArrowLeftIcon,
  BookmarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  CopyIcon,
  HighlighterIcon,
  MinusIcon,
  PlusIcon,
  QuoteIcon,
  RefreshIcon,
  SparkIcon,
  TranslateIcon,
  TrashIcon,
  EditIcon,
} from './icons.jsx';
import { annotationRects } from './annotations.js';
import { clamp } from './util.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = api.workerUrl;

const HIGHLIGHT_COLORS = ['#ffd400', '#a8e6a3', '#9dd7ff', '#ffb3c7', '#d7c4ff'];
const MAX_CANVAS_PIXELS = 16_777_216;

function currentPageFromScroll(scroller, pageEls) {
  const top = scroller.scrollTop + 90;
  let current = 1;
  for (const [number, element] of pageEls) {
    if (element.offsetTop <= top) current = number;
    else break;
  }
  return current;
}

function normalizeSelection(pageElement) {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return undefined;
  const range = selection.getRangeAt(0);
  if (!pageElement.contains(range.startContainer) || !pageElement.contains(range.endContainer)) return undefined;
  const quote = selection.toString().replace(/\s+/gu, ' ').trim();
  if (quote.length < 2) return undefined;
  const pageRect = pageElement.getBoundingClientRect();
  if (pageRect.width <= 0 || pageRect.height <= 0) return undefined;
  const rects = [];
  for (const rect of range.getClientRects()) {
    const left = Math.max(rect.left, pageRect.left);
    const top = Math.max(rect.top, pageRect.top);
    const right = Math.min(rect.right, pageRect.right);
    const bottom = Math.min(rect.bottom, pageRect.bottom);
    if (right - left < 1 || bottom - top < 1) continue;
    rects.push({
      x: clamp((left - pageRect.left) / pageRect.width, 0, 1),
      y: clamp((top - pageRect.top) / pageRect.height, 0, 1),
      w: clamp((right - left) / pageRect.width, 0, 1),
      h: clamp((bottom - top) / pageRect.height, 0, 1),
    });
  }
  if (rects.length === 0) return undefined;
  const last = rects[rects.length - 1];
  return {
    page: Number(pageElement.dataset.pageNumber) - 1,
    rects,
    quote,
    anchorX: pageRect.left + last.x * pageRect.width + (last.w * pageRect.width) / 2,
    anchorY: pageRect.top + last.y * pageRect.height,
  };
}

function AnnotationLayer({ annotations, pageIndex, pageWidth, pageHeight, transform, onActivate }) {
  const placed = useMemo(() => {
    const list = [];
    for (const annotation of annotations) {
      if (annotation.page !== pageIndex) continue;
      const rects = annotationRects(annotation, transform, pageWidth, pageHeight);
      for (const [index, rect] of rects.entries()) list.push({ annotation, rect, index });
    }
    return list;
  }, [annotations, pageIndex, pageWidth, pageHeight, transform]);

  return h(
    'div',
    { className: 'zr-anno-layer' },
    placed.map(({ annotation, rect, index }) =>
      h('div', {
        key: `${annotation.id}-${index}`,
        className: `zr-anno ${annotation.source === 'zotero' ? 'zotero' : ''} ${annotation.note || annotation.comment ? 'note' : ''}`,
        style: {
          left: `${rect.x * 100}%`,
          top: `${rect.y * 100}%`,
          width: `${Math.max(rect.w * 100, 0.5)}%`,
          height: `${Math.max(rect.h * 100, 0.4)}%`,
          background: annotation.color ?? '#ffd400',
          opacity: annotation.source === 'zotero' ? 0.42 : 0.34,
          borderBottom: annotation.type === 'underline' ? `2px solid ${annotation.color ?? '#ffd400'}` : undefined,
        },
        title: annotation.quote || annotation.comment || '',
        onClick: (event) => {
          event.stopPropagation();
          onActivate(annotation, event.clientX, event.clientY);
        },
      }),
    ),
  );
}

export function PdfViewer({
  pdfKey,
  annotations,
  initialPage = 0,
  jumpRequest,
  onPageChange,
  onAddAnnotation,
  onExplain,
  onAddTerm,
  onTranslate,
  onCloseTranslate,
  translate,
  onUpdateAnnotation,
  onDeleteAnnotation,
  t,
}) {
  const scrollerRef = useRef(null);
  const pdfRef = useRef(undefined);
  const pageElsRef = useRef(new Map());
  const dimsRef = useRef([]);
  const textCacheRef = useRef(new Map());
  const renderedRef = useRef(new Map());
  const generationRef = useRef(0);
  const [doc, setDoc] = useState(undefined);
  const [dims, setDims] = useState([]);
  const [fitScale, setFitScale] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [currentPage, setCurrentPage] = useState((initialPage ?? 0) + 1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selection, setSelection] = useState(undefined);
  const [noteMode, setNoteMode] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [activeAnnotation, setActiveAnnotation] = useState(undefined);
  const [editingNote, setEditingNote] = useState('');
  // The dismissal handler is bound once, so it reads this ref for the current
  // parent-owned close callback.
  const onCloseTranslateRef = useRef(onCloseTranslate);
  onCloseTranslateRef.current = onCloseTranslate;
  const [renderedTick, setRenderedTick] = useState(0);
  const [retryToken, setRetryToken] = useState(0);

  const displayScale = Math.max(0.15, fitScale * zoom);
  const pageWidth = dims[0]?.width ?? 612;
  const pageCount = dims.length;

  useEffect(() => {
    if (!pdfKey) return undefined;
    let cancelled = false;
    const generation = ++generationRef.current;
    setLoading(true);
    setError('');
    setDoc(undefined);
    setDims([]);
    renderedRef.current.clear();
    textCacheRef.current.clear();
    const task = pdfjsLib.getDocument({
      url: api.pdfUrl(pdfKey),
      withCredentials: true,
      isEvalSupported: false,
    });
    task.promise
      .then(async (loaded) => {
        if (cancelled || generation !== generationRef.current) {
          await loaded.destroy();
          return;
        }
        pdfRef.current = loaded;
        const pages = await Promise.all(
          Array.from({ length: loaded.numPages }, async (_, index) => {
            const page = await loaded.getPage(index + 1);
            const viewport = page.getViewport({ scale: 1 });
            return {
              width: viewport.width,
              height: viewport.height,
              rotation: viewport.rotation,
              // Kept at scale 1: annotation rects become page fractions, which
              // are independent of the display scale.
              transform: viewport.transform,
            };
          }),
        );
        if (cancelled || generation !== generationRef.current) return;
        dimsRef.current = pages;
        setDims(pages);
        setDoc(loaded);
        setLoading(false);
        setCurrentPage(clamp((initialPage ?? 0) + 1, 1, pages.length));
      })
      .catch((reason) => {
        if (cancelled) return;
        setLoading(false);
        setError(reason?.message ?? String(reason));
      });
    return () => {
      cancelled = true;
      if (pdfRef.current) {
        pdfRef.current.destroy().catch(() => {});
        pdfRef.current = undefined;
      }
    };
    // initialPage is intentionally read only when a new PDF is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfKey, retryToken]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return undefined;
    const measure = () => {
      const available = Math.max(180, scroller.clientWidth - 40);
      const base = dimsRef.current[0]?.width ?? 612;
      setFitScale(clamp(available / base, 0.15, 3));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [pdfKey]);

  const scrollToPage = useCallback((pageNumber, smooth = true) => {
    const scroller = scrollerRef.current;
    const element = pageElsRef.current.get(pageNumber);
    if (!scroller || !element) return;
    scroller.scrollTo({ top: Math.max(0, element.offsetTop - 14), behavior: smooth ? 'smooth' : 'auto' });
    setCurrentPage(pageNumber);
  }, []);

  useEffect(() => {
    if (!doc || dims.length === 0) return;
    const target = clamp((initialPage ?? 0) + 1, 1, dims.length);
    if (target <= 1) return;
    const timer = setTimeout(() => scrollToPage(target, false), 60);
    return () => clearTimeout(timer);
  }, [doc, dims.length, initialPage, scrollToPage]);

  const findQuotePage = useCallback(async (quote) => {
    if (!doc || !quote) return undefined;
    const needle = quote.replace(/\s+/gu, ' ').trim().slice(0, 120).toLowerCase();
    if (needle.length < 4) return undefined;
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      let text = textCacheRef.current.get(pageNumber);
      if (!text) {
        const page = await doc.getPage(pageNumber);
        const content = await page.getTextContent();
        text = content.items.map((item) => item.str ?? '').join(' ');
        textCacheRef.current.set(pageNumber, text);
      }
      if (text.replace(/\s+/gu, ' ').toLowerCase().includes(needle)) return pageNumber;
    }
    return undefined;
  }, [doc]);

  useEffect(() => {
    if (!doc || !jumpRequest) return;
    let cancelled = false;
    const run = async () => {
      let pageNumber = Number(jumpRequest.page ?? 0) + 1;
      if (jumpRequest.quote) {
        const found = await findQuotePage(jumpRequest.quote);
        if (found) pageNumber = found;
      }
      if (cancelled) return;
      if (pageNumber >= 1 && pageNumber <= doc.numPages) {
        // Wait one frame for page shells to receive their measured size.
        requestAnimationFrame(() => scrollToPage(pageNumber));
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [doc, jumpRequest?.nonce, findQuotePage, scrollToPage]);

  useEffect(() => {
    if (!doc || dims.length === 0) return;
    const scroller = scrollerRef.current;
    if (!scroller) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const pageNumber = Number(entry.target.dataset.pageNumber);
          renderPage(pageNumber);
        }
      },
      { root: scroller, rootMargin: '900px 0px', threshold: 0 },
    );
    for (const element of pageElsRef.current.values()) observer.observe(element);
    renderPage(currentPage);
    return () => observer.disconnect();
    // renderPage is stable for this doc/scale combination.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, dims, displayScale]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return undefined;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const page = currentPageFromScroll(scroller, pageElsRef.current);
        if (page !== currentPage) {
          setCurrentPage(page);
          onPageChange?.(page - 1);
        }
        if (selection) setSelection(undefined);
        if (activeAnnotation) setActiveAnnotation(undefined);
      });
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [currentPage, onPageChange, selection, activeAnnotation]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return undefined;
    const handler = () => {
      const pageElement = Array.from(pageElsRef.current.values()).find((element) => {
        const selection = window.getSelection();
        return selection?.anchorNode && element.contains(selection.anchorNode);
      }) ?? Array.from(pageElsRef.current.values()).find((element) => element.contains(document.activeElement));
      if (!pageElement) return;
      const next = normalizeSelection(pageElement);
      if (next) {
        setSelection(next);
        setNoteMode(false);
        setNoteDraft('');
      }
    };
    const clearIfOutside = (event) => {
      if (!(event.target instanceof Element)) return;
      // Clicks inside our own floating UI must not dismiss it.
      if (event.target.closest('.zr-sel-toolbar, .zr-anno-pop, .zr-translate-pop')) return;
      // Anywhere else - including blank space in the PDF - dismisses the
      // selection toolbar. A drag that selects text re-opens it on mouseup.
      setSelection(undefined);
      setNoteMode(false);
      setNoteDraft('');
      setActiveAnnotation(undefined);
      // The translation popover lives in the parent, so close it through the
      // latest callback rather than the one captured at mount.
      onCloseTranslateRef.current?.();
    };
    const keyHandler = (event) => {
      if (event.key === 'Escape') {
        setSelection(undefined);
        setActiveAnnotation(undefined);
        onCloseTranslateRef.current?.();
        window.getSelection()?.removeAllRanges();
      }
    };
    scroller.addEventListener('mouseup', handler);
    scroller.addEventListener('keyup', handler);
    document.addEventListener('mousedown', clearIfOutside);
    document.addEventListener('keydown', keyHandler);
    return () => {
      scroller.removeEventListener('mouseup', handler);
      scroller.removeEventListener('keyup', handler);
      document.removeEventListener('mousedown', clearIfOutside);
      document.removeEventListener('keydown', keyHandler);
    };
  }, []);

  const renderPage = useCallback(async (pageNumber) => {
    const loaded = pdfRef.current;
    const element = pageElsRef.current.get(pageNumber);
    if (!loaded || !element) return;
    const token = `${displayScale}`;
    const previous = renderedRef.current.get(pageNumber);
    if (previous === token) return;
    renderedRef.current.set(pageNumber, token);
    const container = element.querySelector('.zr-page-canvas');
    if (!container) return;
    try {
      const page = await loaded.getPage(pageNumber);
      const viewport = page.getViewport({ scale: displayScale });
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      let ratio = dpr;
      if (viewport.width * viewport.height * ratio * ratio > MAX_CANVAS_PIXELS) {
        ratio = Math.sqrt(MAX_CANVAS_PIXELS / (viewport.width * viewport.height));
      }
      container.replaceChildren();
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width * ratio));
      canvas.height = Math.max(1, Math.floor(viewport.height * ratio));
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      container.appendChild(canvas);
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('Canvas 2D is not available');
      const renderTask = page.render({
        canvasContext: context,
        viewport,
        transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
      });
      await renderTask.promise;
      if (renderedRef.current.get(pageNumber) !== token) return;
      const textDiv = document.createElement('div');
      textDiv.className = 'zr-textLayer';
      textDiv.style.setProperty('--total-scale-factor', String(displayScale));
      textDiv.style.setProperty('--scale-round-x', '1px');
      textDiv.style.setProperty('--scale-round-y', '1px');
      container.appendChild(textDiv);
      const textLayer = new pdfjsLib.TextLayer({
        textContentSource: page.streamTextContent(),
        container: textDiv,
        viewport,
      });
      await textLayer.render();
      element.querySelector('.zr-pdf-placeholder')?.remove();
      setRenderedTick((value) => value + 1);
    } catch (reason) {
      if (reason?.name === 'RenderingCancelledException') return;
      if (renderedRef.current.get(pageNumber) === token) {
        renderedRef.current.delete(pageNumber);
      }
      console.warn('[zotero-reader] page render failed', pageNumber, reason);
    }
  }, [displayScale]);

  const pageElements = useMemo(() => {
    if (dims.length === 0) return [];
    return dims.map((dimension, index) => {
      const number = index + 1;
      const width = Math.max(120, dimension.width * displayScale);
      const height = Math.max(160, dimension.height * displayScale);
      return h(
        'div',
        {
          key: number,
          className: 'zr-pdf-page',
          'data-page-number': number,
          style: { width: `${width}px`, height: `${height}px` },
          ref: (element) => {
            if (element) pageElsRef.current.set(number, element);
            else pageElsRef.current.delete(number);
          },
        },
        h('div', { className: 'zr-page-canvas', style: { position: 'absolute', inset: 0 } }),
        h(AnnotationLayer, {
          annotations,
          pageIndex: index,
          pageWidth: dimension.width,
          pageHeight: dimension.height,
          transform: dimension.transform,
          onActivate: (annotation, x, y) => setActiveAnnotation({ annotation, x, y }),
        }),
        h('div', { className: 'zr-pdf-placeholder' }, `${number}`),
      );
    });
  }, [dims, displayScale, annotations]);

  const closeSelection = () => {
    setSelection(undefined);
    setNoteMode(false);
    setNoteDraft('');
    window.getSelection()?.removeAllRanges();
  };

  const saveHighlight = async (color) => {
    if (!selection) return;
    const pending = selection;
    closeSelection();
    await onAddAnnotation?.({
      type: 'highlight',
      color,
      page: pending.page,
      rects: pending.rects,
      quote: pending.quote,
      note: noteDraft.trim(),
    });
  };

  const saveSelectionNote = async () => {
    if (!selection || noteDraft.trim() === '') return;
    const pending = selection;
    const note = noteDraft.trim();
    closeSelection();
    await onAddAnnotation?.({
      type: 'note',
      color: HIGHLIGHT_COLORS[0],
      page: pending.page,
      rects: pending.rects,
      quote: pending.quote,
      note,
    });
  };

  const saveEditedNote = async () => {
    if (!activeAnnotation) return;
    const current = activeAnnotation.annotation;
    const note = editingNote.trim();
    if (note === (current.note ?? current.comment ?? '')) {
      setActiveAnnotation(undefined);
      return;
    }
    await onUpdateAnnotation?.(current.id, { note });
    setActiveAnnotation(undefined);
  };

  const toolbarStyle = selection
    ? {
        left: `${clamp(selection.anchorX, 140, window.innerWidth - 140)}px`,
        top: `${Math.max(86, selection.anchorY - 8)}px`,
      }
    : undefined;

  return h(
    'div',
    { className: 'zr-pdf' },
    h(
      'div',
      { className: 'zr-pdf-bar' },
      h('button', {
        type: 'button',
        className: 'zr-btn icon small',
        title: t('paper.prevPage'),
        disabled: currentPage <= 1,
        onClick: () => scrollToPage(Math.max(1, currentPage - 1)),
      }, h(ChevronLeftIcon, { size: 14 })),
      h('input', {
        className: 'zr-page-input',
        value: currentPage,
        inputMode: 'numeric',
        'aria-label': t('paper.jumpPage'),
        onChange: (event) => {
          const value = Number(event.target.value);
          if (Number.isInteger(value) && value >= 1 && value <= pageCount) setCurrentPage(value);
        },
        onKeyDown: (event) => {
          if (event.key !== 'Enter') return;
          const value = Number(event.currentTarget.value);
          if (Number.isInteger(value) && value >= 1 && value <= pageCount) scrollToPage(value);
        },
      }),
      h('span', { className: 'zr-faint' }, `/ ${pageCount || '—'}`),
      h('button', {
        type: 'button',
        className: 'zr-btn icon small',
        title: t('paper.nextPage'),
        disabled: pageCount === 0 || currentPage >= pageCount,
        onClick: () => scrollToPage(Math.min(pageCount, currentPage + 1)),
      }, h(ChevronRightIcon, { size: 14 })),
      h('div', { style: { width: 1, height: 16, background: 'var(--zr-border)', margin: '0 4px' } }),
      h('button', {
        type: 'button',
        className: 'zr-btn icon small',
        title: t('paper.zoomOut'),
        onClick: () => setZoom((value) => clamp(Number((value - 0.1).toFixed(2)), 0.5, 3)),
      }, h(MinusIcon, { size: 14 })),
      h('span', { className: 'zr-zoom-label' }, `${Math.round(displayScale * 100)}%`),
      h('button', {
        type: 'button',
        className: 'zr-btn icon small',
        title: t('paper.zoomIn'),
        onClick: () => setZoom((value) => clamp(Number((value + 0.1).toFixed(2)), 0.5, 3)),
      }, h(PlusIcon, { size: 14 })),
      h('button', {
        type: 'button',
        className: 'zr-btn small',
        title: t('paper.fit'),
        onClick: () => setZoom(1),
      }, t('paper.fit')),
      h('div', { style: { flex: 1 } }),
      h('span', { className: 'zr-faint zr-small' }, t('paper.selectHint')),
    ),
    h(
      'div',
      { className: 'zr-pdf-scroll', ref: scrollerRef, tabIndex: 0 },
      loading
        ? h('div', { className: 'zr-pdf-loading' }, h(SparkIcon, { size: 22, className: 'zr-spin' }), h('span', null, t('paper.reading')))
        : error
          ? h(
              'div',
              { className: 'zr-pdf-error' },
              h(AlertIcon, { size: 24 }),
              h('h3', null, t('paper.pdfError')),
              h('p', null, error),
              h('button', {
                type: 'button',
                className: 'zr-btn outline',
                onClick: () => {
                  setError('');
                  setRetryToken((value) => value + 1);
                },
              }, t('common.retry')),
            )
          : h('div', { className: 'zr-pdf-pages' }, pageElements),
    ),
    selection && h(
      'div',
      { className: 'zr-sel-toolbar', style: toolbarStyle, onMouseDown: (event) => event.stopPropagation() },
      noteMode
        ? h(
            'div',
            { className: 'zr-note-editor' },
            h('div', { className: 'zr-note-quote zr-small', style: { maxHeight: 50, overflow: 'auto' } }, selection.quote),
            h('textarea', {
              className: 'zr-textarea',
              autoFocus: true,
              value: noteDraft,
              placeholder: t('notes.newPlaceholder'),
              onChange: (event) => setNoteDraft(event.target.value),
            }),
            h(
              'div',
              { className: 'zr-note-editor-row' },
              h('button', { type: 'button', className: 'zr-btn small', onClick: () => setNoteMode(false) }, t('common.cancel')),
              h('button', { type: 'button', className: 'zr-btn primary small', disabled: noteDraft.trim() === '', onClick: saveSelectionNote }, t('common.save')),
            ),
          )
        : [
            ...HIGHLIGHT_COLORS.map((color) =>
              h('button', {
                key: color,
                type: 'button',
                className: 'zr-color',
                style: { background: color },
                title: `${t('common.highlight')} ${color}`,
                onClick: () => saveHighlight(color),
              }),
            ),
            h('span', { key: 'd', className: 'zr-toolbar-divider' }),
            h('button', {
              key: 'n',
              type: 'button',
              className: 'zr-btn small',
              onClick: () => setNoteMode(true),
            }, h(HighlighterIcon, { size: 13 }), t('common.note')),
            h('button', {
              key: 'e',
              type: 'button',
              className: 'zr-btn small',
              onClick: () => {
                const quote = selection.quote;
                closeSelection();
                onExplain?.(quote);
              },
            }, h(SparkIcon, { size: 13 }), t('common.explain')),
            h('button', {
              key: 'g',
              type: 'button',
              className: 'zr-btn small',
              title: t('terms.addFromSelection'),
              onClick: () => {
                const quote = selection.quote;
                const page = selection.page;
                closeSelection();
                onAddTerm?.({ quote, page });
              },
            }, h(BookmarkIcon, { size: 13 }), t('terms.addShort')),
            h('button', {
              key: 't',
              type: 'button',
              className: 'zr-btn small',
              title: t('common.translate'),
              onClick: () => {
                const pending = selection;
                // Keep the passage selectable but get the toolbar out of the way.
                setSelection(undefined);
                onTranslate?.({
                  quote: pending.quote,
                  page: pending.page,
                  anchorX: pending.anchorX,
                  anchorY: pending.anchorY,
                });
              },
            }, h(TranslateIcon, { size: 13 }), t('common.translate')),
            h('button', {
              key: 'x',
              type: 'button',
              className: 'zr-btn icon small',
              title: t('common.close'),
              onClick: closeSelection,
            }, h(CloseIcon, { size: 13 })),
          ],
    ),
    translate && h(
      'div',
      {
        className: 'zr-translate-pop',
        style: {
          left: `${clamp(translate.anchorX - 150, 8, window.innerWidth - 320)}px`,
          top: `${Math.min(window.innerHeight - 260, Math.max(70, translate.anchorY + 14))}px`,
        },
        onMouseDown: (event) => event.stopPropagation(),
      },
      h(
        'div',
        { className: 'zr-translate-head' },
        h(TranslateIcon, { size: 13 }),
        h('span', { className: 'zr-translate-title' }, t('translate.title')),
        h('div', { style: { flex: 1 } }),
        h('button', {
          type: 'button',
          className: 'zr-btn icon small',
          title: t('common.close'),
          onClick: () => onCloseTranslate?.(),
        }, h(CloseIcon, { size: 13 })),
      ),
      h('div', { className: 'zr-translate-quote' }, translate.quote),
      h(
        'div',
        { className: 'zr-translate-body' },
        translate.error
          ? h('div', { className: 'zr-error-box' }, h(AlertIcon, { size: 14 }), h('span', null, translate.error))
          : translate.content
            ? h('div', { className: 'zr-translate-text' }, translate.content)
            : h(
                'div',
                { className: 'zr-faint zr-small', style: { display: 'flex', alignItems: 'center', gap: 6 } },
                h(SparkIcon, { size: 13, className: 'zr-spin' }),
                t('translate.running'),
              ),
      ),
      !translate.running
        ? h(
            'div',
            { className: 'zr-translate-actions' },
            translate.error
              ? h('button', {
                  type: 'button',
                  className: 'zr-btn small',
                  onClick: () => onTranslate?.({
                    quote: translate.quote,
                    page: translate.page,
                    anchorX: translate.anchorX,
                    anchorY: translate.anchorY,
                  }),
                }, h(RefreshIcon, { size: 12 }), t('translate.retry'))
              : null,
            translate.content
              ? h('button', {
                  type: 'button',
                  className: 'zr-btn small',
                  onClick: async () => {
                    try {
                      await navigator.clipboard.writeText(translate.content);
                    } catch {
                      // Copying is best-effort; the text stays on screen.
                    }
                  },
                }, h(CopyIcon, { size: 12 }), t('translate.copy'))
              : null,
          )
        : null,
    ),
    activeAnnotation && h(
      'div',
      {
        className: 'zr-anno-pop',
        style: {
          left: `${clamp(activeAnnotation.x + 10, 8, window.innerWidth - 300)}px`,
          top: `${Math.min(window.innerHeight - 220, activeAnnotation.y + 10)}px`,
        },
        onMouseDown: (event) => event.stopPropagation(),
      },
      h('div', { className: 'zr-anno-pop-quote' }, activeAnnotation.annotation.quote || activeAnnotation.annotation.comment),
      activeAnnotation.annotation.source === 'zotero'
        ? h('div', { className: 'zr-anno-pop-note' }, activeAnnotation.annotation.comment || activeAnnotation.annotation.quote)
        : editingNote !== ''
          ? h('textarea', {
              className: 'zr-textarea',
              autoFocus: true,
              value: editingNote,
              onChange: (event) => setEditingNote(event.target.value),
            })
          : h('div', { className: 'zr-anno-pop-note' }, activeAnnotation.annotation.note || t('common.empty')),
      h(
        'div',
        { className: 'zr-anno-pop-meta' },
        h('span', { className: 'zr-chip brand' }, activeAnnotation.annotation.source === 'zotero' ? 'Zotero' : '本地'),
        h('span', null, t('notes.page', { page: activeAnnotation.annotation.page + 1 })),
        activeAnnotation.annotation.source === 'zotero' ? h('span', null, t('notes.readOnly')) : null,
      ),
      h(
        'div',
        { className: 'zr-anno-pop-actions' },
        activeAnnotation.annotation.source === 'zotero'
          ? h('button', { type: 'button', className: 'zr-btn small', onClick: () => setActiveAnnotation(undefined) }, t('common.close'))
          : [
              editingNote === ''
                ? h('button', {
                    key: 'edit',
                    type: 'button',
                    className: 'zr-btn small',
                    onClick: () => setEditingNote(activeAnnotation.annotation.note ?? ''),
                  }, h(EditIcon, { size: 13 }), t('common.edit'))
                : h('button', {
                    key: 'save',
                    type: 'button',
                    className: 'zr-btn primary small',
                    onClick: saveEditedNote,
                  }, t('common.save')),
              h('button', {
                key: 'delete',
                type: 'button',
                className: 'zr-btn small danger',
                onClick: async () => {
                  await onDeleteAnnotation?.(activeAnnotation.annotation.id);
                  setActiveAnnotation(undefined);
                },
              }, h(TrashIcon, { size: 13 }), t('common.delete')),
              h('button', {
                key: 'close',
                type: 'button',
                className: 'zr-btn small',
                onClick: () => setActiveAnnotation(undefined),
              }, t('common.close')),
            ],
      ),
    ),
  );
}
