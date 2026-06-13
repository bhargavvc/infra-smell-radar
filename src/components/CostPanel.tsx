'use client';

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
  const stale = isSnapshotStale(snapshotDate);

  return (
    <div className="rounded-xl border p-5 h-full" style={{ backgroundColor: '#161917', borderColor: '#252A27' }}>
      <h2 className="text-sm font-semibold uppercase tracking-widest mb-4" style={{ color: '#2E5D43' }}>
        Monthly Cost Delta
      </h2>

      {/* Cost comparison */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="rounded-lg p-3" style={{ backgroundColor: '#1E2220' }}>
          <div className="text-xs mb-1" style={{ color: '#A8BDA8' }}>Current (as submitted)</div>
          <div className="text-xl font-bold" style={{ color: '#E8EDE9' }}>{usd(currentMonthlyUsd)}</div>
          <div className="text-xs" style={{ color: '#A8BDA8' }}>/ month</div>
        </div>
        <div className="rounded-lg p-3" style={{ backgroundColor: '#1E2220' }}>
          <div className="text-xs mb-1" style={{ color: '#A8BDA8' }}>Recommended</div>
          <div className="text-xl font-bold" style={{ color: recommendedMonthlyUsd < currentMonthlyUsd ? '#22C55E' : '#E8EDE9' }}>
            {usd(recommendedMonthlyUsd)}
          </div>
          <div className="text-xs" style={{ color: '#A8BDA8' }}>/ month</div>
        </div>
      </div>

      {/* Savings callout */}
      <div
        className="rounded-lg p-3 mb-4"
        style={{
          backgroundColor: hasSavings ? '#0D2D1A' : '#1E2220',
          border: `1px solid ${hasSavings ? '#22C55E30' : '#252A27'}`,
        }}>
        <div className="flex items-center justify-between">
          <span className="text-sm" style={{ color: hasSavings ? '#22C55E' : '#A8BDA8' }}>
            {hasSavings ? 'Estimated monthly savings' : 'No savings identified'}
          </span>
          {hasSavings && (
            <span className="text-lg font-bold" style={{ color: '#22C55E' }}>
              {usd(savingsUsd)}
            </span>
          )}
        </div>
      </div>

      {/* Stale snapshot warning */}
      {stale && (
        <div
          className="rounded-lg px-3 py-2 mb-3 text-xs"
          style={{ backgroundColor: '#2D2200', border: '1px solid #EAB30850', color: '#EAB308' }}>
          &#9888; pricing estimate is stale (snapshot {snapshotDate})
        </div>
      )}

      {/* Snapshot info */}
      <div className="text-xs space-y-1" style={{ color: '#3D7A5A' }}>
        <div>Snapshot date: <span style={{ color: '#E8EDE9' }}>{snapshotDate}</span></div>
        <div>Source: <span style={{ color: '#A8BDA8' }}>{snapshotSource}</span></div>
        <div className="mt-2 leading-relaxed" style={{ color: '#3D7A5A' }}>
          Estimate based on CPU/memory requests &times; hourly rates &times; 730h/month. Not an invoice.
        </div>
      </div>
    </div>
  );
}
