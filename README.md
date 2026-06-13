# Infra Smell Radar

**Local, deterministic Kubernetes manifest static analysis — severity-ranked findings, an A–F grade, a git-ready patch, and a cost-delta estimate. No backend, no LLM, no network.**

---

## Screenshots

![Results view — findings, grade, and patch panel](./screenshots/results.png)

![Empty state — paste or drop a manifest to begin](./screenshots/empty.png)

---

## Features

- Paste or drop multi-document K8s YAML (supports `---` separators across any number of resources)
- 14 rules across security, supply-chain, reliability, and cost/exposure — grouped by severity
- Severity-ranked findings list with rule ID, container/resource name, and an actionable message
- A–F grade computed from a deterministic weighted score (100-point scale, floored at 0)
- Git-ready corrected-YAML patch: unambiguous smells are auto-fixed; the rest get inline `# TODO` comments and a "Manual actions" checklist
- Monthly cost-delta estimate from a pinned Azure Central India pricing snapshot — clearly labelled as an estimate, not an invoice
- "Silent Coder" aesthetic: deep charcoal + forest-green Bento-grid dashboard
- **Zero network calls at runtime** — manifests never leave the browser; a dedicated unit test enforces this invariant
- **106 unit tests** covering rules, scoring, ingestion, patch generation, cost model, and the no-network guard

---

## How It Works

```
YAML input
  │
  ▼
Ingestion — multi-doc parse via the `yaml` package; splits on `---` separators;
            normalises each document to a typed K8s resource object
  │
  ▼
Rules engine — 14 deterministic TypeScript rules run over every resource;
               each rule returns zero or more findings {ruleId, severity, message, path}
  │
  ▼
Scoring — start at 100; subtract per finding (critical −25, high −10, medium −4, low −1);
          floor at 0; map to A–F grade
  │
  ▼
Patch generator — auto-fixes unambiguous smells (privileged→false, hostNetwork→false,
                  minimal securityContext injection, PodDisruptionBudget stub);
                  injects # TODO comments for manual items (probes, resource sizing,
                  digest pinning); emits a single downloadable corrected manifest
  │
  ▼
Cost model — sums CPU and memory requests across all containers; multiplies by
             hourly rate × 730 h/month from a pinned pricing snapshot
             (Azure Central India, Standard_D2s_v3 baseline)
```

Every step is a pure function over the parsed document tree. The same input always produces the same output.

---

## The 14 Rules

| Rule ID | Group | Severity | What It Catches |
|---|---|---|---|
| `privileged-container` | Security | Critical | `securityContext.privileged: true` |
| `run-as-root` | Security | Critical | `runAsUser: 0` or `runAsNonRoot: false` |
| `host-network` | Security | Critical | `spec.hostNetwork: true` |
| `missing-security-context` | Security | High | No `securityContext` block on any container |
| `latest-image-tag` | Supply chain | High | Image tag is `:latest` or entirely absent |
| `missing-liveness-probe` | Reliability | High | No `livenessProbe` on any container |
| `missing-readiness-probe` | Reliability | High | No `readinessProbe` on any container |
| `missing-resource-requests` | Reliability | High | `resources.requests` absent for CPU or memory |
| `missing-resource-limits` | Reliability | High | `resources.limits` absent for CPU or memory |
| `missing-pdb` | Reliability | Medium | No `PodDisruptionBudget` when replica count > 1 |
| `missing-hpa` | Reliability | Low | No `HorizontalPodAutoscaler` for Deployments with replicas ≥ 2 |
| `over-provisioned-requests` | Cost / exposure | Medium | CPU request > 4 vCPU or memory request > 8 GiB |
| `public-load-balancer` | Cost / exposure | Medium | `Service.spec.type: LoadBalancer` with no internal annotation |
| `host-path-volume` | Cost / exposure | Medium | `volumes[*].hostPath` present |

**Scoring formula:** `score = max(0, 100 − Σ(weight × count))`
where critical = −25, high = −10, medium = −4, low = −1 per finding.

| Grade | Score range |
|---|---|
| A | ≥ 90 |
| B | ≥ 75 |
| C | ≥ 55 |
| D | ≥ 35 |
| F | < 35 |

---

## Quick Start

```bash
pnpm install
pnpm dev       # → http://localhost:3000
pnpm build
pnpm test      # 106 tests via Vitest
```

Paste or drop a manifest. No sign-up, no config, no API key.

---

## Design Rationale

**Why deterministic rules, not an LLM?**
Static analysis of infrastructure manifests is a closed, enumerable problem. Every finding maps to a concrete YAML path and a specific violation. A rules engine is auditable — you can read the source, trace any finding to the exact condition that fired, and trust the output in a CI gate. An LLM introduces non-determinism, hallucination risk, and prompt-sensitivity; none of those properties belong in a tool that informs production deployment decisions.

**Why no network calls at runtime?**
Kubernetes manifests routinely contain image names, environment variable keys, volume paths, and service account names. Even redacted, the structural information is sensitive. By running entirely in the browser — no backend, no telemetry endpoint, no cost-model API — the tool makes a strong and verifiable privacy guarantee: the manifest bytes never cross the network boundary. A Vitest test (`no-network.test.ts`) asserts this invariant at the unit level and is part of the CI gate.

**Why a pinned pricing snapshot rather than a live API?**
Cost estimates are informational signals, not invoices. A live pricing API adds a network dependency, a point of failure, and rate-limit risk in exchange for precision that doesn't matter at the "you're requesting 8 vCPU for a sidecar" level of analysis. A pinned JSON snapshot is transparent, reproducible, and trivially updatable — one file, one commit, one clear audit trail.

---

## Tech Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router) |
| UI runtime | React 19 |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| YAML parsing | `yaml` package (no network, runs in-browser) |
| Testing | Vitest — 106 tests |

---

## Roadmap

- **CLI / folder scan mode** — `infra-smell-radar scan ./k8s/` for local directories and CI pipelines
- **Namespace ignore-list** — skip known system namespaces (`kube-system`, `cert-manager`, etc.) via config
- **Sanitized fixture library** — shareable, scrubbed example manifests covering common real-world patterns
- **Expanded rule set** — image digest pinning, deprecated API versions, missing network policies, service account token auto-mount
