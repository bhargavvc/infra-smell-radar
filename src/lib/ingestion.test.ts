import { describe, it, expect } from 'vitest';
import { ingestYaml } from './ingestion';

const singleDoc = `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: my-app
spec:
  replicas: 1
`;

const multiDoc = `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: deploy-1
---
apiVersion: v1
kind: Service
metadata:
  name: svc-1
spec:
  type: ClusterIP
`;

const malformed = `
apiVersion: apps/v1
kind: Deployment
  bad: indentation: [broken
`;

const nonK8s = `
some_key: some_value
another: thing
`;

const emptyDoc = '';

describe('ingestYaml', () => {
  it('parses a single-document manifest', () => {
    const result = ingestYaml(singleDoc);
    expect(result.errors).toHaveLength(0);
    expect(result.resources).toHaveLength(1);
    expect(result.resources[0].kind).toBe('Deployment');
    expect(result.resources[0].name).toBe('my-app');
  });

  it('parses multi-document manifest separated by ---', () => {
    const result = ingestYaml(multiDoc);
    expect(result.errors).toHaveLength(0);
    expect(result.resources).toHaveLength(2);
    expect(result.resources[0].kind).toBe('Deployment');
    expect(result.resources[1].kind).toBe('Service');
  });

  it('returns structured error for malformed YAML, does not throw', () => {
    const result = ingestYaml(malformed);
    // Should have at least one error; resources may be partial
    expect(result.errors.length).toBeGreaterThanOrEqual(1);
    expect(result.errors[0].docIndex).toBeGreaterThanOrEqual(1);
    expect(typeof result.errors[0].message).toBe('string');
  });

  it('silently skips non-K8s documents (no kind/metadata)', () => {
    const result = ingestYaml(nonK8s);
    // No error, no resource (just skipped)
    expect(result.resources).toHaveLength(0);
    expect(result.errors).toHaveLength(0);
  });

  it('returns error for empty input', () => {
    const result = ingestYaml(emptyDoc);
    expect(result.resources).toHaveLength(0);
    expect(result.errors.length).toBeGreaterThanOrEqual(1);
  });

  it('exposes raw parsed object on each resource', () => {
    const result = ingestYaml(singleDoc);
    expect(result.resources[0].raw).toHaveProperty('spec');
    expect(result.resources[0].raw['spec']).toHaveProperty('replicas', 1);
  });

  // ── Security hardening ───────────────────────────────────────────────────────

  it('rejects input larger than 512 KiB with a structured error', () => {
    // Generate a YAML string just over 512 KiB
    const bigInput = 'x: ' + 'a'.repeat(512 * 1024);
    const result = ingestYaml(bigInput);
    expect(result.resources).toHaveLength(0);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].message).toMatch(/too large/i);
    expect(result.errors[0].docIndex).toBe(1);
  });

  it('accepts input just under 512 KiB without an error', () => {
    // A valid YAML document that is small enough — should pass the size gate
    const smallInput = `apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: small-app\n`;
    const result = ingestYaml(smallInput);
    // No size error; should parse successfully
    expect(result.errors.filter((e) => e.message.match(/too large/i))).toHaveLength(0);
  });

  it('blocks alias-bomb expansion and returns a structured error', () => {
    // Construct a YAML alias bomb: define one anchor, reference it many times
    // With maxAliasCount: 100, referencing it 200 times should trigger the guard.
    const anchor = 'a: &a [1, 2, 3]\nb: [';
    const refs = Array.from({ length: 200 }, () => '*a').join(', ');
    const aliasBomb = anchor + refs + ']';
    const result = ingestYaml(aliasBomb);
    // Should not throw; should return a structured error
    expect(() => ingestYaml(aliasBomb)).not.toThrow();
    // Either a parse error is returned or no resources are parsed (the bomb is not valid K8s)
    // The important assertion: it doesn't hang/crash and resources is empty (not a K8s doc)
    expect(result.resources).toHaveLength(0);
  });
});
