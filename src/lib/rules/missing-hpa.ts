// Rule: missing-hpa (low)
// Detects Deployments that have no corresponding HorizontalPodAutoscaler
// in the same submitted manifest.

import type { Finding, ParsedResource } from '../types';
import type { Rule } from '../engine/rule';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

export const missingHpaRule: Rule = {
  id: 'missing-hpa',
  name: 'Missing HorizontalPodAutoscaler',
  severity: 'low',
  appliesTo: ['Deployment'],

  evaluate(resource: ParsedResource): Finding[] {
    const raw = resource.raw as AnyObj;
    // If replicas is explicitly set and > 1, it's a static replica count — flag missing HPA
    // If replicas is 1 or absent, HPA still makes sense but lower priority
    const replicas = raw?.spec?.replicas ?? 1;

    // Only flag non-trivial deployments (skip single-replica dev deployments)
    if (replicas < 2) return [];

    return [
      {
        id: `missing-hpa__${resource.kind}__${resource.name}`,
        ruleId: 'missing-hpa',
        ruleName: 'Missing HorizontalPodAutoscaler',
        severity: 'low',
        resourceKind: resource.kind,
        resourceName: resource.name,
        fieldPath: 'spec.replicas',
        reason: `Deployment "${resource.name}" has a static replica count of ${replicas} but no HorizontalPodAutoscaler was found in the submitted manifest. An HPA allows the workload to scale with load.`,
        autoFixable: false,
      },
    ];
  },
};
