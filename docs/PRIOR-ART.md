## Prior Art and Novelty Analysis

This note situates the disclosed mechanism against real, publicly-known bodies of work and states honestly where the novelty does and does not lie. Overall prior-art strength over the disclosed mechanism is assessed **low-to-moderate**: the problem framing is fresh, but the constituent techniques are conventional.

### Real reference bodies of work

1. **Directory user-type and account state (Microsoft Entra ID / Active Directory).** Directory objects expose `userType` (commonly `Member` / `Guest`), `accountEnabled`, `employeeType`, and group memberships via the Microsoft Graph `/users` and `/memberOf` endpoints, and via LDAP attributes. These are the raw signals the disclosed classifier consumes. Public documentation establishes their existence and semantics; it does not establish using them as a *deny-by-default humanness* determination.

2. **Service-account and workload-identity conventions.** The practice of distinguishing non-human principals — service accounts, managed identities, workload identities — is well established (e.g., cloud "workload identity" constructs, and the long-standing `svc-`/`system-` naming convention). These are provisioning- and attribution-oriented and are, with respect to humanness, allow-by-omission: they name known non-humans.

3. **NIST SP 800-63 / assurance-level thinking and Zero Trust (NIST SP 800-207).** Zero-Trust doctrine argues for per-request verification and "never trust, always verify," and assurance frameworks formalize identity proofing. These motivate fail-closed per-request gating but do not address the human-vs-first-class-agent distinction as a classifier output.

4. **Fail-closed / default-deny authorization.** Default-deny is a foundational security principle (Saltzer & Schroeder, "fail-safe defaults"). The disclosed staleness fence and boot assertion are applications of that principle; the principle itself is prior art.

5. **Emerging agent-identity discourse (2024–2026).** A growing literature discusses giving autonomous agents their own identities, credentials, and audit trails, and the governance risks thereof (agentic-AI identity, non-human identity/NHI management). This work predominantly addresses **provisioning, secret management, and attribution**. The disclosed mechanism addresses the complementary **enforcement** question at the gate.

6. **RBAC / capability-based access control.** Role- and capability-based models answer "may principal X perform action P." They are orthogonal to, and do not supply, a human/non-human determination.

### Delta table

| Prior body | What it provides | What it does NOT provide | Disclosed delta |
|---|---|---|---|
| Directory `userType`/`enabled`/`employeeType` | Raw per-principal signals | A humanness verdict; deny-by-default use | Positive-evidence classifier consuming these signals with conjunction + ordering |
| Service-account naming | Names known non-humans | Treatment of unknown principals | Deny-by-omission: unknown → non-human |
| Zero Trust / assurance | Per-request verification doctrine | Principal-kind classifier output | Kind as a first-class, positively-evidenced gate |
| Fail-safe defaults | Default-deny principle | Application to agent-vs-human | Staleness fence + non-defaulting mirror + boot assertion |
| Agent-identity discourse | Provisioning / attribution | Gate-time refusal of a persona | Enforcement-side positive exclusion on human-only paths |
| RBAC / capabilities | "May X do P" | "Is X human" | Orthogonal persona-not-permitted denial |

### The honest novelty nub

Each individual ingredient — an allowlist, `userType` inspection, a service-pattern list, a cache with a TTL, a default-deny fallback, a boot-time config check — is conventional and independently unpatentable. The disclosed contribution is a **specific combination and ordering applied to a newly-sharp problem**:

- reframing the **AI persona's first-class directory account as a principal kind that must be positively excluded** from human-only execution paths — the enforcement side of the agent-identity problem;
- **negative-exclusion-before-affirmation** ordering that makes the exclusion undefeatable by a coincident human signal;
- **two-factor positive human evidence** (allowlist, or trusted-Member conjoined with non-empty employeeType) that rejects the empty-employeeType non-person signature;
- a **non-defaulting, staleness-fenced mirror** so the hot path cannot manufacture a human verdict; and
- a **boot-time arming assertion** foreclosing both the dead-path and the silent allow-by-default failure modes.

We assess that no single prior reference discloses this combination, but that the parts are individually well-known. Accordingly this is published defensively — to guarantee the combination remains freely practicable — while the sharper problem-framing element is separately noted as potentially patent-worthy given market timing. Publication date 2026-07-03 fixes the disclosure as prior art against later filings by others.