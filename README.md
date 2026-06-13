# Infra Smell Radar

A fully-local Next.js web app that statically analyzes pasted or uploaded Kubernetes YAML manifests for infrastructure "smells" and returns:

1. Severity-ranked findings report
2. A-F overall grade
3. Git-ready corrected YAML patch
4. Estimated monthly cost delta (bundled pricing snapshot, no live API)

**Portfolio piece** — demonstrates senior K8s/DevOps depth. Detection is real static analysis in TypeScript, not an LLM call.

## Run locally

```
pnpm install
pnpm dev
```

Open `http://localhost:3000`. Paste or upload a manifest. That is all.

**Zero outbound calls at runtime.** The only network use is `pnpm install` at build time.

## Rules (14 total)

| ID | Severity | Weight | What it detects |
|----|----------|--------|-----------------|
| `privileged-container` | critical | x25 | `securityContext.privileged: true` |
| `run-as-root` | critical | x25 | `runAsUser: 0` or `runAsNonRoot: false` |
| `host-network` | critical | x25 | `spec.hostNetwork: true` |
| `latest-image-tag` | high | x10 | `:latest` tag or no tag |
| `missing-security-context` | high | x10 | No `securityContext` on container |
| `missing-liveness-probe` | high | x10 | No `livenessProbe` |
| `missing-readiness-probe` | high | x10 | No `readinessProbe` |
| `missing-resource-requests` | high | x10 | No `resources.requests.cpu` or `.memory` |
| `missing-resource-limits` | high | x10 | No `resources.limits.cpu` or `.memory` |
| `host-path-volume` | medium | x4 | `volumes[*].hostPath` present |
| `public-load-balancer` | medium | x4 | `Service.spec.type: LoadBalancer` without internal annotation |
| `over-provisioned-requests` | medium | x4 | CPU > 4 vCPU or memory > 8 GiB in requests |
| `missing-pdb` | medium | x4 | No `PodDisruptionBudget` for replicas > 1 |
| `missing-hpa` | low | x1 | No `HorizontalPodAutoscaler` for Deployments with replicas >= 2 |

## Scoring

```
Score = max(0, 100 - sum(severity_weight x finding_count))
```

| Grade | Score |
|-------|-------|
| A | 90-100 |
| B | 75-89 |
| C | 55-74 |
| D | 35-54 |
| F | 0-34 |

## Pricing snapshot

Bundled at `src/data/pricing.snapshot.json`.

- **Date:** 2024-12-01
- **Source:** Azure Central India -- Standard_D2s_v3 baseline (Pay As You Go)
- **vCPU/hour:** $0.096 USD
- **Memory GiB/hour:** $0.012 USD
- **Hours/month:** 730

This is a static estimate, not a live quote. Recompute by updating the JSON file with current rates from the Azure Pricing Calculator.

## Local-only / no-network guarantee

- `pnpm dev` starts the app with zero outbound runtime calls
- Detection: pure TypeScript rules engine over the `yaml` package
- Explanations: local templates in `src/lib/templates.ts`
- Cost: bundled JSON snapshot, no HTTP client
- Git: local repo only -- `git remote` is empty

## Examples

| File | Description |
|------|-------------|
| `examples/bad-manifest.yaml` | Trips most rules -- expect grade F |
| `examples/good-manifest.yaml` | Passes all rules -- expect grade A |
| `examples/mixed-manifest.yaml` | Mid-range -- expect grade B or C |

## Stack

- Next.js 15 App Router + TypeScript + Tailwind v4
- `yaml` package for parsing (no network)
- `vitest` for unit tests
- 85 unit tests -- `pnpm test`
