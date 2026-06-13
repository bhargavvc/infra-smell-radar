// Rule: run-as-root (critical)
// Fires when a container is known to run as root.
// A container is considered root when:
//   - runAsUser === 0  (explicit root UID), OR
//   - runAsNonRoot === false AND there is no positive non-zero runAsUser set.
// Does NOT fire when runAsUser is a positive non-zero UID, even if runAsNonRoot is absent/false.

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

      // If runAsUser is a positive non-zero integer, the container is not root regardless
      // of what runAsNonRoot says. Only flag as root when:
      //   1. runAsUser is explicitly 0, or
      //   2. runAsNonRoot is explicitly false AND runAsUser is not a positive non-zero number.
      const hasPositiveUid =
        typeof runAsUser === 'number' && Number.isInteger(runAsUser) && runAsUser > 0;

      const isRoot =
        runAsUser === 0 ||
        (runAsNonRoot === false && !hasPositiveUid);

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
          autoFixable: false,
        });
      }
    });

    return findings;
  },
};
