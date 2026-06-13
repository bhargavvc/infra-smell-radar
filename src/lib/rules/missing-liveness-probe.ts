// Rule: missing-liveness-probe (high)
// Fires when a container in a long-running workload has no livenessProbe.

import type { Finding, ParsedResource } from '../types';
import type { Rule } from '../engine/rule';
import { getPodSpec, getContainers, WORKLOAD_KINDS } from './helpers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

// Jobs/CronJobs are intentionally short-lived — probes not expected there.
const PROBE_KINDS = WORKLOAD_KINDS.filter((k) => k !== 'Job' && k !== 'CronJob');

export const missingLivenessProbeRule: Rule = {
  id: 'missing-liveness-probe',
  name: 'Missing Liveness Probe',
  severity: 'high',
  appliesTo: PROBE_KINDS,

  evaluate(resource: ParsedResource): Finding[] {
    const podSpec = getPodSpec(resource);
    if (!podSpec) return [];
    const findings: Finding[] = [];

    getContainers(podSpec).forEach((container: AnyObj, idx: number) => {
      if (!container?.livenessProbe) {
        findings.push({
          id: `missing-liveness-probe__${resource.kind}__${resource.name}__${idx}`,
          ruleId: 'missing-liveness-probe',
          ruleName: 'Missing Liveness Probe',
          severity: 'high',
          resourceKind: resource.kind,
          resourceName: resource.name,
          fieldPath: `spec.containers[${idx}].livenessProbe`,
          reason: `Container "${container.name ?? idx}" has no livenessProbe. Without one, Kubernetes cannot detect and restart a hung or deadlocked process.`,
          autoFixable: false,
        });
      }
    });

    return findings;
  },
};
