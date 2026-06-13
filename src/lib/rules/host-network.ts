// Rule: host-network (critical)
// Fires when hostNetwork = true on a pod/workload.
// fieldPath:
//   - bare Pod  → "spec.hostNetwork"
//   - workloads → "spec.template.spec.hostNetwork"

import type { Finding, ParsedResource } from '../types';
import type { Rule } from '../engine/rule';
import { getPodSpec, WORKLOAD_KINDS } from './helpers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

export const hostNetworkRule: Rule = {
  id: 'host-network',
  name: 'Host Network Enabled',
  severity: 'critical',
  appliesTo: WORKLOAD_KINDS,

  evaluate(resource: ParsedResource): Finding[] {
    const podSpec = getPodSpec(resource);
    if (!podSpec) return [];

    if ((podSpec as AnyObj)?.hostNetwork === true) {
      const isPod = resource.kind.toLowerCase() === 'pod';
      const fieldPath = isPod ? 'spec.hostNetwork' : 'spec.template.spec.hostNetwork';

      return [
        {
          id: `host-network__${resource.kind}__${resource.name}`,
          ruleId: 'host-network',
          ruleName: 'Host Network Enabled',
          severity: 'critical',
          resourceKind: resource.kind,
          resourceName: resource.name,
          fieldPath,
          reason: `${resource.kind} "${resource.name}" uses the host network namespace. This exposes all host network interfaces to the pod and is a significant security risk.`,
          autoFixable: true,
        },
      ];
    }

    return [];
  },
};
