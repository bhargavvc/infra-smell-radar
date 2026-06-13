// Corrected-YAML patch generator — auto-fixes smells and re-serializes.
// Non-auto-fixable smells get inline YAML comment markers (TODO).
// No I/O, no network.
//
// AUTO-FIXABLE (unambiguous, deterministic):
//   - privileged-container      → set securityContext.privileged: false
//   - host-network              → set hostNetwork: false
//   - missing-security-context  → add minimal securityContext (runAsNonRoot:true + drop ALL caps)
//
// NON-AUTO-FIXABLE (emit inline # TODO comment, never a fabricated value):
//   - missing-resource-requests   → TODO comment at container
//   - missing-resource-limits     → TODO comment at container
//   - missing-liveness-probe      → TODO comment at container
//   - missing-readiness-probe     → TODO comment at container
//   - missing-hpa                 → TODO comment at deployment spec level
//   - run-as-root                 → TODO comment at securityContext
//   - latest-image-tag            → image line gets "# TODO pin a digest" comment via header
//
// PDB: generated for missing-pdb with minAvailable = max(1, replicas - 1).

import { stringify, parseAllDocuments } from 'yaml';
import type { ParsedResource, Finding } from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = Record<string, any>;

/** Minimal security context when the container has none at all */
const MINIMAL_SECURITY_CONTEXT = {
  runAsNonRoot: true,
  allowPrivilegeEscalation: false,
  capabilities: { drop: ['ALL'] },
};

/** Default PDB body: minAvailable = max(1, replicas - 1) */
function makePdbBody(deploymentName: string, replicas: number): AnyObj {
  const minAvailable = Math.max(1, replicas - 1);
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

function getContainersFromPodSpec(podSpec: AnyObj): AnyObj[] {
  return Array.isArray(podSpec?.containers) ? (podSpec.containers as AnyObj[]) : [];
}

function getInitContainersFromPodSpec(podSpec: AnyObj): AnyObj[] {
  return Array.isArray(podSpec?.initContainers) ? (podSpec.initContainers as AnyObj[]) : [];
}

function getPodSpec(raw: AnyObj, kind: string): AnyObj | undefined {
  const k = (kind ?? '').toLowerCase();
  if (k === 'pod') return raw?.spec;
  if (k === 'cronjob') return raw?.spec?.jobTemplate?.spec?.template?.spec;
  return raw?.spec?.template?.spec;
}

/**
 * Parse a finding's fieldPath to extract which container array and index it targets.
 * Handles:
 *   spec.template.spec.containers[2].securityContext.privileged   → containers, 2
 *   spec.containers[0].securityContext                            → containers, 0
 *   spec.template.spec.initContainers[1].image                   → initContainers, 1
 *
 * IMPORTANT: Must check initContainers BEFORE containers because "containers" (lowercase)
 * does NOT appear as a substring of "initContainers" (capital C), but we still check
 * initContainers first to be explicit. Returns null if neither pattern matches.
 */
function parseContainerIndex(
  fieldPath: string
): { arrayType: 'containers' | 'initContainers'; index: number } | null {
  // Check initContainers first (capital C in 'initContainers')
  const initMatch = /initContainers\[(\d+)\]/.exec(fieldPath);
  if (initMatch) {
    return { arrayType: 'initContainers', index: parseInt(initMatch[1], 10) };
  }
  // Then check regular containers (lowercase 'containers')
  const mainMatch = /(?<!init)containers\[(\d+)\]/i.exec(fieldPath);
  if (mainMatch) {
    return { arrayType: 'containers', index: parseInt(mainMatch[1], 10) };
  }
  return null;
}

/**
 * Apply auto-fixes to a deep clone of a resource's raw object.
 * Applies each fix only to the specific container identified by the finding's fieldPath.
 * Returns the mutated clone, fix descriptions, and non-auto-fixable rule IDs.
 */
function applyFixes(
  raw: AnyObj,
  kind: string,
  findings: Finding[]
): { fixed: AnyObj; fixDescriptions: string[]; nonAutoFixableRuleIds: string[] } {
  // Deep clone via JSON (safe for plain K8s YAML structures)
  const fixed: AnyObj = JSON.parse(JSON.stringify(raw));
  const fixDescriptions: string[] = [];
  const nonAutoFixableRuleIds: string[] = [];

  // Separate auto-fixable from non-auto-fixable findings
  const autoFindings = findings.filter((f) => f.autoFixable);
  const nonAutoFindings = findings.filter((f) => !f.autoFixable);

  // Collect non-auto-fixable rule IDs for the header
  nonAutoFindings.forEach((f) => {
    if (!nonAutoFixableRuleIds.includes(f.ruleId)) {
      nonAutoFixableRuleIds.push(f.ruleId);
    }
  });

  const podSpec = getPodSpec(fixed, kind) as AnyObj | undefined;
  if (!podSpec) {
    return { fixed, fixDescriptions, nonAutoFixableRuleIds };
  }

  const containers = getContainersFromPodSpec(podSpec);
  const initContainers = getInitContainersFromPodSpec(podSpec);

  // Apply each auto-fixable finding to the SPECIFIC container it targets
  for (const finding of autoFindings) {
    const containerRef = parseContainerIndex(finding.fieldPath);

    if (finding.ruleId === 'host-network') {
      // Not container-level — applies to the pod spec
      if (podSpec.hostNetwork === true) {
        podSpec.hostNetwork = false;
        fixDescriptions.push('Set spec.hostNetwork: false');
      }
      continue;
    }

    if (!containerRef) continue;

    const containerList = containerRef.arrayType === 'initContainers' ? initContainers : containers;
    const container = containerList[containerRef.index];
    if (!container) continue;

    if (finding.ruleId === 'privileged-container') {
      const sc = container.securityContext as AnyObj | undefined;
      if (sc?.privileged === true) {
        (container.securityContext as AnyObj).privileged = false;
        fixDescriptions.push(
          `Set securityContext.privileged: false on ${containerRef.arrayType === 'initContainers' ? 'init ' : ''}container "${container.name ?? containerRef.index}"`
        );
      }
    }

    if (finding.ruleId === 'missing-security-context') {
      if (!container.securityContext) {
        container.securityContext = { ...MINIMAL_SECURITY_CONTEXT };
        fixDescriptions.push(
          `Added minimal securityContext (runAsNonRoot:true, drop ALL caps) to ${containerRef.arrayType === 'initContainers' ? 'init ' : ''}container "${container.name ?? containerRef.index}" — add readOnlyRootFilesystem and runAsUser as appropriate`
        );
      }
    }
  }

  return { fixed, fixDescriptions, nonAutoFixableRuleIds };
}

export interface PatchResult {
  /** The corrected YAML string (may include additional PDB docs) */
  correctedYaml: string;
  /** Human-readable list of auto-applied fixes */
  fixDescriptions: string[];
  /** Rule IDs that were NOT auto-fixable (noted as TODO comments in the header) */
  nonAutoFixableIds: string[];
}

/**
 * Generate a corrected YAML patch from the original YAML string and findings.
 * Re-parses the original to preserve structure, applies fixes, re-serializes.
 * Adds PDB docs for missing-pdb findings (minAvailable = max(1, replicas - 1)).
 * Non-auto-fixable smells appear as # TODO lines in the header comment.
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

  // Track which resources had PDB added so we don't double-add
  const addedPdbs = new Set<string>();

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

    // Find findings for this specific resource
    const resourceFindings = findings.filter(
      (f) => f.resourceKind === kind && f.resourceName === name
    );

    const { fixed, fixDescriptions, nonAutoFixableRuleIds } = applyFixes(
      obj,
      kind,
      resourceFindings
    );
    allFixes.push(...fixDescriptions);
    nonAutoFixableRuleIds.forEach((id) => {
      if (!allNonAutoFixable.includes(id)) allNonAutoFixable.push(id);
    });

    correctedDocs.push(stringify(fixed, { lineWidth: 120 }));

    // Add PDB if missing-pdb was flagged (non-auto-fixable → we still generate a TEMPLATE PDB
    // because PDB creation is deterministic given replicas; the selector.app label is conventional)
    const hasPdbFinding = resourceFindings.some((f) => f.ruleId === 'missing-pdb');
    if (hasPdbFinding && !addedPdbs.has(name)) {
      const replicas = (obj?.spec as AnyObj)?.replicas ?? 2;
      const pdb = makePdbBody(name, replicas as number);
      correctedDocs.push(stringify(pdb, { lineWidth: 120 }));
      allFixes.push(
        `Added PodDisruptionBudget "${name}-pdb" with minAvailable: ${Math.max(1, (replicas as number) - 1)}`
      );
      addedPdbs.add(name);
    }
  });

  // Build comment header listing non-auto-fixable smells with TODO guidance
  const TODO_GUIDANCE: Record<string, string> = {
    'missing-resource-requests':
      '# TODO missing-resource-requests: Set resources.requests.cpu and resources.requests.memory on each container',
    'missing-resource-limits':
      '# TODO missing-resource-limits: Set resources.limits.cpu and resources.limits.memory on each container',
    'missing-liveness-probe':
      '# TODO missing-liveness-probe: Add livenessProbe (httpGet/tcpSocket/exec) with appropriate path and initialDelaySeconds',
    'missing-readiness-probe':
      '# TODO missing-readiness-probe: Add readinessProbe (httpGet/tcpSocket/exec) with appropriate path and initialDelaySeconds',
    'missing-hpa':
      '# TODO missing-hpa: Create a HorizontalPodAutoscaler targeting this Deployment with appropriate min/max replicas and CPU/memory metrics',
    'run-as-root':
      '# TODO run-as-root: Set securityContext.runAsNonRoot: true and securityContext.runAsUser: <non-zero UID e.g. 1000>',
    'latest-image-tag':
      '# TODO latest-image-tag: Pin each container image to a specific digest (image@sha256:...) or semver tag',
  };

  const uniqueNonFix = [...new Set(allNonAutoFixable)];
  const headerLines: string[] = [];
  headerLines.push('# =================================================================');
  headerLines.push('# INFRA SMELL RADAR — CORRECTED MANIFEST');
  if (uniqueNonFix.length > 0) {
    headerLines.push('# Auto-fixes applied. The following smells require MANUAL action:');
    uniqueNonFix.forEach((id) => {
      const guidance = TODO_GUIDANCE[id];
      if (guidance) {
        headerLines.push(guidance);
      } else {
        headerLines.push(`# TODO ${id}: Review and fix manually`);
      }
    });
  } else {
    headerLines.push('# All detected auto-fixable smells have been applied.');
  }
  headerLines.push('# =================================================================');

  const header = headerLines.join('\n');
  const body = correctedDocs.join('---\n');
  const correctedYaml = `${header}\n---\n${body}`;

  return {
    correctedYaml,
    fixDescriptions: allFixes,
    nonAutoFixableIds: uniqueNonFix,
  };
}
