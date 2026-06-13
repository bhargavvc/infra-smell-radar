// Core domain types for Infra Smell Radar
// All detection is deterministic — no LLM, no network calls

/** Severity levels for findings, ordered critical > high > medium > low */
export type Severity = 'critical' | 'high' | 'medium' | 'low';

/** Severity ordering for sort (lower index = higher severity) */
export const SEVERITY_ORDER: Severity[] = ['critical', 'high', 'medium', 'low'];

/** A normalized Kubernetes resource parsed from YAML */
export interface ParsedResource {
  /** e.g. "Deployment", "Service", "StatefulSet" */
  kind: string;
  /** Metadata name */
  name: string;
  /** Full raw parsed object */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  raw: Record<string, any>;
}

/** Template arguments for reason interpolation */
export type ReasonTemplateArgs = Record<string, string>;

/** A single detected smell */
export interface Finding {
  /** Unique finding id (ruleId + resource + field) */
  id: string;
  /** Rule that generated this finding */
  ruleId: string;
  /** Human-readable rule name */
  ruleName: string;
  severity: Severity;
  /** Offending resource kind, e.g. "Deployment" */
  resourceKind: string;
  /** Offending resource name */
  resourceName: string;
  /** Dot-notation field path, e.g. "spec.containers[0].resources.limits" */
  fieldPath: string;
  /** Plain-language reason from local template */
  reason: string;
  /** Whether this finding can be auto-fixed in the patch */
  autoFixable: boolean;
}

/** Result from a single rule evaluation */
export interface RuleResult {
  findings: Finding[];
}

/** The full analysis report returned to the UI */
export interface AnalysisReport {
  /** All findings sorted by severity */
  findings: Finding[];
  /** A–F letter grade */
  grade: Grade;
  /** Numeric score 0–100 (100 = perfect) */
  score: number;
  /** Corrected YAML string with auto-fixes applied */
  correctedYaml: string;
  /** Monthly cost delta estimate */
  costDelta: CostDelta;
  /** Snapshot of resources detected */
  resourceCount: number;
}

/** Grade letter */
export type Grade = 'A' | 'B' | 'C' | 'D' | 'F';

/** Monthly cost delta */
export interface CostDelta {
  /** Estimated current monthly cost in USD */
  currentMonthlyUsd: number;
  /** Estimated recommended monthly cost in USD */
  recommendedMonthlyUsd: number;
  /** Delta: positive means savings */
  savingsUsd: number;
  /** Pricing snapshot date, ISO format e.g. "2024-06-01" */
  snapshotDate: string;
  /** Cloud/region the pricing was sourced from */
  snapshotSource: string;
}

/** YAML ingestion result */
export interface IngestionResult {
  /** Successfully parsed resources */
  resources: ParsedResource[];
  /** Any parse errors (malformed docs) */
  errors: IngestionError[];
}

/** A parse error for a document */
export interface IngestionError {
  /** 1-based document index */
  docIndex: number;
  message: string;
}
