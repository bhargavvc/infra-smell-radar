// Local reason template module — maps ruleId to a plain-language template function.
// Pure function, no I/O, no network. Each template takes an args object and returns
// a human-readable reason string. The rules already embed reasons, but this module
// is the authoritative registry for external callers (UI, tests, report generator).

import type { Finding } from './types';

/** Template function: takes context args and returns a reason string */
export type ReasonFn = (args: ReasonArgs) => string;

export interface ReasonArgs {
  containerName?: string;
  containerIndex?: number;
  resourceKind?: string;
  resourceName?: string;
  fieldPath?: string;
  imageValue?: string;
  missingFields?: string;
  issueDetail?: string;
  replicaCount?: number;
  volumeName?: string;
  volumePath?: string;
}

const TEMPLATES: Record<string, ReasonFn> = {
  'privileged-container': ({ containerName }) =>
    `Container "${containerName ?? 'unknown'}" runs as privileged. Privileged containers have unrestricted host access and can escape the container boundary. Set securityContext.privileged: false.`,

  'run-as-root': ({ containerName }) =>
    `Container "${containerName ?? 'unknown'}" may run as UID 0 (root). Set runAsNonRoot: true and a non-zero runAsUser (e.g. 1000) to enforce least-privilege.`,

  'host-network': ({ resourceKind, resourceName }) =>
    `${resourceKind} "${resourceName}" uses the host network namespace. This exposes all host network interfaces to the pod. Remove spec.hostNetwork or set it to false.`,

  'latest-image-tag': ({ containerName, imageValue }) =>
    `Container "${containerName ?? 'unknown'}" uses image "${imageValue ?? '(none)'}" which is unpinned (no tag or :latest). Pin to a specific digest or semver tag for reproducible deployments.`,

  'missing-security-context': ({ containerName }) =>
    `Container "${containerName ?? 'unknown'}" has no securityContext. Add one with runAsNonRoot: true, readOnlyRootFilesystem: true, and drop ALL capabilities.`,

  'missing-liveness-probe': ({ containerName }) =>
    `Container "${containerName ?? 'unknown'}" has no livenessProbe. Without one, Kubernetes cannot detect and restart a hung or deadlocked process.`,

  'missing-readiness-probe': ({ containerName }) =>
    `Container "${containerName ?? 'unknown'}" has no readinessProbe. Without one, Kubernetes may route traffic to pods that are not yet ready to serve requests.`,

  'missing-resource-requests': ({ containerName, missingFields }) =>
    `Container "${containerName ?? 'unknown'}" is missing resource requests for: ${missingFields ?? 'cpu, memory'}. Without requests the scheduler cannot make informed placement decisions.`,

  'missing-resource-limits': ({ containerName, missingFields }) =>
    `Container "${containerName ?? 'unknown'}" is missing resource limits for: ${missingFields ?? 'cpu, memory'}. Without limits a single pod can starve the entire node.`,

  'over-provisioned-requests': ({ containerName, issueDetail }) =>
    `Container "${containerName ?? 'unknown'}" appears over-provisioned: ${issueDetail ?? 'exceeds recommended ceiling'}. Verify this is intentional — large requests reduce scheduling flexibility and increase cost.`,

  'host-path-volume': ({ volumeName, volumePath }) =>
    `Volume "${volumeName ?? 'unknown'}" mounts a hostPath ("${volumePath ?? '?'}"). HostPath mounts expose the host filesystem to the pod and make workloads non-portable. Use PersistentVolumeClaims instead.`,

  'public-load-balancer': ({ resourceName }) =>
    `Service "${resourceName}" is a public LoadBalancer. This provisions a cloud load balancer with a public IP. Verify this is intentional; prefer an internal LB or Ingress for internal traffic.`,

  'missing-pdb': ({ resourceKind, resourceName, replicaCount }) =>
    `${resourceKind} "${resourceName}" has ${replicaCount ?? 'multiple'} replicas but no PodDisruptionBudget was found in the submitted manifest. A PDB prevents all replicas from being evicted simultaneously during node maintenance.`,

  'missing-hpa': ({ resourceName, replicaCount }) =>
    `Deployment "${resourceName}" has a static replica count of ${replicaCount ?? 'multiple'} but no HorizontalPodAutoscaler was found. An HPA allows the workload to scale with load automatically.`,
};

/**
 * Get the reason string for a ruleId with args.
 * Falls back to the finding's embedded reason if no template registered.
 */
export function renderReason(ruleId: string, args: ReasonArgs): string {
  const fn = TEMPLATES[ruleId];
  if (!fn) return `Unknown rule: ${ruleId}`;
  return fn(args);
}

/** Convenience: given a Finding, return its rendered reason (re-renders from template). */
export function renderFindingReason(finding: Finding): string {
  // The finding already carries a pre-rendered reason from the rule.
  // This function is an escape-hatch for callers that want to re-render with custom args.
  return finding.reason;
}

/** List of all rule IDs that have templates (useful for completeness checks). */
export const TEMPLATE_RULE_IDS = Object.keys(TEMPLATES);
