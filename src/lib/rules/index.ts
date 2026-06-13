// Rule registry — import all rules and register them.
// Import this module once to populate the registry.

import { registerRule } from '../engine/rule';

// Batch A — workload safety
import { privilegedContainerRule } from './privileged-container';
import { runAsRootRule } from './run-as-root';
import { hostNetworkRule } from './host-network';
import { latestImageTagRule } from './latest-image-tag';
import { missingSecurityContextRule } from './missing-security-context';
import { missingLivenessProbeRule } from './missing-liveness-probe';
import { missingReadinessProbeRule } from './missing-readiness-probe';

// Batch B — resources + topology
import { missingResourceRequestsRule } from './missing-resource-requests';
import { missingResourceLimitsRule } from './missing-resource-limits';
import { overProvisionedRequestsRule } from './over-provisioned-requests';
import { hostPathVolumeRule } from './host-path-volume';
import { publicLoadBalancerRule } from './public-load-balancer';
import { missingPdbRule } from './missing-pdb';
import { missingHpaRule } from './missing-hpa';

const ALL_RULES = [
  // Critical (×25)
  privilegedContainerRule,
  runAsRootRule,
  hostNetworkRule,

  // High (×10)
  latestImageTagRule,
  missingSecurityContextRule,
  missingLivenessProbeRule,
  missingReadinessProbeRule,
  missingResourceRequestsRule,
  missingResourceLimitsRule,

  // Medium (×4)
  overProvisionedRequestsRule,
  hostPathVolumeRule,
  publicLoadBalancerRule,
  missingPdbRule,

  // Low (×1)
  missingHpaRule,
];

// Register on module import
ALL_RULES.forEach(registerRule);

export { ALL_RULES };
