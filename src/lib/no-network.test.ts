/**
 * Task 17 — No-runtime-network assertion.
 *
 * Scans the src/ directory for outbound HTTP client patterns in non-test files.
 * This is a static source check, not a kernel-level firewall.
 *
 * Patterns checked: fetch(, axios., undici., http.request(, https.request(, XMLHttpRequest
 * Exclusions: comments (lines starting with //), this file itself, *.test.ts files.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const BANNED_PATTERNS = [
  /\bfetch\s*\(/,
  /\baxios\./,
  /\bundici\./,
  /\bhttp\.request\s*\(/,
  /\bhttps\.request\s*\(/,
  /\bXMLHttpRequest\b/,
];

function scanDir(dir: string): Array<{ file: string; line: number; text: string }> {
  const hits: Array<{ file: string; line: number; text: string }> = [];

  function walk(current: string) {
    const entries = readdirSync(current);
    for (const entry of entries) {
      const full = join(current, entry);
      const stat = statSync(full);
      if (stat.isDirectory()) {
        if (entry === 'node_modules' || entry === '.next') continue;
        walk(full);
      } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry)) {
        // Skip test files and this file itself
        if (/\.test\.(ts|tsx|js)$/.test(entry)) continue;
        if (entry === 'no-network.test.ts') continue;
        const content = readFileSync(full, 'utf8');
        content.split('\n').forEach((line, idx) => {
          const trimmed = line.trimStart();
          // Skip pure comment lines
          if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
          for (const pattern of BANNED_PATTERNS) {
            if (pattern.test(line)) {
              hits.push({ file: full.replace(/\\/g, '/'), line: idx + 1, text: line.trim() });
            }
          }
        });
      }
    }
  }

  walk(dir);
  return hits;
}

describe('no-runtime-network assertion', () => {
  it('src/ contains no outbound HTTP client patterns outside comments', () => {
    // Resolve src dir relative to project root
    const srcDir = join(process.cwd(), 'src');
    const hits = scanDir(srcDir);

    if (hits.length > 0) {
      const msg = hits.map((h) => `  ${h.file}:${h.line} → ${h.text}`).join('\n');
      throw new Error(`Found outbound HTTP client patterns in source:\n${msg}`);
    }

    expect(hits).toHaveLength(0);
  });

  it('git remote is empty (local-only repo)', async () => {
    const { execSync } = await import('child_process');
    let remotes = '';
    try {
      remotes = execSync('git remote', { cwd: process.cwd(), encoding: 'utf8' }).trim();
    } catch {
      remotes = '';
    }
    expect(remotes).toBe('');
  });
});
