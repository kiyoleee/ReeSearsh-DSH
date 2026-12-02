/**
 * Print this plugin's row from the running DSH client module graph.
 *
 * Usage: node tools/graph.mjs [port]
 *   port defaults to the DSH_PORT environment variable, then 3000.
 *
 * The graph is the authoritative answer to "did my client bundle load?".
 */
const port = process.argv[2] ?? process.env.DSH_PORT ?? '3000';
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 2500);
let text = '';
try {
  const response = await fetch(`http://127.0.0.1:${port}/plugins/events`, { signal: controller.signal });
  if (!response.ok) {
    console.error(`/plugins/events answered HTTP ${response.status}`);
    process.exit(1);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    if (text.includes('@local/dsh-zotero-reader')) break;
  }
} catch {
  // The SSE stream is aborted once we have what we need (or on timeout).
} finally {
  clearTimeout(timer);
}

const line = text.split('\n').find((entry) => entry.startsWith('data: '));
if (!line) {
  console.log(`no graph at http://127.0.0.1:${port} (is DSH running on that port?)`);
  process.exit(1);
}
const graph = JSON.parse(line.slice(6)).graph;
const entry = graph.entries.find((item) => item.id === '@local/dsh-zotero-reader');
if (!entry) {
  console.log('plugin is NOT in the client graph');
  process.exit(1);
}
console.log(JSON.stringify(entry, null, 2));
console.log('graph rev', graph.rev);
