// Rule: latest-image-tag (high)
// Fires when a container image uses the :latest tag or has no tag at all.

import type { Finding, ParsedResource } from '../types';
import type { Rule } from '../engine/rule';
import { getPodSpec, getAllContainers, WORKLOAD_KINDS } from './helpers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

function imageUsesLatest(image: string): boolean {
  if (!image) return true; // no image = unpinned
  // Strip registry prefix if present (e.g. "docker.io/nginx:latest")
  const tagSep = image.lastIndexOf(':');
  if (tagSep === -1) return true; // no tag = defaults to latest
  const tag = image.slice(tagSep + 1);
  return tag === 'latest' || tag === '';
}

export const latestImageTagRule: Rule = {
  id: 'latest-image-tag',
  name: 'Unpinned Image Tag (:latest)',
  severity: 'high',
  appliesTo: WORKLOAD_KINDS,

  evaluate(resource: ParsedResource): Finding[] {
    const podSpec = getPodSpec(resource);
    if (!podSpec) return [];
    const findings: Finding[] = [];

    getAllContainers(podSpec).forEach((container: AnyObj, idx: number) => {
      const image: string = container?.image ?? '';
      if (imageUsesLatest(image)) {
        findings.push({
          id: `latest-image-tag__${resource.kind}__${resource.name}__${idx}`,
          ruleId: 'latest-image-tag',
          ruleName: 'Unpinned Image Tag (:latest)',
          severity: 'high',
          resourceKind: resource.kind,
          resourceName: resource.name,
          fieldPath: `spec.containers[${idx}].image`,
          reason: `Container "${container.name ?? idx}" uses image "${image || '(none)'}" which is unpinned (no tag or :latest). Pin to a specific digest or semver tag for reproducible deployments.`,
          autoFixable: false, // can't guess the correct tag
        });
      }
    });

    return findings;
  },
};
