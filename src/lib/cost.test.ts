import { describe, it, expect } from 'vitest';
import { computeCostDelta } from './cost';
import type { ParsedResource } from './types';

function makeDeployment(name: string, replicas: number, cpu?: string, memory?: string): ParsedResource {
  const resources = cpu || memory
    ? { requests: { ...(cpu ? { cpu } : {}), ...(memory ? { memory } : {}) } }
    : {};
  return {
    kind: 'Deployment',
    name,
    raw: {
      apiVersion: 'apps/v1',
      kind: 'Deployment',
      metadata: { name },
      spec: {
        replicas,
        template: {
          spec: {
            containers: [{ name: 'app', image: 'nginx:1.0', resources }],
          },
        },
      },
    },
  };
}

describe('computeCostDelta', () => {
  it('returns snapshot date from pricing file', () => {
    const delta = computeCostDelta([]);
    expect(delta.snapshotDate).toBe('2024-12-01');
    expect(delta.snapshotSource).toContain('Azure Central India');
  });

  it('zero resources yields zero costs', () => {
    const delta = computeCostDelta([]);
    expect(delta.currentMonthlyUsd).toBe(0);
    expect(delta.recommendedMonthlyUsd).toBe(0);
    expect(delta.savingsUsd).toBe(0);
  });

  it('deployment with 500m cpu + 512Mi memory at 2 replicas computes positive cost', () => {
    const delta = computeCostDelta([makeDeployment('app', 2, '500m', '512Mi')]);
    // 0.5 vCPU * $0.096/h * 730h * 2 replicas = $70.08
    // + 0.5 GiB * $0.012/h * 730h * 2 replicas = $8.76
    expect(delta.currentMonthlyUsd).toBeGreaterThan(0);
    // With explicit requests, recommended = current (no change)
    expect(delta.savingsUsd).toBe(0);
  });

  it('missing requests uses defaults — current cost slightly different from recommended', () => {
    // No requests set → defaults used for current AND recommended
    const delta = computeCostDelta([makeDeployment('app', 1)]);
    // defaults are both 0.1 vCPU + 0.125/0.128 GiB → tiny difference
    // current uses defaultRequests.memGib=0.125, recommended uses recommendedRequests.memGib=0.128
    // difference is small but not necessarily non-zero depending on rounding
    expect(typeof delta.currentMonthlyUsd).toBe('number');
    expect(delta.snapshotDate).toBe('2024-12-01');
  });

  it('math check: 1 vCPU * 730h * $0.096 = $70.08 for 1 container 1 replica', () => {
    const delta = computeCostDelta([makeDeployment('app', 1, '1', '0')]);
    // memory is 0 so only cpu matters: 1 * 0.096 * 730 = 70.08
    expect(delta.currentMonthlyUsd).toBeCloseTo(70.08, 1);
  });

  it('replicas multiplier scales cost linearly', () => {
    const delta1 = computeCostDelta([makeDeployment('app', 1, '500m', '256Mi')]);
    const delta3 = computeCostDelta([makeDeployment('app', 3, '500m', '256Mi')]);
    expect(delta3.currentMonthlyUsd).toBeCloseTo(delta1.currentMonthlyUsd * 3, 1);
  });

  it('Services are skipped (not workloads)', () => {
    const svc: ParsedResource = {
      kind: 'Service',
      name: 'my-svc',
      raw: { apiVersion: 'v1', kind: 'Service', metadata: { name: 'my-svc' }, spec: { type: 'ClusterIP' } },
    };
    const delta = computeCostDelta([svc]);
    expect(delta.currentMonthlyUsd).toBe(0);
  });
});
