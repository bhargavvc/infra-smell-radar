// Rule interface and registry for the deterministic rules engine.
// No LLM, no network — pure TypeScript static analysis of parsed K8s objects.

import type { Finding, ParsedResource, Severity } from '../types';

/** A single rule in the engine */
export interface Rule {
  /** Unique stable identifier, e.g. "missing-liveness-probe" */
  id: string;
  /** Human-readable rule name */
  name: string;
  /** Severity of findings this rule produces */
  severity: Severity;
  /**
   * K8s resource kinds this rule applies to.
   * Pass `['*']` to apply to all kinds.
   */
  appliesTo: string[];
  /**
   * Evaluate the rule against a single resource.
   * Returns zero or more findings.
   * MUST NOT perform any I/O or network calls.
   */
  evaluate(resource: ParsedResource): Finding[];
}

/** Global rule registry — rules register themselves here */
const ruleRegistry: Rule[] = [];

/** Register a rule (called from each rule module at module init) */
export function registerRule(rule: Rule): void {
  // Prevent duplicate registration
  if (ruleRegistry.some((r) => r.id === rule.id)) {
    return;
  }
  ruleRegistry.push(rule);
}

/** Return a copy of all registered rules */
export function getAllRules(): Rule[] {
  return [...ruleRegistry];
}
