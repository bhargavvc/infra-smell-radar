'use client';

import type { Finding, Severity } from '../lib/types';

const SEVERITY_CONFIG: Record<Severity, { label: string; color: string; bg: string; border: string }> = {
  critical: { label: 'CRITICAL', color: '#EF4444', bg: '#2D0D0D', border: '#EF4444' },
  high:     { label: 'HIGH',     color: '#F97316', bg: '#2D1500', border: '#F97316' },
  medium:   { label: 'MEDIUM',   color: '#EAB308', bg: '#2D2200', border: '#EAB308' },
  low:      { label: 'LOW',      color: '#3B82F6', bg: '#0D1A2D', border: '#3B82F6' },
};

function SeverityBadge({ severity }: { severity: Severity }) {
  const { label, color, bg, border } = SEVERITY_CONFIG[severity];
  return (
    <span
      className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider"
      style={{ color, backgroundColor: bg, border: `1px solid ${border}30` }}>
      {label}
    </span>
  );
}

function FindingCard({ finding }: { finding: Finding }) {
  const { color } = SEVERITY_CONFIG[finding.severity];
  return (
    <div
      className="rounded-lg p-3 mb-2 transition-colors"
      style={{ backgroundColor: '#1E2220', border: `1px solid ${color}20` }}>
      <div className="flex items-start gap-2 mb-1.5">
        <SeverityBadge severity={finding.severity} />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold leading-tight truncate" style={{ color: '#E8EDE9' }}>
            {finding.ruleName}
          </div>
          <div className="text-xs mt-0.5" style={{ color: '#A8BDA8' }}>
            {finding.resourceKind}/{finding.resourceName}
            {finding.fieldPath && (
              <> &middot; <code className="font-mono" style={{ color: '#3D7A5A' }}>{finding.fieldPath}</code></>
            )}
          </div>
        </div>
        {finding.autoFixable && (
          <span className="text-[10px] px-1.5 py-0.5 rounded shrink-0"
            style={{ backgroundColor: '#1E3D2C', color: '#3D7A5A', border: '1px solid #2E5D4330' }}>
            auto-fix
          </span>
        )}
      </div>
      <p className="text-xs leading-relaxed" style={{ color: '#A8BDA8' }}>
        {finding.reason}
      </p>
    </div>
  );
}

export default function FindingsPanel({ findings }: { findings: Finding[] }) {
  const severities: Severity[] = ['critical', 'high', 'medium', 'low'];

  const grouped = severities.reduce((acc, sev) => {
    acc[sev] = findings.filter((f) => f.severity === sev);
    return acc;
  }, {} as Record<Severity, Finding[]>);

  return (
    <div className="rounded-xl border p-5 h-full" style={{ backgroundColor: '#161917', borderColor: '#252A27' }}>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold uppercase tracking-widest" style={{ color: '#2E5D43' }}>
          Findings
        </h2>
        <span className="text-xs" style={{ color: '#A8BDA8' }}>
          {findings.length} total
        </span>
      </div>

      {findings.length === 0 ? (
        <div className="text-center py-10">
          <div className="text-2xl mb-2">&#x2713;</div>
          <p className="text-sm" style={{ color: '#22C55E' }}>No smells detected</p>
          <p className="text-xs mt-1" style={{ color: '#A8BDA8' }}>This manifest passes all 14 rules</p>
        </div>
      ) : (
        <div
          className="overflow-y-auto"
          style={{ maxHeight: '600px' }}
          tabIndex={0}
          aria-label="Findings list">
          {severities.map((sev) => {
            const group = grouped[sev];
            if (group.length === 0) return null;
            const { color } = SEVERITY_CONFIG[sev];
            return (
              <div key={sev} className="mb-4">
                <div className="text-xs font-bold uppercase tracking-widest mb-2" style={{ color }}>
                  {sev} ({group.length})
                </div>
                {group.map((f) => (
                  <FindingCard key={f.id} finding={f} />
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
