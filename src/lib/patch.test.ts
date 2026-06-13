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
