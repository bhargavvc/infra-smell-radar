// Scoring model — deterministic, no LLM, no network.
// Approved at GATE 2 (Option A, 2026-06-13): no critical-cap variant.
//
// Score = max(0, 100 − Σ penalties)
// Grade thresholds: A 90–100 · B 75–89 · C 55–74 · D 35–54 · F 0–34

import type { Severity, Grade } from './types';

/** Penalty weight per finding, by severity */
export const SEVERITY_WEIGHTS: Record<Severity, number> = {
  critical: 25,
  high: 10,
  medium: 4,
  low: 1,
};

/** Which rule IDs carry which severity (single source of truth) */
export const RULE_SEVERITY: Record<string, Severity> = {
  // Critical ×25
  'privileged-container': 'critical',
  'run-as-root': 'critical',
  'host-network': 'critical',

  // High ×10
  'latest-image-tag': 'high',
  'missing-security-context': 'high',
  'missing-liveness-probe': 'high',
  'missing-readiness-probe': 'high',
  'missing-resource-requests': 'high',
  'missing-resource-limits': 'high',

  // Medium ×4
  'host-path-volume': 'medium',
  'public-load-balancer': 'medium',
  'over-provisioned-requests': 'medium',
  'missing-pdb': 'medium',

  // Low ×1
  'missing-hpa': 'low',
};

/** Grade boundaries (inclusive lower bound) */
const GRADE_BANDS: Array<{ min: number; grade: Grade }> = [
  { min: 90, grade: 'A' },
  { min: 75, grade: 'B' },
  { min: 55, grade: 'C' },
  { min: 35, grade: 'D' },
  { min: 0, grade: 'F' },
];

/**
 * Compute a numeric score and letter grade from a list of severity strings.
 * Score = max(0, 100 - sum of weights). Grade from approved thresholds.
 */
export function computeScore(severities: Severity[]): { score: number; grade: Grade } {
  const penalty = severities.reduce((sum, s) => sum + (SEVERITY_WEIGHTS[s] ?? 0), 0);
  const score = Math.max(0, 100 - penalty);
  const grade = GRADE_BANDS.find((b) => score >= b.min)!.grade;
  return { score, grade };
}
