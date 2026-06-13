// Rule: run-as-root (critical)
// Fires when a container explicitly sets runAsUser: 0, or runAsNonRoot is false/absent
// and runAsUser is 0 or undefined (defaulting to root).
// We check: securityContext.runAsUser === 0 OR securityContext.runAsNonRoot === false explicitly.

import type { Finding, ParsedResource } from '../types';
import type { Rule } from '../engine/rule';
import { getPodSpec, getContainers, WORKLOAD_KINDS } from './helpers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

export const runAsRootRule: Rule = {
  id: 'run-as-root',
  name: 'Container Runs as Root',
  severity: 'critical',
  appliesTo: WORKLOAD_KINDS,

  evaluate(resource: ParsedResource): Finding[] {
    const podSpec = getPodSpec(resource);
    if (!podSpec) return [];
    const findings: Finding[] = [];

    // Also check pod-level securityContext
    const podSc = (podSpec as AnyObj)?.securityContext as AnyObj | undefined;
    const podRunAsNonRoot = podSc?.runAsNonRoot;
    const podRunAsUser = podSc?.runAsUser;

    getContainers(podSpec).forEach((container: AnyObj, idx: number) => {
      const cSc = container?.securityContext as AnyObj | undefined;

      // Determine effective runAsUser and runAsNonRoot by merging pod-level + container-level
      const runAsUser = cSc?.runAsUser ?? podRunAsUser;
      const runAsNonRoot = cSc?.runAsNonRoot ?? podRunAsNonRoot;

      const isRoot =
        runAsUser === 0 ||
        runAsNonRoot === false;

      if (isRoot) {
        findings.push({
          id: `run-as-root__${resource.kind}__${resource.name}__${idx}`,
          ruleId: 'run-as-root',
          ruleName: 'Container Runs as Root',
          severity: 'critical',
          resourceKind: resource.kind,
          resourceName: resource.name,
          fieldPath: `spec.containers[${idx}].securityContext.runAsUser`,
          reason: `Container "${container.name ?? idx}" may run as UID 0 (root). Set runAsNonRoot: true and a non-zero runAsUser to enforce least-privilege.`,
          autoFixable: true,
        });
      }
    });

    return findings;
  },
};
