// Shared helpers for rule implementations.
// No I/O, no network.

import type { ParsedResource } from '../types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

/**
 * Extract the pod spec from a resource that may be a Pod, Deployment,
 * StatefulSet, DaemonSet, Job, CronJob, ReplicaSet, etc.
 * Returns undefined if not found.
 */
export function getPodSpec(resource: ParsedResource): AnyObj | undefined {
  const raw = resource.raw as AnyObj;
  const kind = (resource.kind ?? '').toLowerCase();

  if (kind === 'pod') {
    return raw?.spec as AnyObj | undefined;
  }
  if (kind === 'cronjob') {
    return raw?.spec?.jobTemplate?.spec?.template?.spec as AnyObj | undefined;
  }
  // Deployment, StatefulSet, DaemonSet, ReplicaSet, Job
  return raw?.spec?.template?.spec as AnyObj | undefined;
}

/** Returns the array of container specs from a pod spec */
export function getContainers(podSpec: AnyObj): AnyObj[] {
  const containers = podSpec?.containers;
  if (!Array.isArray(containers)) return [];
  return containers as AnyObj[];
}

/** Returns init containers too */
export function getAllContainers(podSpec: AnyObj): AnyObj[] {
  const main = Array.isArray(podSpec?.containers) ? (podSpec.containers as AnyObj[]) : [];
  const init = Array.isArray(podSpec?.initContainers) ? (podSpec.initContainers as AnyObj[]) : [];
  return [...main, ...init];
}

/** Workload kinds that have a pod template */
export const WORKLOAD_KINDS = [
  'Pod',
  'Deployment',
  'StatefulSet',
  'DaemonSet',
  'ReplicaSet',
  'Job',
  'CronJob',
];
