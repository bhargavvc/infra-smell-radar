// Unit tests for all rules — positive (fires) + negative (clean) fixture for each.
// No network, no I/O. Pure deterministic rules engine.

import { describe, it, expect } from 'vitest';
import type { ParsedResource } from '../types';

// Batch A
import { privilegedContainerRule } from './privileged-container';
import { runAsRootRule } from './run-as-root';
import { hostNetworkRule } from './host-network';
import { latestImageTagRule } from './latest-image-tag';
import { missingSecurityContextRule } from './missing-security-context';
import { missingLivenessProbeRule } from './missing-liveness-probe';
import { missingReadinessProbeRule } from './missing-readiness-probe';

// Batch B
import { missingResourceRequestsRule } from './missing-resource-requests';
import { missingResourceLimitsRule } from './missing-resource-limits';
import { overProvisionedRequestsRule } from './over-provisioned-requests';
import { hostPathVolumeRule } from './host-path-volume';
import { publicLoadBalancerRule } from './public-load-balancer';
import { missingPdbRule } from './missing-pdb';
import { missingHpaRule } from './missing-hpa';

// Helpers
function makeDeployment(name: string, containers: unknown[], extras: Record<string, unknown> = {}): ParsedResource {
  return {
    kind: 'Deployment',
    name,
    raw: {
      apiVersion: 'apps/v1',
      kind: 'Deployment',
      metadata: { name },
      spec: {
        replicas: 2,
        template: {
          spec: {
            containers,
            ...extras,
          },
        },
      },
    },
  };
}

function makeService(name: string, type: string, annotations: Record<string, string> = {}): ParsedResource {
  return {
    kind: 'Service',
    name,
    raw: {
      apiVersion: 'v1',
      kind: 'Service',
      metadata: { name, annotations },
      spec: { type },
    },
  };
}

// ─── Batch A: Workload Safety ────────────────────────────────────────────────

describe('privileged-container', () => {
  it('fires when container is privileged', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0', securityContext: { privileged: true } }]);
    const findings = privilegedContainerRule.evaluate(r);
    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('privileged-container');
    expect(findings[0].severity).toBe('critical');
  });

  it('clean — no finding when privileged is false', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0', securityContext: { privileged: false } }]);
    expect(privilegedContainerRule.evaluate(r)).toHaveLength(0);
  });

  it('clean — no finding when securityContext is absent', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0' }]);
    expect(privilegedContainerRule.evaluate(r)).toHaveLength(0);
  });
});

describe('run-as-root', () => {
  it('fires when runAsUser is 0', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0', securityContext: { runAsUser: 0 } }]);
    const findings = runAsRootRule.evaluate(r);
    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('run-as-root');
  });

  it('fires when runAsNonRoot is false', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0', securityContext: { runAsNonRoot: false } }]);
    expect(runAsRootRule.evaluate(r)).toHaveLength(1);
  });

  it('clean — runAsNonRoot: true + non-zero UID', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0', securityContext: { runAsNonRoot: true, runAsUser: 1000 } }]);
    expect(runAsRootRule.evaluate(r)).toHaveLength(0);
  });
});

describe('host-network', () => {
  it('fires when hostNetwork is true', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0' }], { hostNetwork: true });
    const findings = hostNetworkRule.evaluate(r);
    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('host-network');
    expect(findings[0].severity).toBe('critical');
  });

  it('clean — hostNetwork absent', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0' }]);
    expect(hostNetworkRule.evaluate(r)).toHaveLength(0);
  });

  it('clean — hostNetwork false', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0' }], { hostNetwork: false });
    expect(hostNetworkRule.evaluate(r)).toHaveLength(0);
  });
});

describe('latest-image-tag', () => {
  it('fires for :latest tag', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:latest' }]);
    const findings = latestImageTagRule.evaluate(r);
    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('latest-image-tag');
  });

  it('fires for no tag at all', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx' }]);
    expect(latestImageTagRule.evaluate(r)).toHaveLength(1);
  });

  it('clean — pinned semver tag', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.25.3' }]);
    expect(latestImageTagRule.evaluate(r)).toHaveLength(0);
  });

  it('clean — pinned digest', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx@sha256:abc123' }]);
    expect(latestImageTagRule.evaluate(r)).toHaveLength(0);
  });
});

describe('missing-security-context', () => {
  it('fires when securityContext is absent', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0' }]);
    const findings = missingSecurityContextRule.evaluate(r);
    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('missing-security-context');
  });

  it('clean — securityContext present (even if minimal)', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0', securityContext: { runAsNonRoot: true } }]);
    expect(missingSecurityContextRule.evaluate(r)).toHaveLength(0);
  });
});

describe('missing-liveness-probe', () => {
  it('fires when livenessProbe is absent', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0' }]);
    const findings = missingLivenessProbeRule.evaluate(r);
    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('missing-liveness-probe');
  });

  it('clean — livenessProbe present', () => {
    const r = makeDeployment('app', [{
      name: 'c1',
      image: 'nginx:1.0',
      livenessProbe: { httpGet: { path: '/healthz', port: 8080 } },
    }]);
    expect(missingLivenessProbeRule.evaluate(r)).toHaveLength(0);
  });
});

describe('missing-readiness-probe', () => {
  it('fires when readinessProbe is absent', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0' }]);
    const findings = missingReadinessProbeRule.evaluate(r);
    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('missing-readiness-probe');
  });

  it('clean — readinessProbe present', () => {
    const r = makeDeployment('app', [{
      name: 'c1',
      image: 'nginx:1.0',
      readinessProbe: { httpGet: { path: '/ready', port: 8080 } },
    }]);
    expect(missingReadinessProbeRule.evaluate(r)).toHaveLength(0);
  });
});

// ─── Batch B: Resources + Topology ──────────────────────────────────────────

describe('missing-resource-requests', () => {
  it('fires when requests are absent', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0', resources: {} }]);
    const findings = missingResourceRequestsRule.evaluate(r);
    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('missing-resource-requests');
  });

  it('fires when only cpu request is missing', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0', resources: { requests: { memory: '128Mi' } } }]);
    const findings = missingResourceRequestsRule.evaluate(r);
    expect(findings).toHaveLength(1);
    expect(findings[0].reason).toContain('cpu');
  });

  it('clean — both cpu and memory requests present', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0', resources: { requests: { cpu: '100m', memory: '128Mi' } } }]);
    expect(missingResourceRequestsRule.evaluate(r)).toHaveLength(0);
  });
});

describe('missing-resource-limits', () => {
  it('fires when limits are absent', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0', resources: {} }]);
    const findings = missingResourceLimitsRule.evaluate(r);
    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('missing-resource-limits');
  });

  it('clean — both limits present', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0', resources: { limits: { cpu: '200m', memory: '256Mi' } } }]);
    expect(missingResourceLimitsRule.evaluate(r)).toHaveLength(0);
  });
});

describe('over-provisioned-requests', () => {
  it('fires when cpu request exceeds 4 vCPU', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0', resources: { requests: { cpu: '5', memory: '1Gi' } } }]);
    const findings = overProvisionedRequestsRule.evaluate(r);
    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('over-provisioned-requests');
  });

  it('fires when memory request exceeds 8 GiB', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0', resources: { requests: { cpu: '1', memory: '10Gi' } } }]);
    expect(overProvisionedRequestsRule.evaluate(r)).toHaveLength(1);
  });

  it('clean — within ceiling', () => {
    const r = makeDeployment('app', [{ name: 'c1', image: 'nginx:1.0', resources: { requests: { cpu: '500m', memory: '512Mi' } } }]);
    expect(overProvisionedRequestsRule.evaluate(r)).toHaveLength(0);
  });
});

describe('host-path-volume', () => {
  it('fires when a hostPath volume exists', () => {
    const r: ParsedResource = {
      kind: 'Deployment',
      name: 'app',
      raw: {
        apiVersion: 'apps/v1',
        kind: 'Deployment',
        metadata: { name: 'app' },
        spec: {
          template: {
            spec: {
              containers: [{ name: 'c1', image: 'nginx:1.0' }],
              volumes: [{ name: 'data', hostPath: { path: '/var/data' } }],
            },
          },
        },
      },
    };
    const findings = hostPathVolumeRule.evaluate(r);
    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('host-path-volume');
  });

  it('clean — emptyDir volume (no hostPath)', () => {
    const r: ParsedResource = {
      kind: 'Deployment',
      name: 'app',
      raw: {
        apiVersion: 'apps/v1',
        kind: 'Deployment',
        metadata: { name: 'app' },
        spec: {
          template: {
            spec: {
              containers: [{ name: 'c1', image: 'nginx:1.0' }],
              volumes: [{ name: 'tmp', emptyDir: {} }],
            },
          },
        },
      },
    };
    expect(hostPathVolumeRule.evaluate(r)).toHaveLength(0);
  });
});

describe('public-load-balancer', () => {
  it('fires for public LoadBalancer service', () => {
    const r = makeService('my-svc', 'LoadBalancer');
    const findings = publicLoadBalancerRule.evaluate(r);
    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('public-load-balancer');
  });

  it('clean — internal AKS annotation', () => {
    const r = makeService('my-svc', 'LoadBalancer', {
      'service.beta.kubernetes.io/azure-load-balancer-internal': 'true',
    });
    expect(publicLoadBalancerRule.evaluate(r)).toHaveLength(0);
  });

  it('clean — ClusterIP service', () => {
    const r = makeService('my-svc', 'ClusterIP');
    expect(publicLoadBalancerRule.evaluate(r)).toHaveLength(0);
  });
});

describe('missing-pdb', () => {
  it('fires for Deployment with replicas > 1', () => {
    const r: ParsedResource = {
      kind: 'Deployment',
      name: 'app',
      raw: {
        apiVersion: 'apps/v1',
        kind: 'Deployment',
        metadata: { name: 'app' },
        spec: { replicas: 3 },
      },
    };
    const findings = missingPdbRule.evaluate(r);
    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('missing-pdb');
  });

  it('clean — single replica (no PDB needed)', () => {
    const r: ParsedResource = {
      kind: 'Deployment',
      name: 'app',
      raw: {
        apiVersion: 'apps/v1',
        kind: 'Deployment',
        metadata: { name: 'app' },
        spec: { replicas: 1 },
      },
    };
    expect(missingPdbRule.evaluate(r)).toHaveLength(0);
  });
});

describe('missing-hpa', () => {
  it('fires for Deployment with static replicas >= 2', () => {
    const r: ParsedResource = {
      kind: 'Deployment',
      name: 'app',
      raw: {
        apiVersion: 'apps/v1',
        kind: 'Deployment',
        metadata: { name: 'app' },
        spec: { replicas: 3 },
      },
    };
    const findings = missingHpaRule.evaluate(r);
    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe('missing-hpa');
    expect(findings[0].severity).toBe('low');
  });

  it('clean — single replica deployment', () => {
    const r: ParsedResource = {
      kind: 'Deployment',
      name: 'app',
      raw: {
        apiVersion: 'apps/v1',
        kind: 'Deployment',
        metadata: { name: 'app' },
        spec: { replicas: 1 },
      },
    };
    expect(missingHpaRule.evaluate(r)).toHaveLength(0);
  });
});
