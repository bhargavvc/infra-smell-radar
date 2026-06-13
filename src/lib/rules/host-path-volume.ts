// Rule: host-path-volume (medium)
// Fires when a pod mounts a hostPath volume.

import type { Finding, ParsedResource } from '../types';
import type { Rule } from '../engine/rule';
import { getPodSpec, WORKLOAD_KINDS } from './helpers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

export const hostPathVolumeRule: Rule = {
  id: 'host-path-volume',
  name: 'Host Path Volume',
  severity: 'medium',
  appliesTo: WORKLOAD_KINDS,

  evaluate(resource: ParsedResource): Finding[] {
    const podSpec = getPodSpec(resource);
    if (!podSpec) return [];
    const findings: Finding[] = [];

    const volumes = (podSpec as AnyObj)?.volumes;
    if (!Array.isArray(volumes)) return [];

    (volumes as AnyObj[]).forEach((vol: AnyObj, idx: number) => {
      if (vol?.hostPath !== undefined) {
        findings.push({
          id: `host-path-volume__${resource.kind}__${resource.name}__${idx}`,
          ruleId: 'host-path-volume',
          ruleName: 'Host Path Volume',
          severity: 'medium',
          resourceKind: resource.kind,
          resourceName: resource.name,
          fieldPath: `spec.volumes[${idx}].hostPath`,
          reason: `Volume "${vol.name ?? idx}" mounts a hostPath ("${vol.hostPath?.path ?? '?'}"). HostPath mounts expose the host filesystem to the pod and make workloads non-portable. Use PersistentVolumeClaims instead.`,
          autoFixable: false,
        });
      }
    });

    return findings;
  },
};
