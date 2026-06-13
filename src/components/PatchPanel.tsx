'use client';

import { useState, useCallback, useMemo } from 'react';

/** Color YAML inline comments faint. TODO/manual-action lines are lifted out of
 *  the code block into the "Manual actions" strip, so the body stays clean.
 *  Purely presentational — copy/download still use the raw `correctedYaml`. */
function renderLine(line: string, key: number) {
  const hash = line.indexOf('#');
  const before = hash >= 0 ? line.slice(0, hash) : line;
  const quotes = (before.match(/["']/g) ?? []).length;
  const isComment = hash >= 0 && quotes % 2 === 0;

  if (!isComment) {
    return <span key={key} className="block">{line || ' '}</span>;
  }
  return (
    <span key={key} className="block">
      {before}
      <span style={{ color: 'var(--faint)' }}>{line.slice(hash)}</span>
    </span>
  );
}

/** Split the generated patch into the manual-action notes (the `# TODO` banner)
 *  and the clean YAML body. The banner is always the prefix before the first
 *  `\n---\n` that `generatePatch` emits. */
function splitPatch(correctedYaml: string): { notes: { rule: string; text: string }[]; body: string } {
  const sep = correctedYaml.indexOf('\n---\n');
  if (sep < 0) return { notes: [], body: correctedYaml };

  const header = correctedYaml.slice(0, sep);
  const body = correctedYaml.slice(sep + '\n---\n'.length);

  const notes = header
    .split('\n')
    .filter((l) => /^#\s*TODO\b/i.test(l.trim()))
    .map((l) => l.trim().replace(/^#\s*TODO\s*/i, ''))
    .map((l) => {
      const idx = l.indexOf(':');
      return idx > 0
        ? { rule: l.slice(0, idx).trim(), text: l.slice(idx + 1).trim() }
        : { rule: '', text: l };
    });

  return { notes, body };
}

export default function PatchPanel({ correctedYaml }: { correctedYaml: string }) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const { notes, body } = useMemo(() => splitPatch(correctedYaml), [correctedYaml]);
  const bodyLines = useMemo(() => body.split('\n'), [body]);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(correctedYaml);
      setCopied(true);
      setCopyFailed(false);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard not available (HTTP context, permissions denied, etc.)
      setCopyFailed(true);
      setTimeout(() => setCopyFailed(false), 3000);
    }
  }, [correctedYaml]);

  const handleDownload = useCallback(() => {
    const blob = new Blob([correctedYaml], { type: 'text/yaml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'corrected-manifest.yaml';
    a.click();
    URL.revokeObjectURL(url);
  }, [correctedYaml]);

  return (
    <section className="card card-accent p-5" aria-labelledby="patch-title">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="patch-title" className="panel-title">Corrected YAML Patch</h2>
          <p className="mt-1 text-[12px]" style={{ color: 'var(--faint)' }}>
            Auto-fixes applied and re-serialized. Copy or download the git-ready manifest below.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="btn"
            style={{
              borderColor: copyFailed ? 'var(--critical)' : copied ? 'var(--accent)' : 'var(--border-strong)',
              color: copyFailed ? 'var(--critical)' : copied ? 'var(--accent)' : 'var(--muted)',
              backgroundColor: 'transparent',
            }}>
            {copyFailed ? 'Copy failed' : copied ? 'Copied' : 'Copy'}
          </button>
          <button type="button" onClick={handleDownload} className="btn btn-ghost">
            Download .yaml
          </button>
        </div>
      </header>

      {/* Manual actions — lifted out of the code block so the YAML stays clean.
          (These same lines remain as # TODO comments in the copied/downloaded file.) */}
      {notes.length > 0 && (
        <div
          className="mb-3 rounded-[8px] p-3"
          style={{ backgroundColor: 'var(--surface-2)', border: '1px solid var(--border)' }}>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--medium)' }}>
              Manual actions
            </span>
            <span
              className="rounded-full px-1.5 text-[11px] font-semibold"
              style={{ backgroundColor: 'color-mix(in srgb, var(--medium) 18%, transparent)', color: 'var(--medium)' }}>
              {notes.length}
            </span>
            <span className="text-[11px]" style={{ color: 'var(--faint)' }}>
              can&rsquo;t be auto-fixed safely
            </span>
          </div>
          <ul className="space-y-1.5">
            {notes.map((n, i) => (
              <li key={i} className="flex gap-2 text-[12px] leading-snug">
                {n.rule && (
                  <span
                    className="mono shrink-0 self-start rounded px-1.5 py-px text-[11px]"
                    style={{ backgroundColor: 'var(--inset)', color: 'var(--muted)' }}>
                    {n.rule}
                  </span>
                )}
                <span style={{ color: 'var(--muted)' }}>{n.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div
        className="overflow-auto rounded-[8px]"
        style={{ backgroundColor: 'var(--inset)', border: '1px solid var(--border)', maxHeight: 380 }}>
        <pre
          className="mono p-4 text-[13px]"
          style={{ color: 'var(--text)', lineHeight: 1.65, whiteSpace: 'pre', tabSize: 2 }}>
          {bodyLines.map((l, i) => renderLine(l, i))}
        </pre>
      </div>
    </section>
  );
}
