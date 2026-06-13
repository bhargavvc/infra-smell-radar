// Cost-delta calculator — static, deterministic, no network.
// Reads bundled pricing.snapshot.json (imported at build time) and computes
// current vs. recommended monthly cost from container resource requests.

import pricingRaw from '../data/pricing.snapshot.json';
import type { ParsedResource, CostDelta } from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

interface PricingSnapshot {
  snapshotDate: string;
  snapshotSource: string;
  currency: string;
  vcpuHourlyUsd: number;
  memGibHourlyUsd: number;
  hoursPerMonth: number;
  defaultRequests: { cpuCores: number; memGib: number };
  recommendedRequests: { cpuCores: number; memGib: number };
}

const PRICING = pricingRaw as PricingSnapshot;

/** Parse K8s CPU value → fractional cores */
function parseCpuCores(val: string | undefined): number {
  if (!val) return 0;
  const s = String(val);
  if (s.endsWith('m')) return parseInt(s.slice(0, -1), 10) / 1000;
  return parseFloat(s);
}

/** Parse K8s memory value → GiB */
function parseMemGib(val: string | undefined): number {
  if (!val) return 0;
  const s = String(val);
  const units: Record<string, number> = {
    Ki: 1 / (1024 * 1024),
    Mi: 1 / 1024,
    Gi: 1,
    Ti: 1024,
    K: 1 / (1000 * 1024),
    M: 1 / 1024,   // approximate (1 MiB ≈ 0.977 MB; close enough for an estimate)
    G: 1000 / 1024,
  };
  for (const [suffix, multiplier] of Object.entries(units)) {
    if (s.endsWith(suffix)) {
      return parseFloat(s.slice(0, -suffix.length)) * multiplier;
    }
  }
  return parseFloat(s) / (1024 ** 3); // bare bytes
}

function getPodSpec(raw: AnyObj, kind: string): AnyObj | undefined {
  const k = (kind ?? '').toLowerCase();
  if (k === 'pod') return raw?.spec;
  if (k === 'cronjob') return raw?.spec?.jobTemplate?.spec?.template?.spec;
  return raw?.spec?.template?.spec;
}

/** Monthly cost in USD for given (cpu cores, memory GiB) per container */
function monthlyUsd(cpuCores: number, memGib: number): number {
  return (
    cpuCores * PRICING.vcpuHourlyUsd * PRICING.hoursPerMonth +
    memGib * PRICING.memGibHourlyUsd * PRICING.hoursPerMonth
  );
}

/**
 * Compute a monthly cost delta across all resources.
 * "Current" = the resource requests in the YAML (or defaults if missing).
 * "Recommended" = resource requests after sensible right-sizing (defaults when missing).
 *
 * IMPORTANT: This is a rough ORDER-OF-MAGNITUDE ESTIMATE, not a cloud invoice.
 * It does not account for spot pricing, committed use discounts, or other costs.
 */
export function computeCostDelta(resources: ParsedResource[]): CostDelta {
  let currentTotal = 0;
  let recommendedTotal = 0;

  const WORKLOAD_KINDS_LOWER = new Set([
    'pod', 'deployment', 'statefulset', 'daemonset', 'replicaset', 'job', 'cronjob',
  ]);

  for (const resource of resources) {
    if (!WORKLOAD_KINDS_LOWER.has(resource.kind.toLowerCase())) continue;

    const podSpec = getPodSpec(resource.raw, resource.kind) as AnyObj | undefined;
    if (!podSpec) continue;

    const containers: AnyObj[] = Array.isArray(podSpec?.containers)
      ? (podSpec.containers as AnyObj[])
      : [];
    const replicas: number = (resource.raw as AnyObj)?.spec?.replicas ?? 1;

    for (const container of containers) {
      const requests = (container?.resources?.requests as AnyObj) ?? {};
      const cpuReq = requests?.cpu ? String(requests.cpu) : undefined;
      const memReq = requests?.memory ? String(requests.memory) : undefined;

      // Current cost: use actual requests, fall back to defaults if missing
      const cpuCurrent = cpuReq ? parseCpuCores(cpuReq) : PRICING.defaultRequests.cpuCores;
      const memCurrent = memReq ? parseMemGib(memReq) : PRICING.defaultRequests.memGib;
      currentTotal += monthlyUsd(cpuCurrent, memCurrent) * replicas;

      // Recommended: if requests are already set, keep them (user-defined is intentional);
      // if missing, suggest the default values (which are modest, not zero)
      const cpuRec = cpuReq ? parseCpuCores(cpuReq) : PRICING.recommendedRequests.cpuCores;
      const memRec = memReq ? parseMemGib(memReq) : PRICING.recommendedRequests.memGib;
      recommendedTotal += monthlyUsd(cpuRec, memRec) * replicas;
    }
  }

  // Round to 2 decimal places
  const curr = Math.round(currentTotal * 100) / 100;
  const rec = Math.round(recommendedTotal * 100) / 100;

  return {
    currentMonthlyUsd: curr,
    recommendedMonthlyUsd: rec,
    savingsUsd: Math.round((curr - rec) * 100) / 100,
    snapshotDate: PRICING.snapshotDate,
    snapshotSource: PRICING.snapshotSource,
  };
}
