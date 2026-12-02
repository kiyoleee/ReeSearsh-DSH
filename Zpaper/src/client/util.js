export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function formatAuthors(creators, limit = 4) {
  const names = (creators ?? []).map((creator) => creator.name).filter(Boolean);
  if (names.length === 0) return '';
  if (names.length <= limit) return names.join(', ');
  return `${names.slice(0, limit).join(', ')} 等`;
}

export function initials(name) {
  const value = String(name ?? '').trim();
  if (!value) return '?';
  const parts = value.split(/\s+/u);
  if (parts.length === 1) return value.slice(0, 1).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function humanBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '';
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

export function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function articleHref(doi, url) {
  if (doi) return `https://doi.org/${doi}`;
  if (url && /^https?:/iu.test(url)) return url;
  return undefined;
}

export function textOfNote(html) {
  const text = String(html ?? '')
    .replace(/<br\s*\/?>/giu, '\n')
    .replace(/<\/(?:p|div|li|h\d)>/giu, '\n')
    .replace(/<[^>]+>/gu, ' ')
    .replace(/&nbsp;/gu, ' ')
    .replace(/&amp;/gu, '&')
    .replace(/&lt;/gu, '<')
    .replace(/&gt;/gu, '>')
    .replace(/&quot;/gu, '"')
    .replace(/&#39;/gu, "'")
    .replace(/[ \t]+/gu, ' ')
    .replace(/\n\s+/gu, '\n')
    .trim();
  return text;
}

/** Find glossary candidates in the paper fulltext. */
export function extractGlossary(fulltext) {
  const text = String(fulltext ?? '').replace(/\s+/gu, ' ');
  if (text.length < 200) return [];
  const results = new Map();
  const add = (term, short, definition) => {
    const normalized = term.trim().replace(/[.,;:]$/u, '');
    if (normalized.length < 2 || normalized.length > 64) return;
    const key = (short || normalized).toLowerCase();
    if (results.has(key)) return;
    results.set(key, {
      term: normalized,
      short: short || '',
      definition: definition.trim().replace(/\s+/gu, ' ').slice(0, 240),
    });
  };

  const acronym = /([A-Z][A-Za-z0-9-]*(?:\s+[A-Z][A-Za-z0-9-]*){0,5})\s*\(([A-Z][A-Z0-9-]{1,10})\)/gu;
  for (const match of text.matchAll(acronym)) {
    const term = match[1];
    const short = match[2];
    if (short.length < 2 || /^(?:PDF|URL|DOI|ISBN|IEEE|ACM|FIG|TABLE|EQ)$/u.test(short)) continue;
    if (!/[A-Z]{2,}/u.test(short) && short.length < 3) continue;
    const index = match.index ?? 0;
    const definition = text.slice(Math.max(0, index - 80), Math.min(text.length, index + term.length + short.length + 120));
    add(term, short, definition);
  }

  const reverse = /\(([A-Z][A-Z0-9-]{1,10})\)\s*([A-Z][A-Za-z0-9-]*(?:\s+[A-Za-z0-9-]+){0,5})/gu;
  for (const match of text.matchAll(reverse)) add(match[2], match[1], match[0]);

  const definition = /\b([A-Z][A-Za-z0-9-]*(?:\s+[A-Za-z0-9-]+){0,4})\s+(?:is|are|refers to|denotes|means|we define)\s+(?:a|an|the)?\s*([^.]{20,180}\.)/gu;
  for (const match of text.matchAll(definition)) add(match[1], '', `${match[1]} ${match[0].slice(match[1].length)}`);

  const steps = [];
  const stepPattern = /(?:^|\s)(?:Step\s+(\d+)[:.]\s*|(\d+)[.)]\s+)([A-Z][^.]{25,220}\.)/gu;
  for (const match of text.matchAll(stepPattern)) {
    steps.push({
      term: `Step ${match[1] ?? match[2]}`,
      short: match[1] ?? match[2],
      definition: match[3].trim(),
    });
    if (steps.length >= 12) break;
  }

  if (results.size < 6) {
    const keywords = new Map();
    const phrase = /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b/gu;
    for (const match of text.matchAll(phrase)) {
      if (keywords.has(match[1])) continue;
      keywords.set(match[1], true);
      if (keywords.size >= 18) break;
    }
    for (const term of keywords.keys()) add(term, '', `论文中的高频术语：${term}`);
  }
  return [...results.values(), ...steps].slice(0, 32);
}
