'use client';

import type { Finding, Severity } from '../lib/types';

const SEVERITY: Record<Severity, { label: string; color: string }> = {
  critical: { label: 'Critical', color: 'var(--critical)' },
  high: { label: 'High', color: 'var(--high)' },
  medium: { label: 'Medium', color: 'var(--medium)' },
  low: { label: 'Low', color: 'var(--low)' },
};

const ORDER: Severity[] = ['critical', 'high', 'medium', 'low'];

function FindingRow({ finding }: { finding: Finding }) {
  const color = SEVERITY[finding.severity].color;
  return (
    <li
      className="group relative rounded-[8px] pl-3.5 pr-3 py-2.5 transition-colors"
      style={{
        backgroundColor: 'var(--surface-2)',
        borderLeft: `2px solid ${color}`,
      }}>
      <div className="flex items-start gap-2">
        <span
          aria-hidden="true"
          className="mt-[7px] shrink-0 rounded-full"
          style={{ width: 6, height: 6, backgroundColor: color }}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[13.5px] font-semibold leading-tight text-text">
              {finding.ruleName}
            </span>
            {finding.autoFixable && (
              <span
                className="shrink-0 rounded px-1.5 py-px text-[10px] font-medium"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
                auto-fix
              </span>
            )}
          </div>
          <div className="mono mt-1 text-[11.5px] leading-tight truncate" style={{ color: 'var(--faint)' }}>
            {finding.resourceKind}/{finding.resourceName}
            {finding.fieldPath ? ` · ${finding.fieldPath}` : ''}
          </div>
          <p className="mt-1.5 text-[12.5px] leading-snug" style={{ color: 'var(--muted)' }}>
            {finding.reason}
          </p>
        </div>
      </div>
    </li>
  );
}

export default function FindingsPanel({ findings }: { findings: Finding[] }) {
  const grouped = ORDER.reduce((acc, sev) => {
    acc[sev] = findings.filter((f) => f.severity === sev);
    return acc;
  }, {} as Record<Severity, Finding[]>);

  return (
    <section className="card flex h-full min-h-0 flex-col p-5" aria-labelledby="findings-title">
      <header className="mb-3 flex items-center justify-between">
        <h2 id="findings-title" className="panel-title">Findings</h2>
        <span className="text-[12px]" style={{ color: 'var(--faint)' }}>
          {findings.length} total
        </span>
      </header>

      {findings.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
          <div
            className="mb-3 flex h-11 w-11 items-center justify-center rounded-full text-lg"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            aria-hidden="true">
            &#x2713;
          </div>
          <p className="text-[14px] font-semibold" style={{ color: 'var(--accent)' }}>No smells detected</p>
          <p className="mt-1 text-[12px]" style={{ color: 'var(--muted)' }}>This manifest passes all rules</p>
        </div>
      ) : (
        <div className="relative min-h-0 flex-1">
          <div
            className="absolute inset-0 -mr-2 overflow-y-auto pr-2"
            tabIndex={0}
            aria-label="Findings list, grouped by severity">
            {ORDER.map((sev) => {
            const group = grouped[sev];
            if (group.length === 0) return null;
            const { label, color } = SEVERITY[sev];
            return (
              <div key={sev} className="mb-4 last:mb-0">
                <div className="sticky top-0 z-10 mb-2 flex items-center gap-2 py-1" style={{ backgroundColor: 'var(--surface)' }}>
                  <span aria-hidden="true" className="rounded-full" style={{ width: 7, height: 7, backgroundColor: color }} />
                  <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color }}>
                    {label}
                  </span>
                  <span className="text-[11px]" style={{ color: 'var(--faint)' }}>{group.length}</span>
                </div>
                <ul className="space-y-2">
                  {group.map((f) => (
                    <FindingRow key={f.id} finding={f} />
                  ))}
                </ul>
              </div>
            );
          })}
          </div>
          {/* Bottom fade — signals the list scrolls */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-7 rounded-b-[4px]"
            style={{ background: 'linear-gradient(to top, var(--surface), transparent)' }}
            aria-hidden="true"
          />
        </div>
      )}
    </section>
  );
}
