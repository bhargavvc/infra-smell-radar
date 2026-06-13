// Rule: host-network (critical)
// Fires when spec.hostNetwork = true on a pod/workload.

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
      return [
        {
          id: `host-network__${resource.kind}__${resource.name}`,
          ruleId: 'host-network',
          ruleName: 'Host Network Enabled',
          severity: 'critical',
          resourceKind: resource.kind,
          resourceName: resource.name,
          fieldPath: 'spec.hostNetwork',
          reason: `${resource.kind} "${resource.name}" uses the host network namespace. This exposes all host network interfaces to the pod and is a significant security risk.`,
          autoFixable: true,
        },
      ];
    }

    return [];
  },
};
