// Rule: missing-resource-limits (high)
// Fires when a container has no resources.limits (cpu or memory).

import type { Finding, ParsedResource } from '../types';
import type { Rule } from '../engine/rule';
import { getPodSpec, getContainers, WORKLOAD_KINDS } from './helpers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

export const missingResourceLimitsRule: Rule = {
  id: 'missing-resource-limits',
  name: 'Missing Resource Limits',
  severity: 'high',
  appliesTo: WORKLOAD_KINDS,

  evaluate(resource: ParsedResource): Finding[] {
    const podSpec = getPodSpec(resource);
    if (!podSpec) return [];
    const findings: Finding[] = [];

    getContainers(podSpec).forEach((container: AnyObj, idx: number) => {
      const limits = container?.resources?.limits as AnyObj | undefined;
      const missingCpu = !limits?.cpu;
      const missingMem = !limits?.memory;

      if (missingCpu || missingMem) {
        const missing = [missingCpu && 'cpu', missingMem && 'memory'].filter(Boolean).join(', ');
        findings.push({
          id: `missing-resource-limits__${resource.kind}__${resource.name}__${idx}`,
          ruleId: 'missing-resource-limits',
          ruleName: 'Missing Resource Limits',
          severity: 'high',
          resourceKind: resource.kind,
          resourceName: resource.name,
          fieldPath: `spec.containers[${idx}].resources.limits`,
          reason: `Container "${container.name ?? idx}" is missing resource limits for: ${missing}. Without limits a single pod can starve the entire node.`,
          autoFixable: false,
        });
      }
    });

    return findings;
  },
};
