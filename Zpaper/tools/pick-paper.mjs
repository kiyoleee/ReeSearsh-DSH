/**
 * Pick sample papers from the local Zotero library for the integration tests.
 *
 * Tests must not hard-code anyone's item keys: a shared checkout would then
 * either fail or leak a fragment of the author's library. Set ZR_TEST_PAPER to
 * pin a specific item; otherwise the first suitable paper is used.
 */
import { ZoteroClient } from '../src/host/zotero.js';

/** A top-level paper that has a readable PDF attachment. */
export async function pickPaperWithPdf(zotero = new ZoteroClient({})) {
  const pinned = process.env.ZR_TEST_PAPER;
  if (pinned) return zotero.item(pinned);
  const library = await zotero.library();
  for (const entry of library.items) {
    if (entry.attachment?.type !== 'application/pdf') continue;
    try {
      const detail = await zotero.item(entry.key);
      if (detail.attachments.some((attachment) => attachment.available)) return detail;
    } catch {
      // Skip an item that disappeared or cannot be read.
    }
  }
  throw new Error('No paper with a readable PDF was found in the local Zotero library');
}

/** A paper (or attachment) that carries at least one Zotero annotation. */
export async function pickPaperWithAnnotations(zotero = new ZoteroClient({})) {
  const pinned = process.env.ZR_TEST_PAPER;
  if (pinned) {
    const detail = await zotero.item(pinned);
    if (detail.annotations.length > 0) return detail;
    throw new Error(`ZR_TEST_PAPER=${pinned} has no Zotero annotations`);
  }
  const library = await zotero.library();
  for (const entry of library.items) {
    if (entry.attachment?.type !== 'application/pdf') continue;
    try {
      const detail = await zotero.item(entry.key);
      if (detail.annotations.length > 0 && detail.attachments.some((attachment) => attachment.available)) {
        return detail;
      }
    } catch {
      // Skip an unreadable item.
    }
  }
  throw new Error('No annotated paper with a readable PDF was found in the local Zotero library');
}
