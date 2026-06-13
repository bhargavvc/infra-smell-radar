import { describe, it, expect } from 'vitest';
import { runRules } from './runner';
import type { Rule } from './rule';
import type { ParsedResource, Finding } from '../types';

const makeResource = (kind: string, name: string, raw = {}): ParsedResource => ({
  kind,
  name,
  raw: { kind, metadata: { name }, ...raw },
});

const alwaysFindRule: Rule = {
  id: 'test-always',
  name: 'Always Finding',
  severity: 'high',
  appliesTo: ['Deployment'],
  evaluate(resource): Finding[] {
    return [
      {
        id: `test-always__${resource.name}`,
        ruleId: 'test-always',
        ruleName: 'Always Finding',
        severity: 'high',
        resourceKind: resource.kind,
        resourceName: resource.name,
        fieldPath: 'spec',
        reason: 'Test rule always fires',
        autoFixable: false,
      },
    ];
  },
};

const neverFindRule: Rule = {
  id: 'test-never',
  name: 'Never Finding',
  severity: 'low',
  appliesTo: ['Deployment'],
  evaluate(): Finding[] {
    return [];
  },
};

const wrongKindRule: Rule = {
  id: 'test-wrong-kind',
  name: 'Wrong Kind',
  severity: 'critical',
  appliesTo: ['StatefulSet'],
  evaluate(): Finding[] {
    return [
      {
        id: 'test-wrong',
        ruleId: 'test-wrong-kind',
        ruleName: 'Wrong Kind',
        severity: 'critical',
        resourceKind: 'StatefulSet',
        resourceName: 'x',
        fieldPath: '',
        reason: 'Should not appear',
        autoFixable: false,
      },
    ];
  },
};

describe('runRules', () => {
  it('returns findings from matching rules', () => {
    const resources = [makeResource('Deployment', 'my-app')];
    const { findings } = runRules(resources, [alwaysFindRule]);
    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('test-always');
    expect(findings[0].resourceName).toBe('my-app');
  });

  it('returns empty when rule fires no findings', () => {
    const resources = [makeResource('Deployment', 'clean')];
    const { findings } = runRules(resources, [neverFindRule]);
    expect(findings).toHaveLength(0);
  });

  it('skips rules that do not apply to the resource kind', () => {
    const resources = [makeResource('Deployment', 'my-app')];
    const { findings } = runRules(resources, [wrongKindRule]);
    expect(findings).toHaveLength(0);
  });

  it('sorts findings critical -> high -> medium -> low', () => {
    const critRule: Rule = {
      id: 'crit',
      name: 'Crit',
      severity: 'critical',
      appliesTo: ['*'],
      evaluate(r): Finding[] {
        return [{ id: 'crit-f', ruleId: 'crit', ruleName: 'Crit', severity: 'critical', resourceKind: r.kind, resourceName: r.name, fieldPath: '', reason: '', autoFixable: false }];
      },
    };
    const lowRule: Rule = {
      id: 'low',
      name: 'Low',
      severity: 'low',
      appliesTo: ['*'],
      evaluate(r): Finding[] {
        return [{ id: 'low-f', ruleId: 'low', ruleName: 'Low', severity: 'low', resourceKind: r.kind, resourceName: r.name, fieldPath: '', reason: '', autoFixable: false }];
      },
    };
    const resources = [makeResource('Deployment', 'x')];
    const { findings } = runRules(resources, [lowRule, critRule]);
    expect(findings[0].severity).toBe('critical');
    expect(findings[1].severity).toBe('low');
  });

  it('handles multiple resources and accumulates findings', () => {
    const resources = [
      makeResource('Deployment', 'app-1'),
      makeResource('Deployment', 'app-2'),
    ];
    const { findings } = runRules(resources, [alwaysFindRule]);
    expect(findings).toHaveLength(2);
  });
});
