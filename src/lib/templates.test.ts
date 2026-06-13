import { describe, it, expect } from 'vitest';
import { renderReason, TEMPLATE_RULE_IDS } from './templates';
import { RULE_SEVERITY } from './scoring';

describe('templates', () => {
  it('renders privileged-container reason with container name', () => {
    const reason = renderReason('privileged-container', { containerName: 'api' });
    expect(reason).toContain('api');
    expect(reason).toContain('privileged');
  });

  it('renders host-network reason with resource info', () => {
    const reason = renderReason('host-network', { resourceKind: 'Deployment', resourceName: 'my-app' });
    expect(reason).toContain('my-app');
    expect(reason).toContain('host network');
  });

  it('renders missing-resource-requests with field list', () => {
    const reason = renderReason('missing-resource-requests', { containerName: 'web', missingFields: 'cpu, memory' });
    expect(reason).toContain('web');
    expect(reason).toContain('cpu, memory');
  });

  it('returns fallback for unknown rule', () => {
    const reason = renderReason('totally-fake-rule', {});
    expect(reason).toContain('Unknown rule');
  });

  it('every rule in RULE_SEVERITY has a matching template', () => {
    const missingSeverity = Object.keys(RULE_SEVERITY).filter(
      (id) => !TEMPLATE_RULE_IDS.includes(id)
    );
    expect(missingSeverity).toHaveLength(0);
  });

  it('every template has a matching severity entry', () => {
    const missingTemplate = TEMPLATE_RULE_IDS.filter(
      (id) => !Object.keys(RULE_SEVERITY).includes(id)
    );
    expect(missingTemplate).toHaveLength(0);
  });
});
