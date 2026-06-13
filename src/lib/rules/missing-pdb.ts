// Rule: missing-pdb (medium)
// Detects Deployments/StatefulSets with replicas > 1 that have no corresponding
// PodDisruptionBudget in the same manifest.
// Note: We can only check within the submitted manifest — cross-manifest PDBs are invisible.

import type { Finding, ParsedResource } from '../types';
import type { Rule } from '../engine/rule';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

/**
 * This rule is unusual: it needs the full resource list to check for a matching PDB.
 * We implement it as a standard Rule and rely on the runner calling it per-resource;
 * the global PDB check is done in the orchestrator (analysis.ts) post-processing.
 * Here we mark the absence at the resource level — the orchestrator can suppress if a PDB exists.
 */
export const missingPdbRule: Rule = {
  id: 'missing-pdb',
  name: 'Missing PodDisruptionBudget',
  severity: 'medium',
  appliesTo: ['Deployment', 'StatefulSet'],

  evaluate(resource: ParsedResource): Finding[] {
    const raw = resource.raw as AnyObj;
    const replicas = raw?.spec?.replicas ?? 1;

    // Only flag if replicas > 1 (single-replica workloads don't need a PDB)
    if (replicas <= 1) return [];

    // We return a finding with a special marker; the orchestrator will remove it
    // if a matching PDB is found in the same submission.
    return [
      {
        id: `missing-pdb__${resource.kind}__${resource.name}`,
        ruleId: 'missing-pdb',
        ruleName: 'Missing PodDisruptionBudget',
        severity: 'medium',
        resourceKind: resource.kind,
        resourceName: resource.name,
        fieldPath: 'metadata.name',
        reason: `${resource.kind} "${resource.name}" has ${replicas} replicas but no PodDisruptionBudget was found in the submitted manifest. A PDB prevents all replicas from being evicted simultaneously during node maintenance.`,
        autoFixable: false,
      },
    ];
  },
};
