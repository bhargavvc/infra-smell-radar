// Rule: latest-image-tag (high)
// Fires when a container image uses the :latest tag, has no tag, or has an empty tag.
// Handles:
//   - Plain images: "nginx" (no tag = latest), "nginx:latest", "nginx:1.0"
//   - Registry-prefixed: "registry.example.com:5000/app:1.0"
//     (the port after a registry host must NOT be mistaken for a tag)
//   - Digest-pinned: "nginx@sha256:abc123" — these are always safe
//
// Algorithm: strip digest first; if @ found → not latest. Then find the last '/' to get
// the image name+tag segment; within that segment the last ':' is the tag separator.

import type { Finding, ParsedResource } from '../types';
import type { Rule } from '../engine/rule';
import { getPodSpec, getAllContainers, WORKLOAD_KINDS } from './helpers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

/**
 * Returns true if the image should be flagged as unpinned.
 *
 * Examples:
 *   "nginx"                            → true  (no tag)
 *   "nginx:latest"                     → true
 *   "nginx:1.25.3"                     → false
 *   "nginx@sha256:abc"                 → false (digest-pinned)
 *   "registry.io:5000/app"             → true  (no tag on image part)
 *   "registry.io:5000/app:1.0"         → false
 *   "registry.io:5000/app:latest"      → true
 *   "registry.io:5000/app@sha256:abc"  → false
 */
function imageUsesLatest(image: string): boolean {
  if (!image) return true; // no image = unpinned

  // Digest-pinned images are always safe
  if (image.includes('@sha256:')) return false;

  // Find the last '/' to separate the registry+path from the image-name segment.
  // The image-name segment is everything after the last '/'.
  // If there's no '/', the whole string is the image-name segment.
  const lastSlash = image.lastIndexOf('/');
  const imageSegment = lastSlash === -1 ? image : image.slice(lastSlash + 1);

  // Within the image segment, find the ':' separator for the tag.
  const colonIdx = imageSegment.lastIndexOf(':');
  if (colonIdx === -1) return true; // no tag in image segment = implicitly :latest

  const tag = imageSegment.slice(colonIdx + 1);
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

    const mainContainers: AnyObj[] = Array.isArray(podSpec?.containers)
      ? (podSpec.containers as AnyObj[])
      : [];
    const initContainers: AnyObj[] = Array.isArray(podSpec?.initContainers)
      ? (podSpec.initContainers as AnyObj[])
      : [];

    mainContainers.forEach((container: AnyObj, idx: number) => {
      const image: string = container?.image ?? '';
      if (imageUsesLatest(image)) {
        findings.push({
          id: `latest-image-tag__${resource.kind}__${resource.name}__${idx}`,
          ruleId: 'latest-image-tag',
          ruleName: 'Unpinned Image Tag (:latest)',
          severity: 'high',
          resourceKind: resource.kind,
          resourceName: resource.name,
          fieldPath: `spec.template.spec.containers[${idx}].image`,
          reason: `Container "${container.name ?? idx}" uses image "${image || '(none)'}" which is unpinned (no tag or :latest). Pin to a specific digest or semver tag for reproducible deployments.`,
          autoFixable: false, // can't guess the correct tag
        });
      }
    });

    initContainers.forEach((container: AnyObj, idx: number) => {
      const image: string = container?.image ?? '';
      if (imageUsesLatest(image)) {
        findings.push({
          id: `latest-image-tag__${resource.kind}__${resource.name}__init__${idx}`,
          ruleId: 'latest-image-tag',
          ruleName: 'Unpinned Image Tag (:latest)',
          severity: 'high',
          resourceKind: resource.kind,
          resourceName: resource.name,
          fieldPath: `spec.template.spec.initContainers[${idx}].image`,
          reason: `Init container "${container.name ?? idx}" uses image "${image || '(none)'}" which is unpinned (no tag or :latest). Pin to a specific digest or semver tag for reproducible deployments.`,
          autoFixable: false,
        });
      }
    });

    return findings;
  },
};
