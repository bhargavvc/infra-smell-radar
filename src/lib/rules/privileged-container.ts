// Rule: privileged-container (critical)
// Fires when any container sets securityContext.privileged = true.

import type { Finding, ParsedResource } from '../types';
import type { Rule } from '../engine/rule';
import { getPodSpec, getContainers, WORKLOAD_KINDS } from './helpers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

export const privilegedContainerRule: Rule = {
  id: 'privileged-container',
  name: 'Privileged Container',
  severity: 'critical',
  appliesTo: WORKLOAD_KINDS,

  evaluate(resource: ParsedResource): Finding[] {
    const podSpec = getPodSpec(resource);
    if (!podSpec) return [];
    const findings: Finding[] = [];

    getContainers(podSpec).forEach((container: AnyObj, idx: number) => {
      if ((container?.securityContext as AnyObj)?.privileged === true) {
        findings.push({
          id: `privileged-container__${resource.kind}__${resource.name}__${idx}`,
          ruleId: 'privileged-container',
          ruleName: 'Privileged Container',
          severity: 'critical',
          resourceKind: resource.kind,
          resourceName: resource.name,
          fieldPath: `spec.containers[${idx}].securityContext.privileged`,
          reason: `Container "${container.name ?? idx}" runs as privileged. Privileged containers have unrestricted host access and can escape the container boundary.`,
          autoFixable: true,
        });
      }
    });

    return findings;
  },
};
