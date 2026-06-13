// Cost-delta calculator — static, deterministic, no network.
// Reads bundled pricing.snapshot.json (imported at build time) and computes
// current vs. recommended monthly cost from container resource requests.
//
// For containers flagged "over-provisioned-requests", the recommended cost
// uses the rule ceiling (4 vCPU / 8 GiB) rather than the current (inflated) value,
// so the savings delta is meaningful.

import pricingRaw from '../data/pricing.snapshot.json';
import type { ParsedResource, CostDelta, Finding } from './types';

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

// Right-sizing ceiling for over-provisioned containers (same as over-provisioned-requests rule)
const OVER_PROVISIONED_CPU_CEILING_CORES = 4;   // 4 vCPU
const OVER_PROVISIONED_MEM_CEILING_GIB = 8;     // 8 GiB

/** Guard: return 0 if result is NaN or not finite */
function safeNumber(n: number): number {
  return Number.isFinite(n) ? n : 0;
}

/** Parse K8s CPU value → fractional cores. Returns 0 for garbage/NaN. */
function parseCpuCores(val: string | undefined): number {
  if (!val) return 0;
  const s = String(val).trim();
  if (s.endsWith('m')) return safeNumber(parseInt(s.slice(0, -1), 10) / 1000);
  return safeNumber(parseFloat(s));
}

/** Parse K8s memory value → GiB. Returns 0 for garbage/NaN.
 *
 * SI multipliers (base-1000, converted to GiB = ÷1024³):
 *   K = 1_000        → 1_000 / (1024**3) GiB
 *   M = 1_000_000    → 1_000_000 / (1024**3) GiB   (NOT 1/1024 which was wrong)
 *
 * IEC multipliers (base-1024, converted to GiB):
 *   Ki = 1024        → 1/(1024*1024) GiB
 *   Mi = 1024²       → 1/1024 GiB
 *   Gi = 1024³       → 1 GiB
 *   Ti = 1024⁴       → 1024 GiB
 */
function parseMemGib(val: string | undefined): number {
  if (!val) return 0;
  const s = String(val).trim();

  // Order matters: check longer suffixes first to avoid partial matches (e.g. Ki before K)
  const units: Array<[string, number]> = [
    ['Ki', 1 / (1024 * 1024)],
    ['Mi', 1 / 1024],
    ['Gi', 1],
    ['Ti', 1024],
    ['K',  1_000 / (1024 ** 3)],
    ['M',  1_000_000 / (1024 ** 3)],
    ['G',  1_000_000_000 / (1024 ** 3)],
  ];

  for (const [suffix, multiplier] of units) {
    if (s.endsWith(suffix)) {
      return safeNumber(parseFloat(s.slice(0, -suffix.length)) * multiplier);
    }
  }
  // bare bytes
  return safeNumber(parseFloat(s) / (1024 ** 3));
}

function getPodSpec(raw: AnyObj, kind: string): AnyObj | undefined {
  const k = (kind ?? '').toLowerCase();
  if (k === 'pod') return raw?.spec;
  if (k === 'cronjob') return raw?.spec?.jobTemplate?.spec?.template?.spec;
  return raw?.spec?.template?.spec;
}

/** Monthly cost in USD for given (cpu cores, memory GiB) per container */
function monthlyUsd(cpuCores: number, memGib: number): number {
  return safeNumber(
    cpuCores * PRICING.vcpuHourlyUsd * PRICING.hoursPerMonth +
    memGib * PRICING.memGibHourlyUsd * PRICING.hoursPerMonth
  );
}

/**
 * Compute a monthly cost delta across all resources.
 *
 * "Current" = actual resource requests in the YAML (or defaults if missing).
 * "Recommended":
 *   - For containers flagged "over-provisioned-requests": capped at rule ceiling (4 vCPU / 8 GiB)
 *   - For containers with explicit requests (not over-provisioned): same as current (keep as-is)
 *   - For containers with no requests: use recommendedRequests from pricing snapshot
 *
 * NOTE: recommendedRequests in the snapshot is intentionally set to a meaningfully lower
 * value than defaultRequests to show a non-trivial savings delta for unset containers.
 *
 * IMPORTANT: This is a rough ORDER-OF-MAGNITUDE ESTIMATE, not a cloud invoice.
 */
export function computeCostDelta(
  resources: ParsedResource[],
  findings: Finding[] = []
): CostDelta {
  let currentTotal = 0;
  let recommendedTotal = 0;

  const WORKLOAD_KINDS_LOWER = new Set([
    'pod', 'deployment', 'statefulset', 'daemonset', 'replicaset', 'job', 'cronjob',
  ]);

  // Build a set of over-provisioned finding fieldPaths for quick lookup
  const overProvisionedPaths = new Set<string>(
    findings
      .filter((f) => f.ruleId === 'over-provisioned-requests')
      .map((f) => `${f.resourceKind}/${f.resourceName}/${f.fieldPath}`)
  );

  for (const resource of resources) {
    if (!WORKLOAD_KINDS_LOWER.has(resource.kind.toLowerCase())) continue;

    const podSpec = getPodSpec(resource.raw, resource.kind) as AnyObj | undefined;
    if (!podSpec) continue;

    const containers: AnyObj[] = Array.isArray(podSpec?.containers)
      ? (podSpec.containers as AnyObj[])
      : [];
    const replicasRaw = (resource.raw as AnyObj)?.spec?.replicas;
    const replicas: number = safeNumber(
      typeof replicasRaw === 'number' ? replicasRaw : parseInt(String(replicasRaw), 10)
    ) || 1;

    containers.forEach((container: AnyObj, idx: number) => {
      const requests = (container?.resources?.requests as AnyObj) ?? {};
      const cpuReq = requests?.cpu ? String(requests.cpu) : undefined;
      const memReq = requests?.memory ? String(requests.memory) : undefined;

      // Current cost: use actual requests, fall back to defaults if missing
      const cpuCurrent = cpuReq ? parseCpuCores(cpuReq) : PRICING.defaultRequests.cpuCores;
      const memCurrent = memReq ? parseMemGib(memReq) : PRICING.defaultRequests.memGib;
      currentTotal += monthlyUsd(cpuCurrent, memCurrent) * replicas;

      // Check if this container was flagged as over-provisioned
      const containerFieldPath = `spec.containers[${idx}].resources.requests`;
      const overProvKey = `${resource.kind}/${resource.name}/${containerFieldPath}`;
      const isOverProvisioned = overProvisionedPaths.has(overProvKey);

      let cpuRec: number;
      let memRec: number;

      if (isOverProvisioned) {
        // Cap at the rule ceiling — shows meaningful savings vs inflated current
        cpuRec = Math.min(cpuCurrent, OVER_PROVISIONED_CPU_CEILING_CORES);
        memRec = Math.min(memCurrent, OVER_PROVISIONED_MEM_CEILING_GIB);
      } else if (cpuReq || memReq) {
        // Explicit requests but not over-provisioned → keep as-is (user-defined is intentional)
        cpuRec = cpuReq ? parseCpuCores(cpuReq) : PRICING.recommendedRequests.cpuCores;
        memRec = memReq ? parseMemGib(memReq) : PRICING.recommendedRequests.memGib;
      } else {
        // No requests at all → suggest the recommended (smaller) defaults
        cpuRec = PRICING.recommendedRequests.cpuCores;
        memRec = PRICING.recommendedRequests.memGib;
      }

      recommendedTotal += monthlyUsd(cpuRec, memRec) * replicas;
    });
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
