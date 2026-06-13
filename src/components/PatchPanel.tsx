'use client';

import { useState, useCallback } from 'react';

export default function PatchPanel({ correctedYaml }: { correctedYaml: string }) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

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
    <div className="rounded-xl border p-5" style={{ backgroundColor: '#161917', borderColor: '#252A27' }}>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold uppercase tracking-widest" style={{ color: '#2E5D43' }}>
          Corrected YAML Patch
        </h2>
        <div className="flex gap-2">
          <button
            onClick={handleCopy}
            className="text-xs px-3 py-1.5 rounded border transition-all"
            style={{
              borderColor: copyFailed ? '#EF4444' : copied ? '#22C55E' : '#2E5D43',
              color: copyFailed ? '#EF4444' : copied ? '#22C55E' : '#2E5D43',
            }}>
            {copyFailed ? 'Copy failed' : copied ? 'Copied!' : 'Copy'}
          </button>
          <button
            onClick={handleDownload}
            className="text-xs px-3 py-1.5 rounded border transition-colors"
            style={{ borderColor: '#2E5D43', color: '#2E5D43' }}>
            Download .yaml
          </button>
        </div>
      </div>
      <pre
        className="text-xs rounded-lg p-4 overflow-auto font-mono leading-relaxed"
        style={{
          backgroundColor: '#0D0F0E',
          border: '1px solid #252A27',
          color: '#E8EDE9',
          maxHeight: '360px',
          whiteSpace: 'pre',
        }}>
        {correctedYaml}
      </pre>
      <p className="text-xs mt-2" style={{ color: '#3D7A5A' }}>
        Auto-fixable smells have been applied. Review probe paths/ports and resource values before committing.
      </p>
    </div>
  );
}
