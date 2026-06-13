// Rule: missing-readiness-probe (high)
// Fires when a container in a long-running workload has no readinessProbe.

import type { Finding, ParsedResource } from '../types';
import type { Rule } from '../engine/rule';
import { getPodSpec, getContainers, WORKLOAD_KINDS } from './helpers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

// Jobs/CronJobs are intentionally short-lived — probes not expected there.
const PROBE_KINDS = WORKLOAD_KINDS.filter((k) => k !== 'Job' && k !== 'CronJob');

export const missingReadinessProbeRule: Rule = {
  id: 'missing-readiness-probe',
  name: 'Missing Readiness Probe',
  severity: 'high',
  appliesTo: PROBE_KINDS,

  evaluate(resource: ParsedResource): Finding[] {
    const podSpec = getPodSpec(resource);
    if (!podSpec) return [];
    const findings: Finding[] = [];

    getContainers(podSpec).forEach((container: AnyObj, idx: number) => {
      if (!container?.readinessProbe) {
        findings.push({
          id: `missing-readiness-probe__${resource.kind}__${resource.name}__${idx}`,
          ruleId: 'missing-readiness-probe',
          ruleName: 'Missing Readiness Probe',
          severity: 'high',
          resourceKind: resource.kind,
          resourceName: resource.name,
          fieldPath: `spec.containers[${idx}].readinessProbe`,
          reason: `Container "${container.name ?? idx}" has no readinessProbe. Without one, Kubernetes may route traffic to pods that are not yet ready to serve requests.`,
          autoFixable: false,
        });
      }
    });

    return findings;
  },
};
