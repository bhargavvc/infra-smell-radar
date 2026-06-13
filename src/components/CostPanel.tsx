'use client';

import { useEffect, useState } from 'react';
import type { CostDelta } from '../lib/types';

function usd(val: number): string {
  if (!isFinite(val)) return '—';
  return `$${val.toFixed(2)}`;
}

function isSnapshotStale(snapshotDate: string): boolean {
  const snap = new Date(snapshotDate);
  if (isNaN(snap.getTime())) return false;
  const msPerDay = 1000 * 60 * 60 * 24;
  return (Date.now() - snap.getTime()) > 365 * msPerDay;
}

export default function CostPanel({ costDelta }: { costDelta: CostDelta }) {
  const { currentMonthlyUsd, recommendedMonthlyUsd, savingsUsd, snapshotDate, snapshotSource } = costDelta;
  const hasSavings = savingsUsd > 0;

  // Compute staleness in an effect (client-only). Calling Date.now() in the render
  // body would be non-deterministic at prerender and risk a hydration mismatch.
  const [stale, setStale] = useState(false);
  useEffect(() => {
    setStale(isSnapshotStale(snapshotDate));
  }, [snapshotDate]);

  return (
    <section className="card flex flex-col p-5" aria-labelledby="cost-title">
      <header className="mb-4 flex items-center justify-between">
        <h2 id="cost-title" className="panel-title">Monthly Cost</h2>
        {hasSavings && (
          <span
            className="rounded px-2 py-0.5 text-[11px] font-semibold"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
            save {usd(savingsUsd)}/mo
          </span>
        )}
      </header>

      {/* Current → Recommended */}
      <div className="flex items-stretch gap-2">
        <div className="flex-1 rounded-[8px] p-3" style={{ backgroundColor: 'var(--surface-2)' }}>
          <div className="text-[11px]" style={{ color: 'var(--muted)' }}>Current</div>
          <div className="mono mt-1 text-[20px] font-semibold tracking-tight text-text">{usd(currentMonthlyUsd)}</div>
          <div className="text-[11px]" style={{ color: 'var(--faint)' }}>/ month, as submitted</div>
        </div>
        <div className="flex items-center" aria-hidden="true" style={{ color: 'var(--faint)' }}>
          &#x2192;
        </div>
        <div
          className="flex-1 rounded-[8px] p-3"
          style={{
            backgroundColor: hasSavings ? 'var(--accent-soft)' : 'var(--surface-2)',
            border: hasSavings ? '1px solid color-mix(in srgb, var(--accent) 30%, transparent)' : '1px solid transparent',
          }}>
          <div className="text-[11px]" style={{ color: hasSavings ? 'var(--accent)' : 'var(--muted)' }}>Recommended</div>
          <div
            className="mono mt-1 text-[20px] font-semibold tracking-tight"
            style={{ color: recommendedMonthlyUsd < currentMonthlyUsd ? 'var(--accent)' : 'var(--text)' }}>
            {usd(recommendedMonthlyUsd)}
          </div>
          <div className="text-[11px]" style={{ color: 'var(--faint)' }}>/ month, optimized</div>
        </div>
      </div>

      {!hasSavings && (
        <p className="mt-3 text-[12px]" style={{ color: 'var(--muted)' }}>
          No resource-sizing savings identified.
        </p>
      )}

      {/* Snapshot provenance — stale flag folded into a compact chip */}
      <dl className="mt-4 space-y-1.5 border-t pt-3 text-[12px]" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-center justify-between gap-3">
          <dt style={{ color: 'var(--faint)' }}>Snapshot</dt>
          <dd className="mono flex items-center gap-1.5" style={{ color: 'var(--muted)' }}>
            {snapshotDate}
            {stale && (
              <span
                className="rounded px-1.5 text-[10.5px] font-semibold"
                title="Pricing snapshot is over a year old"
                style={{ backgroundColor: 'color-mix(in srgb, var(--medium) 16%, transparent)', color: 'var(--medium)' }}>
                stale
              </span>
            )}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt style={{ color: 'var(--faint)' }}>Source</dt>
          <dd className="text-right" style={{ color: 'var(--muted)' }}>{snapshotSource}</dd>
        </div>
      </dl>
      <p className="mt-2 text-[11px] leading-relaxed" style={{ color: 'var(--faint)' }}>
        CPU/memory requests &times; hourly rate &times; 730h &mdash; an estimate, not an invoice.
      </p>
    </section>
  );
}
