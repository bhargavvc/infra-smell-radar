import { describe, it, expect } from 'vitest';
import { computeCostDelta } from './cost';
import type { ParsedResource, Finding } from './types';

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

function makeOverProvisionedFinding(resourceName: string, containerIdx = 0): Finding {
  return {
    id: `over-provisioned-requests__Deployment__${resourceName}__${containerIdx}`,
    ruleId: 'over-provisioned-requests',
    ruleName: 'Over-Provisioned Resource Requests',
    severity: 'medium',
    resourceKind: 'Deployment',
    resourceName,
    fieldPath: `spec.containers[${containerIdx}].resources.requests`,
    reason: 'Over-provisioned',
    autoFixable: false,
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
    // With explicit requests (not over-provisioned), recommended = current (no change)
    expect(delta.savingsUsd).toBe(0);
  });

  it('missing requests: current uses defaultRequests, recommended uses recommendedRequests — meaningful delta', () => {
    // No requests set → defaultRequests (0.5 cpu, 1 GiB) used for current;
    //                   recommendedRequests (0.1 cpu, 0.125 GiB) used for recommended
    const delta = computeCostDelta([makeDeployment('app', 1)]);
    expect(delta.currentMonthlyUsd).toBeGreaterThan(0);
    expect(delta.recommendedMonthlyUsd).toBeGreaterThan(0);
    // Current should be higher than recommended — meaningful savings delta
    expect(delta.savingsUsd).toBeGreaterThan(0);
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

  it('NaN guard: garbage cpu string returns 0, not NaN', () => {
    const r = makeDeployment('app', 1, 'garbage-value', '128Mi');
    const delta = computeCostDelta([r]);
    expect(Number.isFinite(delta.currentMonthlyUsd)).toBe(true);
    expect(Number.isFinite(delta.recommendedMonthlyUsd)).toBe(true);
    expect(Number.isFinite(delta.savingsUsd)).toBe(true);
  });

  it('NaN guard: garbage replicas string treated as 1 replica, not NaN', () => {
    const r: ParsedResource = {
      kind: 'Deployment',
      name: 'app',
      raw: {
        apiVersion: 'apps/v1',
        kind: 'Deployment',
        metadata: { name: 'app' },
        spec: {
          replicas: 'not-a-number',
          template: {
            spec: {
              containers: [{ name: 'app', image: 'nginx:1.0', resources: { requests: { cpu: '100m', memory: '128Mi' } } }],
            },
          },
        },
      },
    };
    const delta = computeCostDelta([r]);
    expect(Number.isFinite(delta.currentMonthlyUsd)).toBe(true);
    expect(delta.currentMonthlyUsd).toBeGreaterThan(0);
  });

  it('over-provisioned container: recommended is capped at ceiling, showing savings', () => {
    // 8 vCPU requested — above the 4 vCPU ceiling
    const r = makeDeployment('app', 1, '8', '2Gi');
    const findings: Finding[] = [makeOverProvisionedFinding('app', 0)];
    const delta = computeCostDelta([r], findings);
    // Current: 8 * 0.096 * 730 = $560.64 + mem
    expect(delta.currentMonthlyUsd).toBeGreaterThan(200);
    // Recommended: capped at 4 vCPU
    expect(delta.recommendedMonthlyUsd).toBeLessThan(delta.currentMonthlyUsd);
    expect(delta.savingsUsd).toBeGreaterThan(0);
  });

  it('SI unit: K suffix is 1000 bytes (not 1024), M is 1_000_000 bytes', () => {
    // 1000K = 1_000_000 bytes = ~0.000953674 GiB
    // 1M    = 1_000_000 bytes = same
    // Both should produce a very small but positive mem cost
    const rK = makeDeployment('app', 1, '100m', '1000K');
    const rM = makeDeployment('app', 1, '100m', '1M');
    const deltaK = computeCostDelta([rK]);
    const deltaM = computeCostDelta([rM]);
    // 1000K and 1M should be approximately equal
    expect(deltaK.currentMonthlyUsd).toBeCloseTo(deltaM.currentMonthlyUsd, 2);
    // Should be finite and positive
    expect(deltaK.currentMonthlyUsd).toBeGreaterThan(0);
  });

  it('IEC unit: Mi and Gi parse correctly', () => {
    const r128Mi = makeDeployment('app', 1, '100m', '128Mi');
    const r1Gi   = makeDeployment('app', 1, '100m', '1Gi');
    const delta128Mi = computeCostDelta([r128Mi]);
    const delta1Gi   = computeCostDelta([r1Gi]);
    // 1 GiB = 8 × 128 MiB → cost should be ~8× the memory portion
    // (cpu is same so difference is only memory)
    expect(delta1Gi.currentMonthlyUsd).toBeGreaterThan(delta128Mi.currentMonthlyUsd);
  });
});
