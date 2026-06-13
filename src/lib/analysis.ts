// Analysis orchestration — YAML in → parse → rules → grade → patch → cost → AnalysisReport out.
// Runs entirely server-side-local. NO external fetch, NO LLM.

import { ingestYaml } from './ingestion';
import { runRules } from './engine/runner';
import { getAllRules } from './engine/rule';
import { computeScore } from './scoring';
import { generatePatch } from './patch';
import { computeCostDelta } from './cost';
import type { AnalysisReport, Finding, IngestionError } from './types';

// Ensure all rules are registered
import './rules/index';

export interface AnalysisInput {
  yaml: string;
}

export interface AnalysisSuccess {
  ok: true;
  report: AnalysisReport;
}

export interface AnalysisError {
  ok: false;
  message: string;
  ingestionErrors?: IngestionError[];
}

export type AnalysisResult = AnalysisSuccess | AnalysisError;

/**
 * Run a full analysis on the provided YAML string.
 * Returns an AnalysisResult — either a full report or an error.
 *
 * IMPORTANT: This function is synchronous and makes ZERO network calls.
 * All detection, grading, patching, and cost estimation is deterministic and local.
 */
export function analyze(input: AnalysisInput): AnalysisResult {
  const { yaml } = input;

  if (!yaml || yaml.trim() === '') {
    return { ok: false, message: 'No YAML provided.' };
  }

  // Step 1: Ingest
  const ingested = ingestYaml(yaml);

  if (ingested.resources.length === 0) {
    return {
      ok: false,
      message:
        ingested.errors.length > 0
          ? `Failed to parse any valid Kubernetes resources: ${ingested.errors.map((e) => e.message).join('; ')}`
          : 'No valid Kubernetes resources found in the submitted YAML.',
      ingestionErrors: ingested.errors,
    };
  }

  // Step 2: Run rules
  const rules = getAllRules();
  const { findings: rawFindings } = runRules(ingested.resources, rules);

  // Step 3: Cross-resource post-processing
  // Suppress missing-pdb findings if a PDB exists in the same submission
  // that targets the deployment by name (selector.matchLabels.app or label match).
  const pdbResources = ingested.resources.filter((r) => r.kind === 'PodDisruptionBudget');
  const hpaResources = ingested.resources.filter(
    (r) => r.kind === 'HorizontalPodAutoscaler'
  );

  // Build a set of deployment names that are covered by a PDB.
  // A PDB covers a deployment when its selector.matchLabels.app matches the deployment name.
  // We exclusively look at the "app" label key, not all arbitrary matchLabels values,
  // to avoid false suppression on unrelated labels (e.g. version, tier).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdbTargets = new Set<string>(
    pdbResources.flatMap((pdb) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sel = (pdb.raw as any)?.spec?.selector?.matchLabels ?? {};
      // Only the "app" label is used to match the deployment by name
      const appLabel = sel['app'];
      return appLabel ? [String(appLabel)] : [];
    })
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hpaTargets = new Set<string>(
    hpaResources.flatMap((hpa) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const ref = (hpa.raw as any)?.spec?.scaleTargetRef?.name ?? '';
      return ref ? [String(ref)] : [];
    })
  );

  const findings: Finding[] = rawFindings.filter((f) => {
    if (f.ruleId === 'missing-pdb') {
      // Suppress if there's a PDB that mentions this resource's name in its labels
      if (pdbTargets.has(f.resourceName)) return false;
      // Also suppress if a PDB resource name matches "<resourceName>-pdb" pattern
      const matchName = `${f.resourceName}-pdb`;
      if (pdbResources.some((p) => p.name === matchName)) return false;
    }
    if (f.ruleId === 'missing-hpa') {
      if (hpaTargets.has(f.resourceName)) return false;
    }
    return true;
  });

  // Step 4: Grade
  const { score, grade } = computeScore(findings.map((f) => f.severity));

  // Step 5: Patch
  const { correctedYaml } = generatePatch(yaml, ingested.resources, findings);

  // Step 6: Cost delta (pass findings so over-provisioned containers can show real savings)
  const costDelta = computeCostDelta(ingested.resources, findings);

  const report: AnalysisReport = {
    findings,
    grade,
    score,
    correctedYaml,
    costDelta,
    resourceCount: ingested.resources.length,
  };

  return { ok: true, report };
}
