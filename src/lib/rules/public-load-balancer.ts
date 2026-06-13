// Rule: public-load-balancer (medium)
// Fires when a Service has type: LoadBalancer without an internal annotation.

import type { Finding, ParsedResource } from '../types';
import type { Rule } from '../engine/rule';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

// Known annotations that mark a load balancer as internal (GKE, AKS, AWS, generic)
const INTERNAL_LB_ANNOTATIONS = [
  'cloud.google.com/load-balancer-type', // GKE: "Internal"
  'networking.gke.io/load-balancer-type', // GKE newer
  'service.beta.kubernetes.io/azure-load-balancer-internal', // AKS: "true"
  'service.beta.kubernetes.io/aws-load-balancer-internal', // AWS: "true" / "0.0.0.0/0"
];

function isInternalLb(annotations: AnyObj): boolean {
  return INTERNAL_LB_ANNOTATIONS.some((key) => {
    const val = String(annotations?.[key] ?? '').toLowerCase();
    return val === 'true' || val === 'internal' || val === '0.0.0.0/0';
  });
}

export const publicLoadBalancerRule: Rule = {
  id: 'public-load-balancer',
  name: 'Public Load Balancer',
  severity: 'medium',
  appliesTo: ['Service'],

  evaluate(resource: ParsedResource): Finding[] {
    const raw = resource.raw as AnyObj;
    if (raw?.spec?.type !== 'LoadBalancer') return [];

    const annotations = (raw?.metadata?.annotations ?? {}) as AnyObj;
    if (isInternalLb(annotations)) return [];

    return [
      {
        id: `public-load-balancer__${resource.kind}__${resource.name}`,
        ruleId: 'public-load-balancer',
        ruleName: 'Public Load Balancer',
        severity: 'medium',
        resourceKind: resource.kind,
        resourceName: resource.name,
        fieldPath: 'spec.type',
        reason: `Service "${resource.name}" is a public LoadBalancer. This provisions a cloud load balancer with a public IP. Verify this is intentional; prefer an internal LB or Ingress for internal traffic.`,
        autoFixable: false,
      },
    ];
  },
};
