// Corrected-YAML patch generator — auto-fixes smells and re-serializes.
// Non-auto-fixable smells get YAML comment markers.
// No I/O, no network.

import { stringify, parseAllDocuments } from 'yaml';
import type { ParsedResource, Finding } from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

/** Default security context added when missing */
const DEFAULT_SECURITY_CONTEXT = {
  runAsNonRoot: true,
  runAsUser: 1000,
  readOnlyRootFilesystem: true,
  allowPrivilegeEscalation: false,
  capabilities: { drop: ['ALL'] },
};

/** Default liveness probe skeleton */
const DEFAULT_LIVENESS_PROBE = {
  httpGet: { path: '/healthz', port: 8080 },
  initialDelaySeconds: 15,
  periodSeconds: 20,
};

/** Default readiness probe skeleton */
const DEFAULT_READINESS_PROBE = {
  httpGet: { path: '/ready', port: 8080 },
  initialDelaySeconds: 5,
  periodSeconds: 10,
};

/** Default resource requests+limits */
const DEFAULT_RESOURCES = {
  requests: { cpu: '100m', memory: '128Mi' },
  limits: { cpu: '500m', memory: '512Mi' },
};

/** Default PDB body */
function makePdbBody(deploymentName: string, minAvailable: number): AnyObj {
  return {
    apiVersion: 'policy/v1',
    kind: 'PodDisruptionBudget',
    metadata: { name: `${deploymentName}-pdb` },
    spec: {
      minAvailable,
      selector: { matchLabels: { app: deploymentName } },
    },
  };
}

/** Default HPA body */
function makeHpaBody(deploymentName: string, currentReplicas: number): AnyObj {
  return {
    apiVersion: 'autoscaling/v2',
    kind: 'HorizontalPodAutoscaler',
    metadata: { name: `${deploymentName}-hpa` },
    spec: {
      scaleTargetRef: { apiVersion: 'apps/v1', kind: 'Deployment', name: deploymentName },
      minReplicas: currentReplicas,
      maxReplicas: currentReplicas * 2,
      metrics: [
        { type: 'Resource', resource: { name: 'cpu', target: { type: 'Utilization', averageUtilization: 70 } } },
      ],
    },
  };
}

function getContainersFromPodSpec(podSpec: AnyObj): AnyObj[] {
  return Array.isArray(podSpec?.containers) ? (podSpec.containers as AnyObj[]) : [];
}

function getPodSpec(raw: AnyObj, kind: string): AnyObj | undefined {
  const k = (kind ?? '').toLowerCase();
  if (k === 'pod') return raw?.spec;
  if (k === 'cronjob') return raw?.spec?.jobTemplate?.spec?.template?.spec;
  return raw?.spec?.template?.spec;
}

/**
 * Apply auto-fixes to a deep clone of a resource's raw object.
 * Returns the mutated clone and a list of fix descriptions.
 */
function applyFixes(
  raw: AnyObj,
  kind: string,
  findings: Finding[]
): { fixed: AnyObj; fixDescriptions: string[]; nonAutoFixable: string[] } {
  // Deep clone via JSON (safe for plain K8s YAML structures)
  const fixed: AnyObj = JSON.parse(JSON.stringify(raw));
  const fixDescriptions: string[] = [];
  const nonAutoFixable: string[] = [];

  const autoFixableIds = new Set(
    findings.filter((f) => f.autoFixable).map((f) => f.ruleId)
  );
  const nonAutoFixableIds = new Set(
    findings.filter((f) => !f.autoFixable).map((f) => f.ruleId)
  );

  nonAutoFixableIds.forEach((id) => nonAutoFixable.push(id));

  const podSpec = getPodSpec(fixed, kind) as AnyObj | undefined;

  if (podSpec) {
    const containers = getContainersFromPodSpec(podSpec);

    containers.forEach((container: AnyObj) => {
      // Fix: privileged-container
      if (autoFixableIds.has('privileged-container')) {
        if ((container?.securityContext as AnyObj)?.privileged === true) {
          (container.securityContext as AnyObj).privileged = false;
          fixDescriptions.push(`Set securityContext.privileged: false on container "${container.name}"`);
        }
      }

      // Fix: run-as-root
      if (autoFixableIds.has('run-as-root')) {
        if (!container.securityContext) container.securityContext = {};
        const sc = container.securityContext as AnyObj;
        if (sc.runAsUser === 0 || sc.runAsNonRoot === false) {
          sc.runAsNonRoot = true;
          sc.runAsUser = 1000;
          fixDescriptions.push(`Set runAsNonRoot: true, runAsUser: 1000 on container "${container.name}"`);
        }
      }

      // Fix: missing-security-context
      if (autoFixableIds.has('missing-security-context') && !container.securityContext) {
        container.securityContext = { ...DEFAULT_SECURITY_CONTEXT };
        fixDescriptions.push(`Added default securityContext to container "${container.name}"`);
      }

      // Fix: missing-liveness-probe
      if (autoFixableIds.has('missing-liveness-probe') && !container.livenessProbe) {
        container.livenessProbe = { ...DEFAULT_LIVENESS_PROBE };
        fixDescriptions.push(`Added placeholder livenessProbe to container "${container.name}" — customize path/port`);
      }

      // Fix: missing-readiness-probe
      if (autoFixableIds.has('missing-readiness-probe') && !container.readinessProbe) {
        container.readinessProbe = { ...DEFAULT_READINESS_PROBE };
        fixDescriptions.push(`Added placeholder readinessProbe to container "${container.name}" — customize path/port`);
      }

      // Fix: missing-resource-requests / missing-resource-limits
      if (
        autoFixableIds.has('missing-resource-requests') ||
        autoFixableIds.has('missing-resource-limits')
      ) {
        if (!container.resources) container.resources = {};
        const res = container.resources as AnyObj;
        if (!res.requests) {
          res.requests = { ...DEFAULT_RESOURCES.requests };
          fixDescriptions.push(`Added default resource.requests to container "${container.name}" — tune for workload`);
        } else {
          if (!res.requests.cpu) res.requests.cpu = DEFAULT_RESOURCES.requests.cpu;
          if (!res.requests.memory) res.requests.memory = DEFAULT_RESOURCES.requests.memory;
        }
        if (!res.limits) {
          res.limits = { ...DEFAULT_RESOURCES.limits };
          fixDescriptions.push(`Added default resource.limits to container "${container.name}" — tune for workload`);
        } else {
          if (!res.limits.cpu) res.limits.cpu = DEFAULT_RESOURCES.limits.cpu;
          if (!res.limits.memory) res.limits.memory = DEFAULT_RESOURCES.limits.memory;
        }
      }
    });

    // Fix: host-network
    if (autoFixableIds.has('host-network') && podSpec.hostNetwork === true) {
      podSpec.hostNetwork = false;
      fixDescriptions.push('Set spec.hostNetwork: false');
    }
  }

  return { fixed, fixDescriptions, nonAutoFixable };
}

export interface PatchResult {
  /** The corrected YAML string (may include additional PDB/HPA docs) */
  correctedYaml: string;
  /** Human-readable list of auto-applied fixes */
  fixDescriptions: string[];
  /** Rule IDs that were NOT auto-fixable (noted as comments) */
  nonAutoFixableIds: string[];
}

/**
 * Generate a corrected YAML patch from the original YAML string and findings.
 * Re-parses the original to preserve structure, applies fixes, re-serializes.
 * Adds PDB/HPA docs for missing-pdb / missing-hpa findings.
 */
export function generatePatch(
  originalYaml: string,
  resources: ParsedResource[],
  findings: Finding[]
): PatchResult {
  const docs = parseAllDocuments(originalYaml);
  const correctedDocs: string[] = [];
  const allFixes: string[] = [];
  const allNonAutoFixable: string[] = [];

  // Track which resources had PDB/HPA added so we don't double-add
  const addedPdbs = new Set<string>();
  const addedHpas = new Set<string>();

  docs.forEach((doc) => {
    let obj: AnyObj;
    try {
      obj = doc.toJS() as AnyObj;
    } catch {
      correctedDocs.push(doc.toString());
      return;
    }

    if (!obj || typeof obj !== 'object') {
      correctedDocs.push(stringify(obj));
      return;
    }

    const kind = obj?.kind as string | undefined;
    const name = (obj?.metadata as AnyObj)?.name as string | undefined;

    if (!kind || !name) {
      correctedDocs.push(stringify(obj));
      return;
    }

    // Find findings for this resource
    const resourceFindings = findings.filter(
      (f) => f.resourceKind === kind && f.resourceName === name
    );

    const { fixed, fixDescriptions, nonAutoFixable } = applyFixes(obj, kind, resourceFindings);
    allFixes.push(...fixDescriptions);
    allNonAutoFixable.push(...nonAutoFixable);

    correctedDocs.push(stringify(fixed, { lineWidth: 120 }));

    // Add PDB if missing-pdb was flagged
    const hasPdb = resourceFindings.some((f) => f.ruleId === 'missing-pdb' && f.autoFixable);
    if (hasPdb && !addedPdbs.has(name)) {
      const replicas = (obj?.spec as AnyObj)?.replicas ?? 2;
      const minAvailable = Math.max(1, Math.floor((replicas as number) / 2));
      const pdb = makePdbBody(name, minAvailable);
      correctedDocs.push(stringify(pdb, { lineWidth: 120 }));
      allFixes.push(`Added PodDisruptionBudget "${name}-pdb" with minAvailable: ${minAvailable}`);
      addedPdbs.add(name);
    }

    // Add HPA if missing-hpa was flagged
    const hasHpa = resourceFindings.some((f) => f.ruleId === 'missing-hpa' && f.autoFixable);
    if (hasHpa && !addedHpas.has(name)) {
      const replicas = (obj?.spec as AnyObj)?.replicas ?? 2;
      const hpa = makeHpaBody(name, replicas as number);
      correctedDocs.push(stringify(hpa, { lineWidth: 120 }));
      allFixes.push(`Added HorizontalPodAutoscaler "${name}-hpa" targeting ${replicas}–${(replicas as number) * 2} replicas`);
      addedHpas.add(name);
    }
  });

  // Build comment header for non-auto-fixable smells
  const uniqueNonFix = [...new Set(allNonAutoFixable)];
  const headerLines: string[] = [];
  if (uniqueNonFix.length > 0) {
    headerLines.push('# =================================================================');
    headerLines.push('# INFRA SMELL RADAR — CORRECTED MANIFEST');
    headerLines.push('# Auto-fixes applied. The following smells require MANUAL review:');
    uniqueNonFix.forEach((id) => {
      headerLines.push(`#   - ${id}`);
    });
    headerLines.push('# =================================================================');
  } else {
    headerLines.push('# INFRA SMELL RADAR — CORRECTED MANIFEST (all auto-fixable smells applied)');
  }

  const header = headerLines.join('\n');
  const body = correctedDocs.join('---\n');
  const correctedYaml = `${header}\n---\n${body}`;

  return {
    correctedYaml,
    fixDescriptions: allFixes,
    nonAutoFixableIds: uniqueNonFix,
  };
}
