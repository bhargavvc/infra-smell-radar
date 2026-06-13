'use client';

import { useState, useRef, useCallback } from 'react';
import { analyzeYaml } from '../app/actions/analyze';
import type { AnalysisReport, Finding } from '../lib/types';
import FindingsPanel from './FindingsPanel';
import GradeBadge from './GradeBadge';
import PatchPanel from './PatchPanel';
import CostPanel from './CostPanel';

export default function RadarClient() {
  const [yaml, setYaml] = useState('');
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleAnalyze = useCallback(async (input: string) => {
    if (!input.trim()) return;
    setLoading(true);
    setError(null);
    setReport(null);
    try {
      const result = await analyzeYaml(input);
      if (result.ok) {
        setReport(result.report);
      } else {
        setError(result.message);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unexpected error');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      setYaml(text);
      handleAnalyze(text);
    };
    reader.readAsText(file);
  }, [handleAnalyze]);

  const handleSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    handleAnalyze(yaml);
  }, [yaml, handleAnalyze]);

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#0D0F0E', color: '#E8EDE9' }}>
      {/* Header */}
      <header className="border-b px-6 py-4" style={{ borderColor: '#252A27' }}>
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded flex items-center justify-center text-lg font-bold"
              style={{ backgroundColor: '#2E5D43' }}>
              R
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight" style={{ color: '#E8EDE9' }}>
                Infra Smell Radar
              </h1>
              <p className="text-xs" style={{ color: '#A8BDA8' }}>
                Local K8s YAML static analyzer — deterministic rules, zero network
              </p>
            </div>
          </div>
          {report && (
            <GradeBadge grade={report.grade} score={report.score} large />
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        {/* Input Panel */}
        <section className="rounded-xl border p-5 mb-6"
          style={{ backgroundColor: '#161917', borderColor: '#252A27' }}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold uppercase tracking-widest" style={{ color: '#2E5D43' }}>
              Kubernetes YAML Input
            </h2>
            <label
              htmlFor="file-upload"
              className="cursor-pointer text-xs px-3 py-1.5 rounded border transition-colors hover:border-[#3D7A5A]"
              style={{ borderColor: '#2E5D43', color: '#2E5D43' }}>
              Upload .yaml / .yml
              <input
                id="file-upload"
                ref={fileRef}
                type="file"
                accept=".yaml,.yml,.json"
                className="hidden"
                onChange={handleFile}
              />
            </label>
          </div>
          <form onSubmit={handleSubmit}>
            <label htmlFor="yaml-input" className="sr-only">
              Kubernetes YAML input
            </label>
            <textarea
              id="yaml-input"
              value={yaml}
              onChange={(e) => setYaml(e.target.value)}
              placeholder="Paste your Kubernetes manifest here (multi-document YAML with --- separators supported)..."
              rows={14}
              className="w-full rounded-lg p-3 text-sm resize-y outline-none font-mono transition-colors"
              style={{
                backgroundColor: '#0D0F0E',
                color: '#E8EDE9',
                border: '1px solid #252A27',
                caretColor: '#2E5D43',
              }}
              onFocus={(e) => {
                e.currentTarget.style.borderColor = '#2E5D43';
              }}
              onBlur={(e) => {
                e.currentTarget.style.borderColor = '#252A27';
              }}
            />
            <div className="flex items-center gap-3 mt-3">
              <button
                type="submit"
                disabled={loading || !yaml.trim()}
                className="px-5 py-2 rounded-lg font-semibold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E5D43] focus-visible:ring-offset-2 focus-visible:ring-offset-[#161917]"
                style={{
                  backgroundColor: '#2E5D43',
                  color: '#E8EDE9',
                }}>
                {loading ? 'Analyzing...' : 'Analyze'}
              </button>
              {yaml && (
                <button
                  type="button"
                  onClick={() => { setYaml(''); setReport(null); setError(null); }}
                  className="px-4 py-2 rounded-lg text-sm transition-colors"
                  style={{ color: '#A8BDA8' }}>
                  Clear
                </button>
              )}
              {report && (
                <span className="text-xs ml-auto" style={{ color: '#A8BDA8' }}>
                  {report.resourceCount} resource{report.resourceCount !== 1 ? 's' : ''} analyzed
                  {' '}&middot; {report.findings.length} finding{report.findings.length !== 1 ? 's' : ''}
                </span>
              )}
            </div>
          </form>
          {error && (
            <div
              role="alert"
              className="mt-3 rounded-lg p-3 text-sm"
              style={{ backgroundColor: '#2D0D0D', color: '#EF4444', border: '1px solid #EF4444' }}>
              {error}
            </div>
          )}
        </section>

        {/* Bento grid — four output cells */}
        {report && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
            {/* Output 1: Findings */}
            <div className="lg:row-span-2">
              <FindingsPanel findings={report.findings} />
            </div>

            {/* Output 2: Grade */}
            <div>
              <GradeCell grade={report.grade} score={report.score} findings={report.findings} />
            </div>

            {/* Output 4: Cost */}
            <div>
              <CostPanel costDelta={report.costDelta} />
            </div>

            {/* Output 3: Patch — full width below */}
            <div className="lg:col-span-2">
              <PatchPanel correctedYaml={report.correctedYaml} />
            </div>
          </div>
        )}

        {/* Empty state */}
        {!report && !loading && !error && (
          <div className="rounded-xl border p-16 text-center" style={{ borderColor: '#252A27', borderStyle: 'dashed' }}>
            <div className="text-4xl mb-4 opacity-30" aria-hidden="true">&#x2192;</div>
            <p className="text-sm" style={{ color: '#A8BDA8' }}>
              Paste or upload a Kubernetes manifest to see the analysis
            </p>
            <p className="text-xs mt-2" style={{ color: '#3D7A5A' }}>
              14 rules &middot; A-F grade &middot; corrected YAML &middot; cost delta
            </p>
          </div>
        )}

        {loading && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border p-16 text-center"
            style={{ borderColor: '#252A27' }}>
            <div className="text-sm animate-pulse" style={{ color: '#2E5D43' }}>
              Running deterministic analysis...
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

// ── GradeCell (inline — small component, not worth a separate file) ──────────
function GradeCell({ grade, score, findings }: {
  grade: AnalysisReport['grade'];
  score: number;
  findings: Finding[];
}) {
  const counts = {
    critical: findings.filter((f) => f.severity === 'critical').length,
    high: findings.filter((f) => f.severity === 'high').length,
    medium: findings.filter((f) => f.severity === 'medium').length,
    low: findings.filter((f) => f.severity === 'low').length,
  };

  return (
    <div className="rounded-xl border p-5 h-full" style={{ backgroundColor: '#161917', borderColor: '#252A27' }}>
      <h2 className="text-sm font-semibold uppercase tracking-widest mb-4" style={{ color: '#2E5D43' }}>
        Overall Grade
      </h2>
      <div className="flex items-center gap-6 mb-5">
        <GradeBadge grade={grade} score={score} large />
        <div>
          <div className="text-xs mb-1" style={{ color: '#A8BDA8' }}>Score</div>
          <div className="text-2xl font-bold">{score}/100</div>
        </div>
      </div>

      {/* Severity breakdown */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        {[
          { label: 'Critical', count: counts.critical, color: '#EF4444', bg: '#2D0D0D', weight: '×25' },
          { label: 'High', count: counts.high, color: '#F97316', bg: '#2D1500', weight: '×10' },
          { label: 'Medium', count: counts.medium, color: '#EAB308', bg: '#2D2200', weight: '×4' },
          { label: 'Low', count: counts.low, color: '#3B82F6', bg: '#0D1A2D', weight: '×1' },
        ].map(({ label, count, color, bg, weight }) => (
          <div key={label} className="rounded-lg px-3 py-2 flex items-center justify-between"
            style={{ backgroundColor: bg, border: `1px solid ${color}20` }}>
            <span style={{ color }}>{label}</span>
            <span className="font-bold" style={{ color }}>
              {count} <span className="font-normal opacity-60">{weight}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="mt-3 text-xs" style={{ color: '#3D7A5A' }}>
        Score = max(0, 100 &minus; &Sigma; penalties) &middot; Azure Central India pricing snapshot 2024-12-01
      </div>
    </div>
  );
}
