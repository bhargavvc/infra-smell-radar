import { describe, it, expect } from 'vitest';
import { analyze } from './analysis';

const BAD_MANIFEST = `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: bad-app
spec:
  replicas: 3
  selector:
    matchLabels:
      app: bad-app
  template:
    metadata:
      labels:
        app: bad-app
    spec:
      hostNetwork: true
      containers:
        - name: api
          image: myapp:latest
          securityContext:
            privileged: true
            runAsUser: 0
`;

const CLEAN_MANIFEST = `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: good-app
spec:
  replicas: 1
  selector:
    matchLabels:
      app: good-app
  template:
    metadata:
      labels:
        app: good-app
    spec:
      containers:
        - name: api
          image: myapp:1.2.3
          securityContext:
            runAsNonRoot: true
            runAsUser: 1000
            readOnlyRootFilesystem: true
            allowPrivilegeEscalation: false
            capabilities:
              drop: [ALL]
          resources:
            requests:
              cpu: 100m
              memory: 128Mi
            limits:
              cpu: 500m
              memory: 512Mi
          livenessProbe:
            httpGet:
              path: /healthz
              port: 8080
          readinessProbe:
            httpGet:
              path: /ready
              port: 8080
`;

describe('analyze()', () => {
  it('returns ok:false for empty input', () => {
    const result = analyze({ yaml: '' });
    expect(result.ok).toBe(false);
  });

  it('returns ok:false for invalid YAML', () => {
    const result = analyze({ yaml: 'not: valid: yaml: {{{' });
    expect(result.ok).toBe(false);
  });

  it('bad manifest returns ok:true with all four outputs', () => {
    const result = analyze({ yaml: BAD_MANIFEST });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const { report } = result;
    expect(report.findings.length).toBeGreaterThan(0);
    expect(['A', 'B', 'C', 'D', 'F']).toContain(report.grade);
    expect(report.score).toBeGreaterThanOrEqual(0);
    expect(report.score).toBeLessThanOrEqual(100);
    expect(report.correctedYaml).toBeTruthy();
    expect(report.costDelta.snapshotDate).toBe('2024-12-01');
    expect(report.resourceCount).toBe(1);
  });

  it('bad manifest grades F (many criticals)', () => {
    const result = analyze({ yaml: BAD_MANIFEST });
    if (!result.ok) throw new Error('Expected ok');
    // host-network (critical) + privileged (critical) + run-as-root (critical) = 75 penalty → F
    expect(result.report.grade).toBe('F');
  });

  it('clean manifest grades A', () => {
    const result = analyze({ yaml: CLEAN_MANIFEST });
    if (!result.ok) throw new Error('Expected ok');
    // Good manifest has 1 replica so no PDB/HPA flags; no other smells
    expect(result.report.grade).toBe('A');
  });

  it('findings are sorted critical first', () => {
    const result = analyze({ yaml: BAD_MANIFEST });
    if (!result.ok) throw new Error('Expected ok');
    const { findings } = result.report;
    if (findings.length >= 2) {
      const order = ['critical', 'high', 'medium', 'low'];
      for (let i = 1; i < findings.length; i++) {
        expect(order.indexOf(findings[i - 1].severity)).toBeLessThanOrEqual(
          order.indexOf(findings[i].severity)
        );
      }
    }
  });

  it('corrected YAML is a non-empty string', () => {
    const result = analyze({ yaml: BAD_MANIFEST });
    if (!result.ok) throw new Error('Expected ok');
    expect(result.report.correctedYaml.length).toBeGreaterThan(10);
  });

  it('pdb suppression: manifest with explicit PDB removes missing-pdb finding', () => {
    const yaml = `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: my-app
spec:
  replicas: 3
  selector:
    matchLabels:
      app: my-app
  template:
    metadata:
      labels:
        app: my-app
    spec:
      containers:
        - name: api
          image: nginx:1.25.0
          securityContext:
            runAsNonRoot: true
            runAsUser: 1000
          resources:
            requests:
              cpu: 100m
              memory: 128Mi
            limits:
              cpu: 500m
              memory: 512Mi
          livenessProbe:
            httpGet:
              path: /healthz
              port: 8080
          readinessProbe:
            httpGet:
              path: /ready
              port: 8080
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: my-app-pdb
spec:
  minAvailable: 2
  selector:
    matchLabels:
      app: my-app
`;
    const result = analyze({ yaml });
    if (!result.ok) throw new Error('Expected ok');
    const pdbFindings = result.report.findings.filter((f) => f.ruleId === 'missing-pdb');
    expect(pdbFindings).toHaveLength(0);
  });
});
