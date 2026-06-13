// Rule: over-provisioned-requests (medium)
// Fires when container requests exceed sane ceiling (4 CPU cores or 8 GiB memory).
// Heuristic ceiling — not an architectural limit, just a red-flag indicator.

import type { Finding, ParsedResource } from '../types';
import type { Rule } from '../engine/rule';
import { getPodSpec, getContainers, WORKLOAD_KINDS } from './helpers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

/** Parse Kubernetes CPU string to millicores (e.g. "500m" -> 500, "2" -> 2000) */
function parseCpuMillicores(val: string): number {
  if (!val) return 0;
  const s = String(val);
  if (s.endsWith('m')) return parseInt(s.slice(0, -1), 10);
  return parseFloat(s) * 1000;
}

/** Parse Kubernetes memory string to bytes */
function parseMemoryBytes(val: string): number {
  if (!val) return 0;
  const s = String(val);
  const units: Record<string, number> = {
    Ki: 1024,
    Mi: 1024 ** 2,
    Gi: 1024 ** 3,
    Ti: 1024 ** 4,
    K: 1000,
    M: 1000 ** 2,
    G: 1000 ** 3,
    T: 1000 ** 4,
  };
  for (const [suffix, multiplier] of Object.entries(units)) {
    if (s.endsWith(suffix)) {
      return parseFloat(s.slice(0, -suffix.length)) * multiplier;
    }
  }
  return parseFloat(s); // bare bytes
}

const CPU_CEILING_MILLICORES = 4000;       // 4 vCPU
const MEM_CEILING_BYTES = 8 * 1024 ** 3;  // 8 GiB

export const overProvisionedRequestsRule: Rule = {
  id: 'over-provisioned-requests',
  name: 'Over-Provisioned Resource Requests',
  severity: 'medium',
  appliesTo: WORKLOAD_KINDS,

  evaluate(resource: ParsedResource): Finding[] {
    const podSpec = getPodSpec(resource);
    if (!podSpec) return [];
    const findings: Finding[] = [];

    getContainers(podSpec).forEach((container: AnyObj, idx: number) => {
      const requests = container?.resources?.requests as AnyObj | undefined;
      if (!requests) return;

      const cpuVal = requests?.cpu ? String(requests.cpu) : '';
      const memVal = requests?.memory ? String(requests.memory) : '';

      const cpuMc = parseCpuMillicores(cpuVal);
      const memBytes = parseMemoryBytes(memVal);

      const issues: string[] = [];
      if (cpuMc > CPU_CEILING_MILLICORES) {
        issues.push(`cpu request ${cpuVal} exceeds ${CPU_CEILING_MILLICORES / 1000} vCPU ceiling`);
      }
      if (memBytes > MEM_CEILING_BYTES) {
        issues.push(`memory request ${memVal} exceeds 8 GiB ceiling`);
      }

      if (issues.length > 0) {
        findings.push({
          id: `over-provisioned-requests__${resource.kind}__${resource.name}__${idx}`,
          ruleId: 'over-provisioned-requests',
          ruleName: 'Over-Provisioned Resource Requests',
          severity: 'medium',
          resourceKind: resource.kind,
          resourceName: resource.name,
          fieldPath: `spec.containers[${idx}].resources.requests`,
          reason: `Container "${container.name ?? idx}" appears over-provisioned: ${issues.join('; ')}. Verify this is intentional — large requests reduce scheduling flexibility and increase cost.`,
          autoFixable: false,
        });
      }
    });

    return findings;
  },
};
