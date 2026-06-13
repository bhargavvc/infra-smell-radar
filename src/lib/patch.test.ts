import { describe, it, expect } from 'vitest';
import { generatePatch } from './patch';
import { ingestYaml } from './ingestion';
import { runRules } from './engine/runner';
import './rules/index'; // register all rules
import { getAllRules } from './engine/rule';

// A deliberately bad manifest: no probes, no resources, no security context,
// latest image, privileged, hostNetwork, 3 replicas with no PDB/HPA.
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

// A clean manifest with everything set correctly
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
            initialDelaySeconds: 15
            periodSeconds: 20
          readinessProbe:
            httpGet:
              path: /ready
              port: 8080
            initialDelaySeconds: 5
            periodSeconds: 10
`;

// Manifest with two containers — to test per-container application
const TWO_CONTAINER_MANIFEST = `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: two-container-app
spec:
  replicas: 2
  selector:
    matchLabels:
      app: two-container-app
  template:
    metadata:
      labels:
        app: two-container-app
    spec:
      containers:
        - name: main
          image: myapp:1.0.0
          securityContext:
            privileged: true
        - name: sidecar
          image: sidecar:2.0.0
          securityContext:
            runAsNonRoot: true
            allowPrivilegeEscalation: false
`;

// Manifest with an initContainer
const INIT_CONTAINER_MANIFEST = `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: init-app
spec:
  replicas: 1
  selector:
    matchLabels:
      app: init-app
  template:
    metadata:
      labels:
        app: init-app
    spec:
      initContainers:
        - name: db-migrator
          image: migrator:latest
          securityContext:
            privileged: true
      containers:
        - name: api
          image: api:1.0.0
          securityContext:
            privileged: false
`;

// Zero-container deployment
const ZERO_CONTAINER_MANIFEST = `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: empty-app
spec:
  replicas: 1
  template:
    spec:
      containers: []
`;

describe('generatePatch — round-trip', () => {
  it('corrected YAML re-parses cleanly (no ingestion errors)', () => {
    const ingested = ingestYaml(BAD_MANIFEST);
    const { findings } = runRules(ingested.resources, getAllRules());
    const { correctedYaml } = generatePatch(BAD_MANIFEST, ingested.resources, findings);

    // Must re-parse without errors
    const result = ingestYaml(correctedYaml);
    expect(result.errors).toHaveLength(0);
    expect(result.resources.length).toBeGreaterThan(0);
  });

  it('re-running engine on corrected YAML yields strictly fewer findings', () => {
    const ingested = ingestYaml(BAD_MANIFEST);
    const { findings: originalFindings } = runRules(ingested.resources, getAllRules());
    const { correctedYaml } = generatePatch(BAD_MANIFEST, ingested.resources, originalFindings);

    const correctedIngested = ingestYaml(correctedYaml);
    const { findings: correctedFindings } = runRules(correctedIngested.resources, getAllRules());

    expect(correctedFindings.length).toBeLessThan(originalFindings.length);
  });

  it('clean manifest produces no fixes and no non-auto-fixable notes', () => {
    const ingested = ingestYaml(CLEAN_MANIFEST);
    const { findings } = runRules(ingested.resources, getAllRules());
    const { correctedYaml, fixDescriptions } = generatePatch(CLEAN_MANIFEST, ingested.resources, findings);

    // Clean manifest → no auto-fixes needed
    expect(fixDescriptions).toHaveLength(0);
    // Still produces valid YAML
    const result = ingestYaml(correctedYaml);
    expect(result.resources.length).toBeGreaterThan(0);
  });

  it('patch for bad manifest includes security context fix', () => {
    const ingested = ingestYaml(BAD_MANIFEST);
    const { findings } = runRules(ingested.resources, getAllRules());
    const { fixDescriptions } = generatePatch(BAD_MANIFEST, ingested.resources, findings);

    expect(fixDescriptions.some((d) => d.toLowerCase().includes('privileged'))).toBe(true);
  });

  it('patch sets hostNetwork to false', () => {
    const ingested = ingestYaml(BAD_MANIFEST);
    const { findings } = runRules(ingested.resources, getAllRules());
    const { correctedYaml } = generatePatch(BAD_MANIFEST, ingested.resources, findings);

    expect(correctedYaml).toContain('hostNetwork: false');
  });
});

// ── No-fabricate tests ────────────────────────────────────────────────────────

describe('generatePatch — no-fabricate: non-auto-fixable smells emit TODO comments', () => {
  it('missing-resource-requests appears in header as a TODO comment, not a fabricated value', () => {
    const yaml = `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: no-resources
spec:
  replicas: 1
  template:
    spec:
      containers:
        - name: app
          image: myapp:1.0.0
`;
    const ingested = ingestYaml(yaml);
    const { findings } = runRules(ingested.resources, getAllRules());
    const { correctedYaml, nonAutoFixableIds } = generatePatch(yaml, ingested.resources, findings);

    // Should be in non-auto-fixable list
    expect(nonAutoFixableIds).toContain('missing-resource-requests');

    // Header should contain a TODO comment (not a fabricated cpu/memory value)
    expect(correctedYaml).toMatch(/# TODO missing-resource-requests/i);

    // The corrected YAML body should NOT contain fabricated resource values like "100m" or "128Mi"
    // (since these were not in the original and autoFixable is false)
    // We check by verifying the body after the header marker doesn't have resources.requests
    const bodyStart = correctedYaml.indexOf('\n---\n', correctedYaml.indexOf('# ==='));
    const body = correctedYaml.slice(bodyStart);
    // No "requests:" key should appear in the patched body (it was missing and is not auto-added)
    expect(body).not.toMatch(/^\s+requests:/m);
  });

  it('missing-liveness-probe appears as TODO comment, no fabricated httpGet path', () => {
    const yaml = `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: no-probe
spec:
  replicas: 1
  template:
    spec:
      containers:
        - name: app
          image: myapp:1.0.0
`;
    const ingested = ingestYaml(yaml);
    const { findings } = runRules(ingested.resources, getAllRules());
    const { correctedYaml, nonAutoFixableIds } = generatePatch(yaml, ingested.resources, findings);

    expect(nonAutoFixableIds).toContain('missing-liveness-probe');
    expect(correctedYaml).toMatch(/# TODO missing-liveness-probe/i);

    // No fabricated livenessProbe should appear in the body
    const bodyStart = correctedYaml.indexOf('\n---\n', correctedYaml.indexOf('# ==='));
    const body = correctedYaml.slice(bodyStart);
    expect(body).not.toMatch(/livenessProbe:/);
  });

  it('run-as-root appears as TODO comment, no fabricated runAsUser: 1000', () => {
    const yaml = `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: root-app
spec:
  replicas: 1
  template:
    spec:
      containers:
        - name: app
          image: myapp:1.0.0
          securityContext:
            runAsUser: 0
`;
    const ingested = ingestYaml(yaml);
    const { findings } = runRules(ingested.resources, getAllRules());
    const { correctedYaml, nonAutoFixableIds } = generatePatch(yaml, ingested.resources, findings);

    expect(nonAutoFixableIds).toContain('run-as-root');
    expect(correctedYaml).toMatch(/# TODO run-as-root/i);

    // No fabricated runAsUser: 1000 should appear (the original 0 stays, user must fix)
    const bodyStart = correctedYaml.indexOf('\n---\n', correctedYaml.indexOf('# ==='));
    const body = correctedYaml.slice(bodyStart);
    // runAsUser should still be 0 (not changed to 1000)
    expect(body).toMatch(/runAsUser:\s*0/);
    expect(body).not.toMatch(/runAsUser:\s*1000/);
  });
});

// ── Init-container detection ──────────────────────────────────────────────────

describe('generatePatch — init-container handling', () => {
  it('detects privileged initContainer and fixes it', () => {
    const ingested = ingestYaml(INIT_CONTAINER_MANIFEST);
    const { findings } = runRules(ingested.resources, getAllRules());
    const { correctedYaml, fixDescriptions } = generatePatch(
      INIT_CONTAINER_MANIFEST,
      ingested.resources,
      findings
    );

    // Should have a fix for the init container's privileged flag
    expect(fixDescriptions.some((d) => d.toLowerCase().includes('init'))).toBe(true);

    // The corrected YAML should have privileged: false for the init container
    // and the main container's securityContext untouched
    const result = ingestYaml(correctedYaml);
    expect(result.errors).toHaveLength(0);
  });

  it('latest-image-tag fires for initContainer with :latest image', () => {
    const ingested = ingestYaml(INIT_CONTAINER_MANIFEST);
    const { findings } = runRules(ingested.resources, getAllRules());
    const initImageFindings = findings.filter(
      (f) => f.ruleId === 'latest-image-tag' && f.fieldPath.includes('initContainers')
    );
    expect(initImageFindings.length).toBeGreaterThan(0);
  });
});

// ── Multi-container per-container findings ────────────────────────────────────

describe('generatePatch — multi-container: per-container fix application', () => {
  it('only fixes the privileged container (index 0), not the clean sidecar (index 1)', () => {
    const ingested = ingestYaml(TWO_CONTAINER_MANIFEST);
    const { findings } = runRules(ingested.resources, getAllRules());
    const { correctedYaml, fixDescriptions } = generatePatch(
      TWO_CONTAINER_MANIFEST,
      ingested.resources,
      findings
    );

    // Fix should mention the "main" container, not "sidecar"
    const privilegedFix = fixDescriptions.find((d) => d.includes('privileged'));
    expect(privilegedFix).toBeDefined();
    expect(privilegedFix).toContain('main');

    // correctedYaml must be valid
    const result = ingestYaml(correctedYaml);
    expect(result.errors).toHaveLength(0);
  });

  it('privileged-container findings target individual containers via fieldPath', () => {
    const ingested = ingestYaml(TWO_CONTAINER_MANIFEST);
    const { findings } = runRules(ingested.resources, getAllRules());
    const privFindings = findings.filter((f) => f.ruleId === 'privileged-container');

    // Only 1 privileged container (index 0, main)
    expect(privFindings).toHaveLength(1);
    expect(privFindings[0].fieldPath).toContain('containers[0]');
  });
});

// ── Zero-container deployment ─────────────────────────────────────────────────

describe('generatePatch — zero-container deployment', () => {
  it('handles zero-container deployment without throwing', () => {
    const ingested = ingestYaml(ZERO_CONTAINER_MANIFEST);
    const { findings } = runRules(ingested.resources, getAllRules());
    expect(() =>
      generatePatch(ZERO_CONTAINER_MANIFEST, ingested.resources, findings)
    ).not.toThrow();
  });

  it('zero-container produces no container-level fix descriptions', () => {
    const ingested = ingestYaml(ZERO_CONTAINER_MANIFEST);
    const { findings } = runRules(ingested.resources, getAllRules());
    const { fixDescriptions } = generatePatch(
      ZERO_CONTAINER_MANIFEST,
      ingested.resources,
      findings
    );
    // No container-level fixes (there are no containers to fix)
    const containerFixes = fixDescriptions.filter((d) =>
      d.toLowerCase().includes('container')
    );
    expect(containerFixes).toHaveLength(0);
  });
});

// ── PDB formula ───────────────────────────────────────────────────────────────

describe('generatePatch — PDB minAvailable formula', () => {
  it('PDB minAvailable = max(1, replicas - 1) for 3 replicas → 2', () => {
    const yaml = `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: pdb-test
spec:
  replicas: 3
  template:
    spec:
      containers:
        - name: app
          image: myapp:1.0.0
`;
    const ingested = ingestYaml(yaml);
    const { findings } = runRules(ingested.resources, getAllRules());
    const { correctedYaml } = generatePatch(yaml, ingested.resources, findings);

    // PDB should be present with minAvailable: 2 (= 3 - 1)
    expect(correctedYaml).toContain('minAvailable: 2');
  });

  it('PDB minAvailable = max(1, replicas - 1) for 2 replicas → 1', () => {
    const yaml = `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: pdb-test
spec:
  replicas: 2
  template:
    spec:
      containers:
        - name: app
          image: myapp:1.0.0
`;
    const ingested = ingestYaml(yaml);
    const { findings } = runRules(ingested.resources, getAllRules());
    const { correctedYaml } = generatePatch(yaml, ingested.resources, findings);

    // PDB should be present with minAvailable: 1 (= max(1, 2-1) = 1)
    expect(correctedYaml).toContain('minAvailable: 1');
  });
});
