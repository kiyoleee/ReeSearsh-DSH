/**
 * Activation diagnostics for the Planbook host half.
 *
 * Writes one line per activation stage under `<DSH_HOME>/planner/activation.log`
 * so a failed mount is diagnosable from disk even when the desktop app's console
 * is not visible. Diagnostics must never break activation: every write is
 * best-effort, and the file is trimmed so long-running installs cannot grow it
 * without bound.
 */
import { appendFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const MAX_BYTES = 64 * 1024;
const KEEP_LINES = 80;

export function activation(stage, detail) {
  try {
    const home = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh');
    const dir = join(home, 'planner');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, 'activation.log');
    try {
      if (statSync(file).size > MAX_BYTES) {
        const tail = readFileSync(file, 'utf8').split('\n').filter(Boolean).slice(-KEEP_LINES).join('\n');
        writeFileSync(file, tail === '' ? '' : `${tail}\n`, 'utf8');
      }
    } catch {
      /* a missing or unreadable log is recreated by the append below */
    }
    const line = `${new Date().toISOString()} ${stage}${detail === undefined ? '' : ` ${detail}`}\n`;
    appendFileSync(file, line, 'utf8');
  } catch {
    /* diagnostics are best-effort */
  }
}

// Runs as soon as this module is evaluated — before the plugin's heavier imports,
// so a failure in one of them is still distinguishable from "never imported".
activation('module-evaluation-start', `pid=${process.pid}`);