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
});
