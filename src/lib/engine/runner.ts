// Rules engine runner — maps resources x rules -> findings with stable field paths.
// No LLM, no network.

import type { Finding, ParsedResource } from '../types';
import { SEVERITY_ORDER } from '../types';
import type { Rule } from './rule';

export interface RunnerResult {
  findings: Finding[];
}

/**
 * Run all provided rules over all provided resources.
 * Returns findings sorted by severity (critical first).
 */
export function runRules(resources: ParsedResource[], rules: Rule[]): RunnerResult {
  const findings: Finding[] = [];

  for (const resource of resources) {
    for (const rule of rules) {
      // Check if rule applies to this resource kind
      const applies =
        rule.appliesTo.includes('*') ||
        rule.appliesTo.some(
          (k) => k.toLowerCase() === resource.kind.toLowerCase()
        );

      if (!applies) continue;

      let ruleFindings: Finding[];
      try {
        ruleFindings = rule.evaluate(resource);
      } catch {
        // Rule threw — surface as a low-severity finding rather than crashing
        ruleFindings = [
          {
            id: `${rule.id}__error__${resource.kind}__${resource.name}`,
            ruleId: rule.id,
            ruleName: rule.name,
            severity: 'low',
            resourceKind: resource.kind,
            resourceName: resource.name,
            fieldPath: '',
            reason: `Rule evaluation failed internally — please report this.`,
            autoFixable: false,
          },
        ];
      }

      findings.push(...ruleFindings);
    }
  }

  // Sort: critical -> high -> medium -> low
  findings.sort(
    (a, b) =>
      SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity)
  );

  return { findings };
}
