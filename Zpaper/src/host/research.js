/** External background discovery: OpenAlex metadata, citations and GitHub repositories. */
import {
  dedupeBy,
  extractArxiv,
  extractDoi,
  fetchJson,
  reconstructAbstract,
  stableId,
  stripHtml,
  titleSimilarity,
  truncate,
} from './util.js';
import { ZoteroClient } from './zotero.js';

const OPENALEX = 'https://api.openalex.org';
const CROSSREF = 'https://api.crossref.org';
const GITHUB = 'https://api.github.com';

function stripOpenAlexId(id) {
  return String(id ?? '').split('/').pop();
}

function authorList(authorships, limit = 20) {
  return (authorships ?? []).slice(0, limit).map((entry) => ({
    name: entry?.author?.display_name ?? entry?.raw_author_name ?? 'Unknown',
    position: entry?.author_position,
    corresponding: entry?.is_corresponding === true,
    orcid: entry?.author?.orcid ?? undefined,
    institutions: dedupeBy(
      (entry?.institutions ?? []).map((institution) => ({
        name: institution?.display_name,
        country: institution?.country_code,
        ror: institution?.ror,
      })).filter((institution) => institution.name),
      (institution) => institution.name,
    ),
    affiliations: (entry?.raw_affiliation_strings ?? []).slice(0, 4),
  }));
}

function compactWork(work, relation) {
  if (!work) return undefined;
  const venue = work.primary_location?.source?.display_name
    ?? work.primary_location?.source?.host_organization_name
    ?? work.host_venue?.display_name
    ?? '';
  const doi = typeof work.doi === 'string' ? work.doi.replace(/^https?:\/\/doi\.org\//iu, '') : undefined;
  return {
    id: work.id,
    openAlexId: stripOpenAlexId(work.id),
    relation,
    title: work.title ?? work.display_name ?? '(untitled)',
    year: work.publication_year,
    doi,
    url: work.primary_location?.landing_page_url ?? (doi ? `https://doi.org/${doi}` : work.id),
    venue,
    citedBy: work.cited_by_count ?? 0,
    type: work.type,
    authors: authorList(work.authorships, 8),
    abstract: truncate(stripHtml(reconstructAbstract(work.abstract_inverted_index)), 1400),
    openAccess: work.open_access?.is_oa === true,
    pdfUrl: work.best_oa_location?.pdf_url ?? work.primary_location?.pdf_url ?? undefined,
  };
}

function topicOf(work) {
  const topic = work?.primary_topic;
  if (!topic) return undefined;
  return {
    name: topic.display_name,
    field: topic.field?.display_name,
    subfield: topic.subfield?.display_name,
    domain: topic.domain?.display_name,
    score: topic.score,
  };
}

function keywordsOf(work) {
  return (work?.keywords ?? [])
    .slice()
    .sort((left, right) => (right.score ?? 0) - (left.score ?? 0))
    .slice(0, 12)
    .map((keyword) => keyword.display_name)
    .filter(Boolean);
}

function titleQueries(detail) {
  const item = detail?.item ?? {};
  const title = String(item.title ?? '').replace(/[“”"]/gu, '').trim();
  const withoutSubtitle = title.split(/[:：]/u)[0]?.trim();
  return [...new Set([title, withoutSubtitle].filter((value) => value && value.length > 8))];
}

function extractGithubUrls(text) {
  const urls = new Set();
  const pattern = /https?:\/\/(?:www\.)?github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/gu;
  for (const match of String(text ?? '').matchAll(pattern)) {
    urls.add(match[0].replace(/[.,;:)\]}>]+$/u, ''));
  }
  return [...urls];
}

function repoKeywords(item, fulltext) {
  const stop = new Set([
    'a', 'an', 'the', 'of', 'for', 'and', 'or', 'in', 'on', 'with', 'to', 'from', 'via', 'using', 'towards',
    'paper', 'preprint', 'arxiv', 'we', 'our', 'this', 'that', 'is', 'are', 'be', 'can', 'by', 'as', 'at',
  ]);
  const source = `${item.title ?? ''} ${item.abstractNote ?? ''}`.slice(0, 4000);
  const words = source
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/gu, ' ')
    .split(/\s+/u)
    .filter((word) => word.length > 3 && !stop.has(word));
  return [...new Set(words)].slice(0, 8);
}

export class ResearchService {
  constructor(config = {}) {
    this.timeout = Number(config.researchTimeoutMs) > 0 ? Number(config.researchTimeoutMs) : 12000;
    this.cache = new Map();
    this.workCache = new Map();
  }

  cacheGet(key) {
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    if (Date.now() - entry.time > 60 * 60 * 1000) {
      this.cache.delete(key);
      return undefined;
    }
    return entry.value;
  }

  cacheSet(key, value) {
    this.cache.set(key, { time: Date.now(), value });
    if (this.cache.size > 80) this.cache.delete(this.cache.keys().next().value);
  }

  async openAlex(path, signal) {
    const url = path.startsWith('http') ? path : `${OPENALEX}${path}`;
    return fetchJson(url, { timeout: this.timeout, signal });
  }

  async resolveWork(detail, signal) {
    const item = detail?.item ?? {};
    const cacheKey = stableId('work', item.key, item.title);
    if (this.workCache.has(cacheKey)) return this.workCache.get(cacheKey);
    const doi = extractDoi(item);
    const arxiv = extractArxiv(item);
    const queries = [];

    if (doi) {
      queries.push(
        `${OPENALEX}/works?filter=${encodeURIComponent(`doi:${doi}`)}&per-page=1`,
      );
    }
    if (arxiv) {
      queries.push(
        `${OPENALEX}/works?filter=${encodeURIComponent(`doi:10.48550/arxiv.${arxiv}`)}&per-page=1`,
      );
    }
    for (const query of titleQueries(detail)) {
      queries.push(`${OPENALEX}/works?search=${encodeURIComponent(query)}&per-page=5`);
    }

    for (const url of queries) {
      try {
        const result = await this.openAlex(url, signal);
        const candidates = result?.results ?? [];
        const selected = candidates.find((candidate) => {
          if (!candidate?.title) return false;
          return titleSimilarity(candidate.title, item.title) >= 0.45
            || (doi && String(candidate.doi ?? '').toLowerCase().includes(doi.toLowerCase()));
        }) ?? candidates[0];
        if (selected) {
          const value = { work: selected, resolvedBy: url.includes('search=') ? 'title' : 'doi' };
          this.workCache.set(cacheKey, value);
          return value;
        }
      } catch (error) {
        if (error?.status === 429) break;
      }
    }
    return undefined;
  }

  async batchWorks(ids, signal, relation) {
    const values = ids.map(stripOpenAlexId).filter(Boolean).slice(0, 30);
    if (values.length === 0) return [];
    const url = `${OPENALEX}/works?filter=${encodeURIComponent(`openalex_id:${values.join('|')}`)}&per-page=50&select=id,doi,title,publication_year,cited_by_count,type,authorships,primary_location,best_oa_location,open_access,abstract_inverted_index`;
    try {
      const result = await this.openAlex(url, signal);
      return (result?.results ?? []).map((work) => compactWork(work, relation)).filter(Boolean);
    } catch {
      return [];
    }
  }

  async crossrefReferences(doi, signal) {
    if (!doi) return [];
    try {
      const result = await fetchJson(`${CROSSREF}/works/${encodeURIComponent(doi)}`, {
        timeout: this.timeout,
        signal,
      });
      const references = result?.message?.reference ?? [];
      return references.slice(0, 40).map((reference, index) => ({
        id: `crossref-${index}`,
        relation: 'reference',
        title: reference['article-title'] ?? reference.unstructured?.split('.')[0] ?? '',
        year: reference.year ? Number(reference.year) : undefined,
        doi: reference.DOI,
        url: reference.DOI ? `https://doi.org/${reference.DOI}` : undefined,
        authors: (reference.author ? [reference.author] : []).map((name) => ({ name })),
        abstract: '',
        source: 'Crossref',
      }));
    } catch {
      return [];
    }
  }

  async githubRepos(detail, fulltext, signal) {
    const item = detail?.item ?? {};
    const explicit = extractGithubUrls(`${fulltext}\n${item.abstractNote ?? ''}\n${item.url ?? ''}\n${item.extra ?? ''}`);
    const cacheKey = stableId('repos', item.key, item.title);
    const cached = this.cacheGet(cacheKey);
    if (cached) return cached;

    const repos = [];
    for (const url of explicit.slice(0, 4)) {
      const match = url.match(/github\.com\/([^/]+)\/([^/?#]+)/u);
      if (!match) continue;
      repos.push({
        name: `${match[1]}/${match[2]}`,
        url,
        description: 'Linked from the paper',
        stars: undefined,
        source: 'paper',
      });
    }

    const keywords = repoKeywords(item, fulltext);
    if (keywords.length >= 2) {
      try {
        const query = `${keywords.slice(0, 5).join(' ')} in:name,description,readme`;
        const result = await fetchJson(`${GITHUB}/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=5`, {
          timeout: this.timeout,
          signal,
        });
        const keywordSet = new Set(keywords);
        for (const repo of result?.items ?? []) {
          if (!repo?.html_url) continue;
          const haystack = `${repo.full_name ?? ''} ${repo.description ?? ''}`.toLowerCase();
          const overlap = keywords.filter((keyword) => haystack.includes(keyword)).length;
          // GitHub's README search can match a single generic term; require
          // two title/abstract keywords before presenting a repository as related.
          if (overlap < 2) continue;
          repos.push({
            name: repo.full_name,
            url: repo.html_url,
            description: truncate(repo.description ?? '', 220),
            stars: repo.stargazers_count,
            updatedAt: repo.updated_at,
            language: repo.language,
            source: 'github-search',
          });
        }
      } catch {
        // GitHub search is optional; explicit links still remain useful.
      }
    }

    const value = dedupeBy(repos, (repo) => repo.url).slice(0, 6);
    this.cacheSet(cacheKey, value);
    return value;
  }

  async background(detail, { fulltext = '', signal } = {}) {
    const item = detail?.item ?? {};
    const cacheKey = stableId('background', item.key, item.title);
    const cached = this.cacheGet(cacheKey);
    if (cached) return cached;

    const resolved = await this.resolveWork(detail, signal);
    const work = resolved?.work;
    const relatedIds = work?.related_works ?? [];
    const referenceIds = work?.referenced_works ?? [];
    const [related, references, repos] = await Promise.all([
      this.batchWorks(relatedIds, signal, 'related'),
      this.batchWorks(referenceIds, signal, 'reference'),
      this.githubRepos(detail, fulltext, signal),
    ]);

    const authors = authorList(work?.authorships, 30);
    const institutions = dedupeBy(
      authors.flatMap((author) => author.institutions),
      (institution) => institution.name,
    );
    const links = dedupeBy(
      [
        item.url ? { label: 'Zotero URL', url: item.url } : undefined,
        item.DOI ? { label: 'DOI', url: `https://doi.org/${item.DOI}` } : undefined,
        work?.id ? { label: 'OpenAlex', url: work.id } : undefined,
        ...repos.map((repo) => ({ label: repo.name, url: repo.url })),
      ].filter(Boolean),
      (link) => link.url,
    );

    const value = {
      ok: Boolean(work || repos.length > 0),
      resolved: Boolean(work),
      resolvedBy: resolved?.resolvedBy,
      openAlexId: stripOpenAlexId(work?.id),
      authors: authors.length > 0
        ? authors
        : (detail?.creators ?? []).map((creator) => ({
            name: creator.name,
            institutions: [],
            affiliations: [],
          })),
      institutions,
      topic: topicOf(work),
      keywords: keywordsOf(work),
      related: related.slice(0, 10),
      references: references.slice(0, 20),
      repos,
      links,
      fetchedAt: new Date().toISOString(),
      source: work ? 'OpenAlex' : 'Zotero',
    };
    this.cacheSet(cacheKey, value);
    return value;
  }

  async bibliographyWorks(bibliography, signal) {
    const ids = [];
    for (const entry of bibliography) {
      const match = String(entry).match(/(?:arxiv[:.\s/]+|abs\/)(\d{4}\.\d{4,5})(?:v\d+)?/iu);
      if (match && !ids.includes(match[1])) ids.push(match[1]);
      if (ids.length >= 12) break;
    }
    if (ids.length === 0) return [];
    const filter = `doi:${ids.map((id) => `10.48550/arxiv.${id}`).join('|')}`;
    try {
      const result = await this.openAlex(
        `${OPENALEX}/works?filter=${encodeURIComponent(filter)}&per-page=25&select=id,doi,title,publication_year,cited_by_count,type,authorships,primary_location,best_oa_location,open_access,abstract_inverted_index`,
        signal,
      );
      return (result?.results ?? []).map((work) => ({ ...compactWork(work, 'reference'), fromBibliography: true })).filter(Boolean);
    } catch {
      return [];
    }
  }

  async citations(detail, { fulltext = '', signal } = {}) {
    const item = detail?.item ?? {};
    const cacheKey = stableId('citations', item.key, item.title);
    const cached = this.cacheGet(cacheKey);
    if (cached) return cached;

    const resolved = await this.resolveWork(detail, signal);
    const work = resolved?.work;
    let references = await this.batchWorks(work?.referenced_works ?? [], signal, 'reference');
    let source = 'OpenAlex';
    if (references.length === 0) {
      const doi = extractDoi(item);
      if (doi) {
        references = await this.crossrefReferences(doi, signal);
        if (references.length > 0) source = 'Crossref';
      }
    }
    const bibliography = ZoteroClient.parseBibliography(fulltext);
    if (references.length === 0 && bibliography.length > 0) {
      const fromBibliography = await this.bibliographyWorks(bibliography, signal);
      if (fromBibliography.length > 0) {
        references = fromBibliography;
        source = 'OpenAlex · bibliography';
      }
    }
    const related = await this.batchWorks(work?.related_works ?? [], signal, 'related');

    const value = {
      ok: references.length > 0 || bibliography.length > 0 || related.length > 0,
      source,
      references,
      related: related.slice(0, 8),
      bibliography,
      totalReferences: work?.referenced_works?.length ?? references.length,
      fetchedAt: new Date().toISOString(),
    };
    this.cacheSet(cacheKey, value);
    return value;
  }
}
