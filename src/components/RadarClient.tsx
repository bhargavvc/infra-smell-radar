'use client';

import { useState, useRef, useCallback } from 'react';
import { analyze } from '../lib/analysis';
import type { AnalysisReport, Finding, Severity } from '../lib/types';
import FindingsPanel from './FindingsPanel';
import { gradeColor } from './GradeBadge';
import PatchPanel from './PatchPanel';
import CostPanel from './CostPanel';

/** Inline example manifest (mirrors examples/bad-manifest.yaml) for "load example".
 *  Kept local so the app makes zero network/file requests at runtime. */
const EXAMPLE_YAML = `# BAD MANIFEST — trips most rules intentionally for demo
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: insecure-api
  labels:
    app: insecure-api
spec:
  replicas: 3
  selector:
    matchLabels:
      app: insecure-api
  template:
    metadata:
      labels:
        app: insecure-api
    spec:
      hostNetwork: true
      containers:
        - name: api
          image: mycompany/api:latest
          securityContext:
            privileged: true
            runAsUser: 0
          volumeMounts:
            - name: host-data
              mountPath: /data
      volumes:
        - name: host-data
          hostPath:
            path: /var/data
---
apiVersion: v1
kind: Service
metadata:
  name: insecure-api-svc
spec:
  type: LoadBalancer
  selector:
    app: insecure-api
  ports:
    - port: 80
      targetPort: 8080
`;

function RadarLogo() {
  return (
    <div
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]"
      style={{
        background: 'linear-gradient(155deg, var(--accent) 0%, var(--accent-deep) 100%)',
        boxShadow: '0 2px 8px color-mix(in srgb, var(--accent) 35%, transparent)',
      }}
      aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#06140D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="4.5" />
        <path d="M12 12 L19 6" />
      </svg>
    </div>
  );
}

export default function RadarClient() {
  const [yaml, setYaml] = useState('');
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleAnalyze = useCallback(async (input: string) => {
    if (!input.trim()) return;
    setLoading(true);
    setError(null);
    setReport(null);
    try {
      const result = analyze({ yaml: input });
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

  const readFile = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      setYaml(text);
      handleAnalyze(text);
    };
    reader.readAsText(file);
  }, [handleAnalyze]);

  const handleFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) readFile(file);
  }, [readFile]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) readFile(file);
  }, [readFile]);

  const handleSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    handleAnalyze(yaml);
  }, [yaml, handleAnalyze]);

  const handleClear = useCallback(() => {
    setYaml('');
    setReport(null);
    setError(null);
  }, []);

  const loadExample = useCallback(() => {
    setYaml(EXAMPLE_YAML);
    handleAnalyze(EXAMPLE_YAML);
  }, [handleAnalyze]);

  const hasResults = report !== null;

  return (
    <div className="flex min-h-screen flex-col" style={{ backgroundColor: 'var(--bg)' }}>
      {/* ── App bar ─────────────────────────────────────────────────────────── */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur"
        style={{
          borderColor: 'var(--border)',
          backgroundColor: 'color-mix(in srgb, var(--bg) 82%, transparent)',
        }}>
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-4 px-5">
          <div className="flex items-center gap-3">
            <RadarLogo />
            <div className="leading-tight">
              <h1 className="text-[18px] font-semibold tracking-tight text-text">Infra Smell Radar</h1>
              <p className="text-[11.5px]" style={{ color: 'var(--faint)' }}>
                Local K8s YAML static analysis &middot; deterministic, zero network
              </p>
            </div>
          </div>
          {hasResults && (
            <button type="button" onClick={handleClear} className="btn btn-ghost">
              <span aria-hidden="true">+</span> New scan
            </button>
          )}
        </div>
      </header>

      {/* ── Body ────────────────────────────────────────────────────────────── */}
      <main className="mx-auto w-full max-w-[1400px] flex-1 px-5 py-6">
        {!hasResults ? (
          <EmptyState
            yaml={yaml}
            setYaml={setYaml}
            loading={loading}
            error={error}
            dragging={dragging}
            setDragging={setDragging}
            onSubmit={handleSubmit}
            onDrop={handleDrop}
            onClear={handleClear}
            onPickFile={() => fileRef.current?.click()}
            onLoadExample={loadExample}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
            {/* Collapsed input rail */}
            <InputRail
              yaml={yaml}
              setYaml={setYaml}
              loading={loading}
              onSubmit={handleSubmit}
              onClear={handleClear}
              resourceCount={report.resourceCount}
              findingsCount={report.findings.length}
            />

            {/* Bento results */}
            <div className="grid min-w-0 animate-fade-up grid-cols-1 gap-4 xl:grid-cols-2">
              <GradeCard
                grade={report.grade}
                score={report.score}
                findings={report.findings}
                resourceCount={report.resourceCount}
              />
              <div className="row-span-2 min-h-0 xl:max-h-[560px]">
                <FindingsPanel findings={report.findings} />
              </div>
              <CostPanel costDelta={report.costDelta} />
              <div className="xl:col-span-2">
                <PatchPanel correctedYaml={report.correctedYaml} />
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Hidden file input shared by both states */}
      <input
        id="file-upload"
        ref={fileRef}
        type="file"
        accept=".yaml,.yml,.json"
        className="hidden"
        onChange={handleFile}
      />
    </div>
  );
}

/* ── Empty state — centered hero input ─────────────────────────────────────── */
function EmptyState({
  yaml, setYaml, loading, error, dragging, setDragging,
  onSubmit, onDrop, onClear, onPickFile, onLoadExample,
}: {
  yaml: string;
  setYaml: (v: string) => void;
  loading: boolean;
  error: string | null;
  dragging: boolean;
  setDragging: (v: boolean) => void;
  onSubmit: (e: React.FormEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onClear: () => void;
  onPickFile: () => void;
  onLoadExample: () => void;
}) {
  return (
    <div className="mx-auto flex max-w-[760px] flex-col items-center pt-6 sm:pt-12">
      <div className="mb-6 text-center">
        <h2 className="text-[26px] font-semibold tracking-tight text-text">Scan a Kubernetes manifest</h2>
        <p className="mx-auto mt-2 max-w-[520px] text-[14px]" style={{ color: 'var(--muted)' }}>
          Paste or drop YAML to get a grade, ranked findings, a corrected patch and a monthly cost delta — all computed locally.
        </p>
      </div>

      <form onSubmit={onSubmit} className="card w-full p-5" style={{ boxShadow: 'var(--elev-lg)' }}>
        <div className="mb-2 flex items-center justify-between">
          <span className="panel-title">Kubernetes YAML</span>
          <button
            type="button"
            onClick={onPickFile}
            className="btn btn-ghost">
            Upload .yaml / .yml
          </button>
        </div>

        <label htmlFor="yaml-input" className="sr-only">Kubernetes YAML input</label>
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className="relative rounded-[10px] transition-colors"
          style={{ outline: dragging ? '1.5px dashed var(--accent)' : '1px solid transparent', outlineOffset: 2 }}>
          <textarea
            id="yaml-input"
            value={yaml}
            onChange={(e) => setYaml(e.target.value)}
            placeholder="Paste your manifest here — multi-document YAML with --- separators is supported…"
            rows={12}
            spellCheck={false}
            className="mono w-full resize-y rounded-[10px] p-3.5 text-[13px] outline-none"
            style={{
              backgroundColor: 'var(--inset)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
              caretColor: 'var(--accent)',
              lineHeight: 1.6,
            }}
          />
          {dragging && (
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-[10px] text-[13px] font-medium"
              style={{ backgroundColor: 'color-mix(in srgb, var(--accent) 10%, transparent)', color: 'var(--accent)' }}>
              Drop file to analyze
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="submit" disabled={loading || !yaml.trim()} className="btn btn-primary px-5 py-2.5">
            {loading ? 'Analyzing…' : 'Analyze manifest'}
          </button>
          <button type="button" onClick={onLoadExample} disabled={loading} className="btn btn-ghost px-3 py-2.5">
            Load example
          </button>
          {yaml && (
            <button type="button" onClick={onClear} className="btn px-3 py-2.5" style={{ color: 'var(--faint)', backgroundColor: 'transparent' }}>
              Clear
            </button>
          )}
          <span className="ml-auto text-[11.5px]" style={{ color: 'var(--faint)' }}>
            14 rules &middot; A–F grade &middot; patch &middot; cost
          </span>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-[8px] p-3 text-[13px]"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--critical) 12%, transparent)',
              border: '1px solid color-mix(in srgb, var(--critical) 50%, transparent)',
              color: 'var(--critical)',
            }}>
            {error}
          </div>
        )}
        {loading && !error && (
          <div role="status" aria-live="polite" className="mt-3 text-[12.5px] animate-pulse-soft" style={{ color: 'var(--accent)' }}>
            Running deterministic analysis…
          </div>
        )}
      </form>
    </div>
  );
}

/* ── Collapsed input rail (results state) ──────────────────────────────────── */
function InputRail({
  yaml, setYaml, loading, onSubmit, onClear, resourceCount, findingsCount,
}: {
  yaml: string;
  setYaml: (v: string) => void;
  loading: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onClear: () => void;
  resourceCount: number;
  findingsCount: number;
}) {
  return (
    <form onSubmit={onSubmit} className="card flex h-fit flex-col p-4 lg:sticky lg:top-[72px]">
      <div className="mb-2 flex items-center justify-between">
        <span className="panel-title">Manifest</span>
        <span className="text-[11px]" style={{ color: 'var(--faint)' }}>
          {resourceCount} res &middot; {findingsCount} found
        </span>
      </div>
      <label htmlFor="yaml-input" className="sr-only">Kubernetes YAML input</label>
      <textarea
        id="yaml-input"
        value={yaml}
        onChange={(e) => setYaml(e.target.value)}
        spellCheck={false}
        rows={16}
        className="mono w-full resize-y rounded-[8px] p-3 text-[12px] outline-none"
        style={{
          backgroundColor: 'var(--inset)',
          color: 'var(--text)',
          border: '1px solid var(--border)',
          caretColor: 'var(--accent)',
          lineHeight: 1.55,
          maxHeight: '60vh',
        }}
      />
      <div className="mt-3 flex items-center gap-2">
        <button type="submit" disabled={loading || !yaml.trim()} className="btn btn-primary flex-1 py-2">
          {loading ? 'Analyzing…' : 'Re-analyze'}
        </button>
        <button type="button" onClick={onClear} className="btn btn-ghost py-2">
          Clear
        </button>
      </div>
    </form>
  );
}

/* ── Hero grade card ───────────────────────────────────────────────────────── */
function GradeCard({ grade, score, findings, resourceCount }: {
  grade: AnalysisReport['grade'];
  score: number;
  findings: Finding[];
  resourceCount: number;
}) {
  const counts: Record<Severity, number> = {
    critical: findings.filter((f) => f.severity === 'critical').length,
    high: findings.filter((f) => f.severity === 'high').length,
    medium: findings.filter((f) => f.severity === 'medium').length,
    low: findings.filter((f) => f.severity === 'low').length,
  };
  const color = gradeColor(grade);
  const total = findings.length || 1;

  const segs: { sev: Severity; label: string; count: number; color: string }[] = [
    { sev: 'critical', label: 'Critical', count: counts.critical, color: 'var(--critical)' },
    { sev: 'high', label: 'High', count: counts.high, color: 'var(--high)' },
    { sev: 'medium', label: 'Medium', count: counts.medium, color: 'var(--medium)' },
    { sev: 'low', label: 'Low', count: counts.low, color: 'var(--low)' },
  ];

  return (
    <section className="card card-accent flex flex-col p-5" aria-labelledby="grade-title">
      <header className="mb-4 flex items-center justify-between">
        <h2 id="grade-title" className="panel-title">Overall Grade</h2>
        <span className="text-[12px]" style={{ color: 'var(--faint)' }}>
          {resourceCount} resource{resourceCount !== 1 ? 's' : ''} &middot; {findings.length} finding{findings.length !== 1 ? 's' : ''}
        </span>
      </header>

      <div className="flex items-center gap-5">
        <div
          className="flex h-[88px] w-[88px] shrink-0 items-center justify-center rounded-[16px]"
          style={{
            backgroundColor: 'color-mix(in srgb, ' + color + ' 12%, transparent)',
            border: `1.5px solid color-mix(in srgb, ${color} 50%, transparent)`,
          }}
          aria-label={`Grade ${grade}, score ${score} of 100`}>
          <span style={{ fontSize: 'var(--fs-grade)', fontWeight: 700, color, lineHeight: 1 }}>{grade}</span>
        </div>
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="mono text-[30px] font-semibold tracking-tight text-text">{score}</span>
            <span className="mono text-[15px]" style={{ color: 'var(--faint)' }}>/ 100</span>
          </div>
          <p className="mt-1 text-[12px] leading-snug" style={{ color: 'var(--muted)' }}>
            Score = max(0, 100 − Σ severity penalties)
          </p>
        </div>
      </div>

      {/* Stacked severity bar */}
      <div className="mt-5 flex h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--surface-2)' }} aria-hidden="true">
        {findings.length > 0 && segs.map((s) =>
          s.count > 0 ? (
            <div key={s.sev} style={{ width: `${(s.count / total) * 100}%`, backgroundColor: s.color }} />
          ) : null
        )}
      </div>

      {/* Severity counts */}
      <div className="mt-3 grid grid-cols-4 gap-2">
        {segs.map((s) => (
          <div
            key={s.sev}
            className="rounded-[8px] px-2.5 py-2 text-center"
            style={{ backgroundColor: 'var(--surface-2)' }}>
            <div className="flex items-center justify-center gap-1.5">
              <span aria-hidden="true" className="rounded-full" style={{ width: 6, height: 6, backgroundColor: s.color }} />
              <span className="text-[18px] font-semibold leading-none" style={{ color: s.count > 0 ? 'var(--text)' : 'var(--faint)' }}>
                {s.count}
              </span>
            </div>
            <div className="mt-1 text-[10.5px] uppercase tracking-wide" style={{ color: 'var(--faint)' }}>{s.label}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
