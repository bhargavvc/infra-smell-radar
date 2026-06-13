// Rule: missing-security-context (high)
// Fires when a container (including initContainers) has no securityContext field at all.

import type { Finding, ParsedResource } from '../types';
import type { Rule } from '../engine/rule';
import { getPodSpec, WORKLOAD_KINDS } from './helpers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

export const missingSecurityContextRule: Rule = {
  id: 'missing-security-context',
  name: 'Missing Security Context',
  severity: 'high',
  appliesTo: WORKLOAD_KINDS,

  evaluate(resource: ParsedResource): Finding[] {
    const podSpec = getPodSpec(resource);
    if (!podSpec) return [];
    const findings: Finding[] = [];

    const mainContainers: AnyObj[] = Array.isArray(podSpec?.containers)
      ? (podSpec.containers as AnyObj[])
      : [];
    const initContainers: AnyObj[] = Array.isArray(podSpec?.initContainers)
      ? (podSpec.initContainers as AnyObj[])
      : [];

    mainContainers.forEach((container: AnyObj, idx: number) => {
      if (
        container?.securityContext === undefined ||
        container?.securityContext === null
      ) {
        findings.push({
          id: `missing-security-context__${resource.kind}__${resource.name}__${idx}`,
          ruleId: 'missing-security-context',
          ruleName: 'Missing Security Context',
          severity: 'high',
          resourceKind: resource.kind,
          resourceName: resource.name,
          fieldPath: `spec.template.spec.containers[${idx}].securityContext`,
          reason: `Container "${container.name ?? idx}" has no securityContext. Add a securityContext with runAsNonRoot: true, readOnlyRootFilesystem: true, and drop ALL capabilities.`,
          autoFixable: true,
        });
      }
    });

    initContainers.forEach((container: AnyObj, idx: number) => {
      if (
        container?.securityContext === undefined ||
        container?.securityContext === null
      ) {
        findings.push({
          id: `missing-security-context__${resource.kind}__${resource.name}__init__${idx}`,
          ruleId: 'missing-security-context',
          ruleName: 'Missing Security Context',
          severity: 'high',
          resourceKind: resource.kind,
          resourceName: resource.name,
          fieldPath: `spec.template.spec.initContainers[${idx}].securityContext`,
          reason: `Init container "${container.name ?? idx}" has no securityContext. Add a securityContext with runAsNonRoot: true, readOnlyRootFilesystem: true, and drop ALL capabilities.`,
          autoFixable: true,
        });
      }
    });

    return findings;
  },
};
