/**
 * Research-topic folders: browse directories, list the Markdown files inside a
 * chosen folder, and read/write them safely.
 *
 * Every path is resolved and confined to the topic folder the user picked: a
 * relative path with `..` never escapes it, and an existing symlink is checked
 * against its real target.
 */
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { spawn } from 'node:child_process';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { HttpError, cleanString, slugify, weekdayShort } from './util.js';

const TEXT_EXTENSIONS = new Set(['.md', '.markdown', '.txt']);
const MAX_FILE_BYTES = 2_000_000;
const MAX_LISTED = 400;

/** The suggested (never mandatory) structure offered by “初始化课题目录”. */
export const TOPIC_TEMPLATES = {
  'README.md': (topic) =>
    `# ${topic.name}\n\n## 课题简介\n\n${topic.description || '（待补充）'}\n\n## 研究目标\n\n${topic.goal || '- 目标一\n- 目标二'}\n\n## 总体规划\n\n- 阶段一：\n- 阶段二：\n\n> 建立于 ${topic.startDate || ''}\n`,
  'progress.md': () =>
    '# 当前进度\n\n## 阶段目标\n\n- [ ] \n\n## 进行中的工作\n\n- \n\n## 待解决的问题\n\n- \n\n## 进展记录\n\n',
  'research-notes.md': () => '# 研究笔记\n\n',
  'experiments.md': () => '# 实验记录\n\n| 日期 | 实验 | 目的 | 结果 | 结论 |\n| --- | --- | --- | --- | --- |\n|  |  |  |  |  |\n',
};

export function expandFolder(input) {
  const raw = cleanString(input, 1000);
  if (!raw) throw new HttpError('请先选择课题文件夹', 400, 'FOLDER_REQUIRED');
  let value = raw.replace(/^"(.*)"$/, '$1');
  if (value === '~') value = homedir();
  else if (value.startsWith('~/') || value.startsWith('~\\')) value = join(homedir(), value.slice(2));
  if (!isAbsolute(value)) throw new HttpError('文件夹必须是绝对路径', 400, 'FOLDER_NOT_ABSOLUTE');
  return resolve(value);
}

export function assertFolder(folder) {
  const resolved = expandFolder(folder);
  if (!existsSync(resolved)) throw new HttpError(`文件夹不存在：${resolved}`, 400, 'FOLDER_MISSING');
  if (!statSync(resolved).isDirectory()) throw new HttpError(`不是文件夹：${resolved}`, 400, 'NOT_A_FOLDER');
  return resolved;
}

function inside(base, candidate) {
  const rel = relative(base, candidate);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function relativePath(base, full) {
  return relative(base, full).split(sep).join('/');
}

function assertTextFile(rel) {
  const ext = extname(String(rel ?? '')).toLowerCase();
  if (!TEXT_EXTENSIONS.has(ext)) {
    throw new HttpError('这里只能打开 Markdown 或文本文件', 400, 'UNSUPPORTED_FILE');
  }
}

function resolveInside(base, rel) {
  const cleaned = String(rel ?? '').replace(/\\/g, '/').trim();
  if (cleaned === '') throw new HttpError('请提供文件路径', 400, 'PATH_REQUIRED');
  if (cleaned.startsWith('/') || /^[a-zA-Z]:/.test(cleaned)) {
    throw new HttpError('请使用课题文件夹内的相对路径', 400, 'ABSOLUTE_FILE_PATH');
  }
  const full = resolve(base, cleaned);
  if (!inside(base, full)) throw new HttpError('文件必须位于课题文件夹内', 400, 'OUTSIDE_FOLDER');
  // An existing symlink must not point outside the chosen folder.
  if (existsSync(full) && !inside(realpathSync(base), realpathSync(full))) {
    throw new HttpError('该文件链接到了课题文件夹之外', 400, 'OUTSIDE_FOLDER');
  }
  return full;
}

function fileMeta(base, full) {
  const stat = statSync(full);
  return {
    path: relativePath(base, full),
    name: basename(full),
    size: stat.size,
    updatedAt: stat.mtime.toISOString(),
    mtimeMs: stat.mtimeMs,
  };
}

/** Markdown/text files in a folder, newest first, at most three levels deep. */
export function listMarkdown(folder) {
  const base = assertFolder(folder);
  const out = [];
  const walk = (dir, depth) => {
    if (out.length >= MAX_LISTED || depth > 3) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (out.length >= MAX_LISTED) return;
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name.startsWith('.')) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      if (!TEXT_EXTENSIONS.has(extname(entry.name).toLowerCase())) continue;
      let meta;
      try {
        meta = fileMeta(base, full);
      } catch {
        continue;
      }
      if (meta.size > MAX_FILE_BYTES) continue;
      out.push(meta);
    }
  };
  walk(base, 0);
  out.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  return out;
}

export function readMarkdown(folder, rel) {
  const base = assertFolder(folder);
  assertTextFile(rel);
  const full = resolveInside(base, rel);
  if (!existsSync(full) || !statSync(full).isFile()) {
    throw new HttpError(`文件不存在：${rel}`, 404, 'FILE_NOT_FOUND');
  }
  const meta = fileMeta(base, full);
  if (meta.size > MAX_FILE_BYTES) throw new HttpError('文件过大，无法在这里编辑', 400, 'FILE_TOO_LARGE');
  return { ...meta, text: readFileSync(full, 'utf8') };
}

/**
 * Write a Markdown file. `expectedMtime` turns a concurrent external edit into
 * a 409 instead of silently overwriting someone else's work.
 */
export function writeMarkdown(folder, rel, text, { expectedMtime } = {}) {
  const base = assertFolder(folder);
  assertTextFile(rel);
  const full = resolveInside(base, rel);
  const body = typeof text === 'string' ? text : '';
  if (body.length > MAX_FILE_BYTES) throw new HttpError('文件过大，无法保存', 400, 'FILE_TOO_LARGE');
  if (expectedMtime !== undefined && expectedMtime !== null && existsSync(full)) {
    const current = statSync(full).mtimeMs;
    if (Math.abs(current - Number(expectedMtime)) > 1) {
      throw new HttpError('文件在外部被修改过，请重新打开后再保存', 409, 'FILE_CHANGED');
    }
  }
  mkdirSync(dirname(full), { recursive: true });
  const tmp = `${full}.tmp-${process.pid}`;
  writeFileSync(tmp, body, 'utf8');
  renameSync(tmp, full);
  return fileMeta(base, full);
}

/** Create a file; an existing non-empty file is never overwritten. */
export function createMarkdown(folder, rel, { template, topic } = {}) {
  const base = assertFolder(folder);
  assertTextFile(rel);
  const full = resolveInside(base, rel);
  if (existsSync(full) && statSync(full).size > 0) {
    throw new HttpError(`文件已存在：${rel}`, 409, 'FILE_EXISTS');
  }
  const body =
    typeof template === 'function'
      ? template(topic ?? { name: rel })
      : typeof template === 'string'
        ? template
        : `# ${basename(rel, extname(rel))}\n\n`;
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, body, 'utf8');
  return { ...fileMeta(base, full), text: body };
}

/** Append today's entry to a topic file, creating it when absent. */
export function appendProgress(folder, { text, date, file = 'progress.md' }) {
  const base = assertFolder(folder);
  const body = cleanString(text, 20_000);
  if (!body) throw new HttpError('请先写下要追加的内容', 400, 'TEXT_REQUIRED');
  const full = resolveInside(base, file);
  assertTextFile(file);
  const existing = existsSync(full) ? readFileSync(full, 'utf8') : '';
  const heading = `## ${date} ${weekdayShort(date)}`;
  let next = existing.replace(/\s+$/, '');
  if (next === '') next = '# 进展记录\n';
  if (!next.includes(heading)) next += `\n\n${heading}\n`;
  next += `\n${body}\n`;
  writeFileSync(full, next, 'utf8');
  return { ...fileMeta(base, full), text: next };
}

/** Create the suggested folder structure for a topic, skipping what exists. */
export function initTopicFolder(topic) {
  const base = assertFolder(topic.folder);
  const created = [];
  const skipped = [];
  for (const [rel, template] of Object.entries(TOPIC_TEMPLATES)) {
    const full = resolveInside(base, rel);
    if (existsSync(full)) {
      skipped.push(rel);
      continue;
    }
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, template(topic), 'utf8');
    created.push(rel);
  }
  const weekly = resolveInside(base, 'weekly-records');
  mkdirSync(weekly, { recursive: true });
  return { created, skipped, files: listMarkdown(base) };
}

/** Folder name suggestion for a new topic folder. */
export function suggestFolderName(name) {
  return slugify(name, 'research-topic');
}

/** Open the folder in the OS file manager (best effort). */
export function revealFolder(folder) {
  const base = assertFolder(folder);
  const [command, args] =
    process.platform === 'win32'
      ? ['explorer.exe', [base]]
      : process.platform === 'darwin'
        ? ['open', [base]]
        : ['xdg-open', [base]];
  try {
    const child = spawn(command, args, { detached: true, stdio: 'ignore' });
    child.unref();
  } catch (error) {
    throw new HttpError(
      `无法打开文件夹：${error instanceof Error ? error.message : String(error)}`,
      400,
      'REVEAL_FAILED',
    );
  }
  return { path: base };
}

/** Directory browser for the folder picker. */
export function listDirectories(input) {
  const requested = cleanString(input, 1000) ?? homedir();
  const resolved = resolve(expandFolder(requested));
  if (!existsSync(resolved)) throw new HttpError(`文件夹不存在：${resolved}`, 400, 'FOLDER_MISSING');
  if (!statSync(resolved).isDirectory()) throw new HttpError(`不是文件夹：${resolved}`, 400, 'NOT_A_FOLDER');

  let entries = [];
  try {
    entries = readdirSync(resolved, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .slice(0, 500)
      .map((entry) => ({
        name: entry.name,
        path: join(resolved, entry.name),
        markdown: countMarkdown(join(resolved, entry.name)),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh'));
  } catch {
    throw new HttpError(`无法读取文件夹：${resolved}`, 400, 'FOLDER_UNREADABLE');
  }

  const parent = dirname(resolved);
  return {
    path: resolved,
    name: basename(resolved) || resolved,
    parent: parent === resolved ? null : parent,
    home: homedir(),
    drives: process.platform === 'win32' ? windowsDrives() : [],
    entries,
  };
}

function countMarkdown(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true }).filter(
      (entry) => entry.isFile() && TEXT_EXTENSIONS.has(extname(entry.name).toLowerCase()),
    ).length;
  } catch {
    return 0;
  }
}

function windowsDrives() {
  const drives = [];
  for (let code = 65; code <= 90; code += 1) {
    const letter = String.fromCharCode(code);
    const root = `${letter}:\\`;
    try {
      if (existsSync(root)) drives.push({ name: `${letter}:`, path: root });
    } catch {
      /* unreadable drive letters are skipped */
    }
  }
  return drives;
}
