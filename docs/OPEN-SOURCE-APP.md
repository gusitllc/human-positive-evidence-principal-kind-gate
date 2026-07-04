## From Reference Mechanism to an Open-Source App

This note sketches how the clean-room reference in `src/` maps to a deployable open-source component and how it slots into an agent-runtime platform, without disclosing any proprietary code or credentials.

### The reference, as a library

The reference source factors the mechanism into three importable ESM modules with no external dependencies:

- `classifier.js` — pure function `classifyPrincipalKind(user, config) -> kind`. Deterministic, side-effect-free, trivially unit-testable, and safe to run in any runtime (Node, edge, worker).
- `gate.js` — `normalizeEmail`, an injectable in-memory mirror (`createMemoryMirror`), the fail-closed `resolveDirectoryPrincipal`, the orthogonal `evaluateExecGate`, and the boot-time `assertClassifierConfig`. Every I/O boundary (the directory source, the mirror) is injected, so the same code runs offline in tests and against a real directory in production by swapping the injected adapter.
- `example.js` — a runnable demonstration harness (see below).

Because the directory source and mirror are **injected**, packaging this as an npm library (`@gusit/principal-kind-gate`, AGPL-3.0-or-later) requires only shipping two thin adapters: a Graph/LDAP read-only source adapter and a database-backed mirror adapter. The library's core — the classifier and gate — remains dependency-free.

### Wiring into an agent-runtime platform

A realistic deployment inserts the gate on **every human-only execution channel** — an email-to-command bridge, an interactive terminal, a chat-ops surface. The request pipeline becomes:

1. **Authenticate the channel** (DMARC/SPF for mail, session for terminal). Establish the sender identifier (email/UPN).
2. **Resolve the principal** via `resolveDirectoryPrincipal({ email, source, mirror, config })`. The source is a read-only directory adapter; the mirror is a database-backed store (see `schema.sql`).
3. **Evaluate the exec gate** via `evaluateExecGate({ resolved, requireHumanForExec, capabilityAllowed })`, where `capabilityAllowed` comes from the platform's existing RBAC check — deliberately kept as a *separate* authority.
4. **Emit a structured decision** (`allow` or a specific deny reason) into the audit log, including the would-be verdict when running in shadow.

A production integration adds a background reconciler that periodically refreshes the mirror from the directory (so the hot path stays fresh within the max-age fence), and a metrics counter on `persona-not-permitted` denials so operators can watch the shadow-mode signal before arming enforce.

### A minimal deployment sketch (Kubernetes / AKS)

The gate is stateless apart from the shared mirror table, so it deploys as an ordinary sidecar or in-process middleware within the agent-runtime gateway. A representative posture:

- **ConfigMap** carries the safe-by-default knobs: `PRINCIPAL_GATE_ENABLED`, `PRINCIPAL_GATE_MODE` (`shadow`|`enforce`), `DIRECTORY_MAX_AGE_S`, `SERVICE_ACCOUNT_PATTERNS`, `TRUST_USERTYPE_MEMBER`, `REQUIRE_HUMAN_FOR_EXEC`.
- **Secret** carries only the read-only directory app credentials for the source adapter — never anything the gate writes. The gate performs no directory writes.
- **Mirror** lives in the platform's existing Postgres (the `directory_identity` table from `schema.sql`), reached through the platform DB facade.
- **Init container / readiness probe** runs `assertClassifierConfig`; if enforcement is armed without positive-evidence config, the pod **fails readiness** and never serves traffic — the boot assertion expressed as an orchestration-level gate.
- **Rollout** follows the standard progressive posture: deploy inert → flip to shadow via ConfigMap → observe `persona-not-permitted` would-be denials in logs/metrics → populate the allowlist / confirm trust-Member → flip to enforce during an off-hours window. Because defaults are fail-closed and inert, the initial deploy changes no behavior.

### Running the reference offline

The reference requires no network, no database, and no credentials. From `src/`:

```
node example.js
```

The harness constructs a fake in-memory directory containing a human, an allowlisted human, a persona-named account, a service account, a guest, an empty-employeeType `Member`, an unknown-userType account, and a disabled human; classifies each; runs the exec gate over each; demonstrates the stale-mirror fail-closed fallback; demonstrates capability/human-kind orthogonality; and demonstrates the boot-time foot-gun assertion refusing to arm without positive-evidence config. The output is a table of `sender → kind → gate outcome`, making the deny-by-default behavior directly observable. This satisfies the enabling-disclosure requirement: a reader can run the mechanism end-to-end in seconds.