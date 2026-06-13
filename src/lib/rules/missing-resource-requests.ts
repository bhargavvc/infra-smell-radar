// Rule: missing-resource-requests (high)
// Fires when a container has no resources.requests (cpu or memory).

import type { Finding, ParsedResource } from '../types';
import type { Rule } from '../engine/rule';
import { getPodSpec, getContainers, WORKLOAD_KINDS } from './helpers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

export const missingResourceRequestsRule: Rule = {
  id: 'missing-resource-requests',
  name: 'Missing Resource Requests',
  severity: 'high',
  appliesTo: WORKLOAD_KINDS,

  evaluate(resource: ParsedResource): Finding[] {
    const podSpec = getPodSpec(resource);
    if (!podSpec) return [];
    const findings: Finding[] = [];

    getContainers(podSpec).forEach((container: AnyObj, idx: number) => {
      const requests = container?.resources?.requests as AnyObj | undefined;
      const missingCpu = !requests?.cpu;
      const missingMem = !requests?.memory;

      if (missingCpu || missingMem) {
        const missing = [missingCpu && 'cpu', missingMem && 'memory'].filter(Boolean).join(', ');
        findings.push({
          id: `missing-resource-requests__${resource.kind}__${resource.name}__${idx}`,
          ruleId: 'missing-resource-requests',
          ruleName: 'Missing Resource Requests',
          severity: 'high',
          resourceKind: resource.kind,
          resourceName: resource.name,
          fieldPath: `spec.containers[${idx}].resources.requests`,
          reason: `Container "${container.name ?? idx}" is missing resource requests for: ${missing}. Without requests the scheduler cannot make informed placement decisions.`,
          autoFixable: false,
        });
      }
    });

    return findings;
  },
};
