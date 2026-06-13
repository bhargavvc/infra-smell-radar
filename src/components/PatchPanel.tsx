'use client';

import { useState, useCallback, useMemo } from 'react';

/** Split each line into a leading code span + trailing inline-comment span so
 *  comments (and especially `# TODO`) render in the comment/accent color.
 *  Purely presentational — copy/download still use the raw `correctedYaml`. */
function renderLine(line: string, key: number) {
  const hash = line.indexOf('#');
  // Treat as a comment only when '#' is not inside a quoted string (good enough for k8s YAML).
  const before = hash >= 0 ? line.slice(0, hash) : line;
  const quotes = (before.match(/["']/g) ?? []).length;
  const isComment = hash >= 0 && quotes % 2 === 0;

  if (!isComment) {
    return <span key={key} className="block">{line || ' '}</span>;
  }

  const comment = line.slice(hash);
  const isTodo = /#\s*TODO/i.test(comment);
  return (
    <span key={key} className="block">
      {before}
      <span
        style={{
          color: isTodo ? 'var(--accent)' : 'var(--faint)',
          fontWeight: isTodo ? 600 : 400,
        }}>
        {comment}
      </span>
    </span>
  );
}

export default function PatchPanel({ correctedYaml }: { correctedYaml: string }) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const lines = useMemo(() => correctedYaml.split('\n'), [correctedYaml]);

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
            Auto-fixable smells applied. Review{' '}
            <span style={{ color: 'var(--accent)' }}># TODO</span> notes, probe paths/ports and resource values before committing.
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

      <div
        className="overflow-auto rounded-[8px]"
        style={{ backgroundColor: 'var(--inset)', border: '1px solid var(--border)', maxHeight: 420 }}>
        <pre
          className="mono p-4 text-[13px]"
          style={{ color: 'var(--text)', lineHeight: 1.65, whiteSpace: 'pre', tabSize: 2 }}>
          {lines.map((l, i) => renderLine(l, i))}
        </pre>
      </div>
    </section>
  );
}
