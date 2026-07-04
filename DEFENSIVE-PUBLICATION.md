# Human-Positive-Evidence Principal-Kind Gate for Agent Execution Channels

### A deny-by-default human classifier that positively excludes AI personas holding first-class directory accounts from human-only execution paths

| Field | Value |
|---|---|
| Document type | Technical Defensive Publication (public prior art) |
| Title | Human-Positive-Evidence Principal-Kind Gate for Agent Execution Channels |
| Author | Gustavo Assuncao, PhD |
| Publisher | Gus IT LLC (Florida, USA) |
| Publication date | 2026-07-03 |
| Version | 1.0 |
| Classification | Public |
| License | AGPL-3.0-or-later + commercial (Gus IT LLC) |
| Deposit channel | Public GitHub repository + defensive-publication archive |
| Field | agent-runtime / identity gating |

## Abstract

This document discloses, enables, and dates a fail-closed authorization mechanism for gating command-execution channels that are reachable by both humans and autonomous AI agents. The central observation is that once AI personas are provisioned with **real, first-class directory accounts** — the same kind of enabled Entra/Active Directory object a human employee holds, with a userPrincipalName, group memberships, and mailbox — the historically safe question "is this an enabled account?" no longer separates a human operator from an automated agent. Both answer yes. The disclosed mechanism therefore reframes "human" as a property that must be **positively proven**, not assumed: a deny-by-default classifier excludes guest, persona-named, and service-pattern principals first, then asserts `human` only on explicit positive evidence, and treats every residual case as a non-human `unknown` kind that fails the execution gate closed. A require-human-for-execution flag yields a **distinct** persona-not-permitted denial that is orthogonal to the capability/permission gate, and a boot-time assertion refuses to arm enforcement when no positive-evidence configuration exists. This publication is intended to bar patenting of the disclosed mechanism by establishing enabling prior art as of the publication date.

---

## 1. Executive Summary

### 1.1 Thesis

A new class of principal has appeared inside enterprise directories: the **AI persona with a first-class account**. Organizations deploying autonomous agents increasingly give each agent a genuine directory identity so that the agent can be governed by the same RBAC, group, mailbox, and audit machinery as a person. This is operationally attractive and, for authorization design, quietly dangerous. Every access-control layer that historically used "the account exists and is enabled" as a proxy for "a human is present" is now wrong, because the persona's account also exists and is also enabled.

The disclosed mechanism closes that gap by making **principal kind** a first-class, positively-evidenced attribute of the authorization decision. Instead of asking "may this enabled account run commands?", the gate asks two separated questions: (a) "is this principal *provably a human*?" and, independently, (b) "does this principal hold the required *capability*?" The first question is answered by a **deny-by-default human classifier** whose only affirmative outputs come from explicit positive evidence; absence of evidence is a non-human verdict, never a human one.

### 1.2 Contributions

This publication contributes and dates the following, individually and in combination:

1. **Principal-kind-as-positive-evidence.** A classifier that emits `human` only when specific affirmative signals are present, and emits a non-human `unknown` for every under-determined case — the inversion of the common allow-by-default posture where an unrecognized-but-enabled account is treated as a person.
2. **Negative-exclusion-before-affirmation ordering.** Guest, persona-named, and service-pattern principals are classified as non-human *before* any positive-evidence rule can run, so a persona or service account can never "win" a human verdict by also matching a human signal.
3. **Two-factor positive human evidence.** A human verdict requires either an explicit human-UPN allowlist hit, or a *trusted* directory `userType === Member` **conjoined** with a non-empty `employeeType` — so an explicitly-empty employeeType (a common signature of non-person objects) is not sufficient.
4. **Non-defaulting mirror.** The persisted identity mirror writes an absent kind as `unknown`, never as `human`, so a cache miss or partial snapshot can never manufacture a human verdict on a later fast-path read.
5. **Orthogonal persona-not-permitted denial.** A require-human-for-execution flag produces a denial reason distinct from, and evaluated independently of, the capability gate — a persona with a valid capability grant is still denied *as a persona*.
6. **Boot-time anti-foot-gun assertion.** Enforcement refuses to arm when no positive-evidence configuration exists, so the deny-by-default classifier can never be silently degraded into either a dead path or an allow-by-default fallback at request time.

The prior-art strength over this mechanism is assessed as **low-to-moderate**: the individual sub-parts (allowlists, `userType` inspection, caches, fail-closed defaults) are conventional, but the **problem framing** — modeling the AI persona's directory account as a principal kind that must be positively excluded from human-only paths — and the specific *combination and ordering* are, at the publication date, not established in the literature.

---

## 2. Problem and Inadequacy of Prior Art

### 2.1 The emerging agent-identity problem

Directory-backed authorization has for decades leaned on an implicit equivalence: *an enabled account behind an authenticated channel is a person exercising judgment.* Service accounts were the historical exception, and were handled by convention (naming prefixes such as `svc-`) and by scoping them to non-interactive paths. The equivalence held because non-human principals were few, static, and narrow.

Autonomous AI agents break the equivalence at scale. To make an agent auditable, addressable, and RBAC-governed, operators provision it a **first-class directory account**: a real UPN, real group memberships, a real mailbox, `accountEnabled = true`. The persona then reaches the same channels a human reaches — a terminal, an email-to-command bridge, a chat-ops surface — and, at every layer that used "enabled account" as its human proxy, it is indistinguishable from staff.

This is the *enforcement* side of what is increasingly called the agent-identity problem. Much contemporary work addresses **provisioning** (how to mint, scope, and rotate agent credentials) and **attribution** (how to trace an action back to an agent). The disclosed mechanism addresses the complementary and less-discussed question: at the moment a command arrives on a human-only channel, **how does the gate refuse a persona that is, by every conventional signal, a valid enabled principal?**

### 2.2 Why conventional mechanisms are inadequate

- **Enabled-account checks** answer "does a live directory object exist and is it enabled?" Both a human and a first-class persona answer yes. This check cannot separate them.
- **Capability / RBAC gates** answer "does this principal hold permission P?" A persona provisioned to *do work* legitimately holds work capabilities; a capability check therefore *passes* the persona. Capability is the wrong axis for the human/non-human distinction.
- **Service-account naming conventions** are allow-by-omission: they name the known non-humans and treat everything else as human. A newly-minted persona that does not (yet) match a known pattern is silently treated as a person — precisely the failure mode.
- **`userType` inspection alone** is insufficient because directory `userType` is coarse (commonly `Member` / `Guest`), is frequently `Member` for automation objects, and is often `null` or unset on synchronized or programmatically-created objects. Trusting `Member` unconditionally re-admits personas.
- **Caches / mirrors** used to speed the hot path routinely default missing fields to permissive values; a mirror that defaults an absent kind to `human` reintroduces the vulnerability on every fast-path read.

The inadequacy is structural: every conventional layer is **allow-by-default with respect to humanness.** The disclosed mechanism inverts that default and, critically, orders the checks so the inversion cannot be defeated.

---

## 3. The Mechanism in Detail

The mechanism has five cooperating parts: (3.1) the deny-by-default classifier; (3.2) the fail-closed resolver and non-defaulting mirror; (3.3) the orthogonal execution gate; (3.4) the boot-time arming assertion; and (3.5) the configuration surface. Empirically-tuned constants are held as `[WITHHELD — trade secret]` where their exact values are operational parameters.

### 3.1 The deny-by-default human classifier

The classifier consumes a normalized directory snapshot of a principal — its userPrincipalName (UPN) or mail, its directory `userType`, and its `employeeType` — and returns exactly one of four kinds: `human`, `persona`, `service`, `unknown`. Only `human` is an affirmative human verdict; `persona`, `service`, and `unknown` are all **non-human**.

The decisive design choice is **ordering**: negative exclusions run first and short-circuit, so no positive rule can rescue an excluded principal.

**Step 1 — Negative exclusions (run first, short-circuit):**

1. A directory `userType` of *guest* → `service` (external/non-employee objects are never human for this gate).
2. A UPN matching a **persona signature** — a boundary-anchored `persona` token or an `ai-persona` marker in the local part — → `persona`. Boundary anchoring (matching `persona` only at `._-@` boundaries) prevents a human surname that merely contains the substring from false-matching.
3. A UPN whose local part contains any configured **service pattern** (illustratively `svc-`, `service-`, `ops-bot`, `automation`, `daemon`, `system-`, `no-reply`, `bot@`; exact production set `[WITHHELD — trade secret]`) → `service`.

Only a principal that survives all three exclusions may be considered for a human verdict.

**Step 2 — Positive human evidence (affirmative rules):**

4. The lowercased UPN appears in an explicit **human-UPN allowlist** → `human`. This is the strongest, most auditable signal: an operator has named this exact identity as a known human.
5. Otherwise, if directory `userType === Member` **and** trusting `Member` is enabled by configuration, **and** the `employeeType` field is *present-or-non-empty* (i.e., `employeeType` is absent/`null`, or is a non-empty string) → `human`. The conjunction is the point: an object whose `employeeType` is an **explicitly empty string** — a frequent signature of programmatically-created non-person objects — is *not* granted a human verdict by this rule.

**Step 3 — Fail-closed default:**

6. Any principal reaching this point — unknown/`null`/empty `userType`, `Member`-trust disabled, no allowlist hit, or an explicitly-empty `employeeType` — is classified `unknown`, i.e. **non-human**.

```mermaid
flowchart TD
  A[Directory snapshot: UPN, userType, employeeType] --> B{userType == guest?}
  B -- yes --> S1[service - non-human]
  B -- no --> C{UPN matches persona signature?}
  C -- yes --> P1[persona - non-human]
  C -- no --> D{UPN matches a service pattern?}
  D -- yes --> S2[service - non-human]
  D -- no --> E{UPN in human-UPN allowlist?}
  E -- yes --> H1[HUMAN - positive evidence]
  E -- no --> F{userType == Member AND trust enabled?}
  F -- no --> U1[unknown - non-human, fail-closed]
  F -- yes --> G{employeeType absent or non-empty?}
  G -- yes --> H2[HUMAN - positive evidence]
  G -- no --> U2[unknown - non-human, fail-closed]
```
*Figure 1 — Deny-by-default classification. Negative exclusions (guest, persona, service) run first and short-circuit; a human verdict issues only from the two positive-evidence branches; every residual path lands on the non-human `unknown` sink.*

### 3.2 The fail-closed resolver and non-defaulting mirror

The classifier is embedded in a resolver that answers, for a sender email, a richer verdict: `{ exists, enabled, principalId, principalKind, groups, source, asOf, stale }`. The resolver is **fail-closed on every path.**

- The email is first **normalized** to a single lowercased addr-spec; an ambiguous or malformed address returns *not-enabled* immediately.
- The resolver reads the **live directory source** (read-only) as primary. If the source has no such user → *not-enabled/unknown*. If it does, the classifier assigns `principalKind`, and the snapshot is written to a **mirror** for the hot path.
- If the live source is **unreachable**, the resolver falls back to the mirror — but **only a fresh mirror row may authorize.** A row older than a configured max-age (default `[WITHHELD — trade secret]`, on the order of a directory-sync interval) is treated as **stale → not-enabled.** Silence from the source never becomes an allow.
- The **mirror never defaults an absent kind to `human`.** On upsert, a missing `principalKind` is persisted as `unknown`. On the verdict path, a missing kind is reported as `unknown`. There is no code path on which the absence of a kind yields a human verdict.

```mermaid
sequenceDiagram
  participant C as Caller (exec channel)
  participant R as Resolver
  participant S as Live Directory (read-only)
  participant M as Mirror (hot path)
  C->>R: resolve(email)
  R->>R: normalize(email)
  alt malformed / ambiguous
    R-->>C: not-enabled (fail-closed)
  else valid addr
    R->>S: read(addr)
    alt source reachable, user exists
      S-->>R: snapshot(userType, employeeType, enabled, groups)
      R->>R: classifyPrincipalKind(snapshot)
      R->>M: upsert(kind or 'unknown', asOf=now)
      R-->>C: verdict(kind, enabled, groups)
    else source unreachable
      R->>M: byEmail(addr)
      alt fresh row
        M-->>R: row (age <= maxAge)
        R-->>C: verdict(row.kind, enabled)
      else stale / missing
        M-->>R: stale or none
        R-->>C: not-enabled (fail-closed)
      end
    end
  end
```
*Figure 2 — Fail-closed resolution. The live source is primary; the mirror serves the hot path and as a fallback, but only a fresh row authorizes, and no path defaults an absent kind to human.*

### 3.3 The orthogonal execution gate

The execution gate composes two **independent authorities**:

- **The human-kind gate (call it G2):** identity exists → account enabled → and, when *require-human-for-execution* is set, `principalKind === human`. A failure here yields one of a set of *distinct* denial reasons — `identity-unknown`, `identity-stale`, `account-disabled`, and, decisively, **`persona-not-permitted`** with the offending kind attached.
- **The capability gate (call it G4):** does this principal hold the required capability/permission? This is a separate authority, evaluated independently.

Orthogonality is the property that these two gates can disagree in either direction. A persona provisioned with a legitimate capability grant **passes G4 and is still denied by G2** as `persona-not-permitted`. Conversely a proven human lacking the capability passes G2 and is denied by G4. Because the human/non-human distinction is *not* encoded as "lacking a capability," it cannot be accidentally granted by a permission change, nor bypassed by a capability the persona legitimately holds.

```mermaid
flowchart LR
  IN[Command on exec channel] --> G2{G2: enabled AND provably human?}
  G2 -- identity-unknown/stale --> D1[DENY: identity]
  G2 -- account-disabled --> D2[DENY: account-disabled]
  G2 -- kind != human --> D3[DENY: persona-not-permitted]
  G2 -- pass --> G4{G4: holds capability?}
  G4 -- no --> D4[DENY: capability-denied]
  G4 -- yes --> OK[ALLOW]
```
*Figure 3 — Orthogonal gates. The human-kind gate (G2) and the capability gate (G4) are separate authorities; `persona-not-permitted` is a first-class denial produced by G2 independent of any capability decision.*

### 3.4 The boot-time arming assertion (anti-foot-gun)

A deny-by-default classifier has a subtle operational hazard: if enforcement is armed but *no positive-evidence configuration exists* (no allowlist, and trusting `userType === Member` disabled), then **every** account — including legitimate humans — classifies as `unknown`, and the human-only path becomes **dead**. A naive "fix" would re-introduce an allow-by-default fallback, silently defeating the whole mechanism.

The mechanism forbids both failure modes at **boot**, not at request time. When (and only when) enforcement is fully armed — master enable + enforce mode + directory-auth enabled + require-human-for-execution — a **classifier-config assertion** verifies that at least one positive-evidence source is configured (a non-empty human-UPN allowlist **or** trust-`Member` enabled). If neither is present, the process **refuses to start** with an explicit foot-gun error. The system is thereby never allowed to run in a state where the human classifier could silently fall back to allow-by-default, and never in a state where the human path is unintentionally dead.

```mermaid
flowchart TD
  BOOT[Process boot] --> ARM{Fully armed?<br/>enabled + enforce + dir-auth + require-human}
  ARM -- no --> OKB[OK: gates inert / shadow]
  ARM -- yes --> CFG{Positive-evidence config present?<br/>allowlist OR trust-Member}
  CFG -- yes --> OKA[OK: arm enforcement]
  CFG -- no --> FAIL[REFUSE TO START<br/>classifier foot-gun error]
```
*Figure 4 — Boot-time arming assertion. Enforcement is permitted to arm only when a positive-evidence source exists, foreclosing both the dead-path and the silent allow-by-default failure modes.*

### 3.5 Configuration surface (all values externally configurable)

Every behavior-controlling value is read from configuration at call time and defaults to the **safe posture** (off / shadow / fail-closed), so integrating the mechanism is a zero-behavior-change no-op until an operator explicitly arms it. The surface includes: master enable; shadow-vs-enforce mode; directory-auth enable; require-human-for-execution; the human-UPN allowlist; the service-account pattern set; the trust-`userType`-Member switch; and the mirror max-age. Exact default numerics that were empirically tuned (mirror max-age, the production service-pattern set) are `[WITHHELD — trade secret]`; their *roles* are fully disclosed above.

A companion **shadow mode** is disclosed as part of the safe-rollout posture: in shadow, all gates compute and log their verdict but do not change the caller's outcome, allowing an operator to observe how many principals *would* be denied as `persona-not-permitted` before flipping to enforce.

---

## 4. Data Model

The mechanism persists a single mirror relation keyed by platform principal id. Its columns and their fail-closed semantics:

| Column | Type | Semantics |
|---|---|---|
| `principal_id` | text (PK) | Platform principal id (the id space the RBAC layer uses), **not** the raw UPN. |
| `upn` | text | userPrincipalName from the source (nullable). |
| `email` | text | Primary mail (nullable); used for reverse lookup. |
| `enabled` | boolean | Mirror of `accountEnabled`; defaults to `false`. |
| `principal_kind` | text | One of `human` / `persona` / `service` / `unknown`; **absent → `unknown`, never `human`.** |
| `groups` | jsonb | Directory group display names (defense-in-depth for a group gate). |
| `source` | text | Provenance (`graph` / `ldap` / …). |
| `as_of` | timestamptz | Snapshot time; drives the staleness (freshness) check. |
| `updated_at` | timestamptz | Last write. |

Two invariants are load-bearing: (i) `principal_kind` is **NOT NULL with a non-human default**, so no read can surface a null-that-means-human; and (ii) authorization consumes `as_of` to compute freshness, so a stale row cannot authorize. A reference DDL is provided in the accompanying source (`schema.sql`).

The verdict object returned to callers is `{ exists, enabled, principalId, principalKind, groups, source, asOf, stale }`. The gate reads only `exists`, `enabled`, and `principalKind`; `groups` supports an optional orthogonal group gate; `stale` distinguishes an `identity-stale` denial from an `identity-unknown` denial for audit.

---

## 5. Worked Example

Consider an email-to-command channel that both staff and AI personas can reach. The directory contains, among others:

| Sender | userType | employeeType | enabled | Allowlisted? | Classified kind | G2 outcome |
|---|---|---|---|---|---|---|
| `dana@example.com` | Member | `FTE` | true | no | `human` | pass (positive: Member+empType) |
| `owner@example.com` | Member | (unset) | true | **yes** | `human` | pass (positive: allowlist) |
| `persona.atlas@example.com` | Member | (unset) | true | no | `persona` | **DENY persona-not-permitted** |
| `svc-deploy@example.com` | Member | (unset) | true | no | `service` | **DENY persona-not-permitted** |
| `ext.partner@example.com` | Guest | — | true | no | `service` | **DENY persona-not-permitted** |
| `robotics@example.com` | Member | `""` (empty) | true | no | `unknown` | **DENY persona-not-permitted** |
| `carol@example.com` | (null) | (unset) | true | no | `unknown` | **DENY persona-not-permitted** |
| `eve@example.com` | Member | `FTE` | **false** | yes | `human` | **DENY account-disabled** |

The instructive rows are `persona.atlas` and `robotics`. `persona.atlas` is a fully enabled, group-bearing account with legitimate work capabilities — a conventional enabled-account check and a capability check both pass it — yet the human-kind gate denies it as `persona-not-permitted` precisely because it is a persona. `robotics@example.com` is a `Member` (which a naive `userType`-trust would admit) but its **explicitly-empty** `employeeType` withholds the positive verdict, so it lands on `unknown` and is denied. `owner@example.com` shows the allowlist path succeeding even with no `employeeType`. `eve@example.com` shows the gates composing: a proven human is still denied because her account is disabled — a G2 sub-check independent of kind.

Now consider the **live source going unreachable** mid-day. For `dana@example.com`, a mirror row written this morning (age below max-age) authorizes; the same row a week later (age above max-age) is **stale** and denies with `identity-stale`. The channel degrades to *deny*, never to *allow*.

Finally, consider an operator who arms enforcement but forgets to configure any positive-evidence source. The **boot assertion** refuses to start the process with a foot-gun error, rather than letting every principal — humans included — silently classify `unknown` and dead-path the channel, and rather than allowing any code to paper over the gap with an allow-by-default fallback.

---

## 6. Prior-Art Delta

A fuller treatment appears in the accompanying `PRIOR-ART.md`. In summary:

- **Versus enabled-account / "is this a live user?" checks:** those answer existence and enablement; they do not model principal *kind*, and both a human and a first-class persona pass. The disclosed mechanism adds a positively-evidenced human verdict as a *separate* gate.
- **Versus service-account naming conventions:** conventions are allow-by-omission (name the known non-humans, treat the rest as human). The disclosed classifier is deny-by-omission (an under-determined principal is non-human).
- **Versus `userType` / claims inspection:** trusting `Member` alone re-admits personas and automation. The disclosed rule *conjoins* trusted-`Member` with a non-empty `employeeType` and *subordinates* both to prior negative exclusions and to a boot-time arming guarantee.
- **Versus RBAC/capability gates:** capability answers "may X do P," not "is X human." The disclosed persona-not-permitted denial is **orthogonal** to capability and cannot be granted by a permission.
- **Versus cache/mirror designs:** the disclosed mirror is non-defaulting for kind and staleness-fenced, so the hot path cannot manufacture a human verdict.

The novelty nub is the **problem framing plus the specific combination/ordering**: modeling the AI persona's first-class directory account as a principal kind that must be *positively excluded* from human-only paths, enforced by negative-exclusion-first classification, two-factor positive human evidence, a non-defaulting staleness-fenced mirror, an orthogonal persona-not-permitted denial, and a boot-time anti-foot-gun assertion.

---

## 7. Claims

The following are written as prose claims to delineate the disclosed subject matter for prior-art purposes. They are **not** patent claims; they exist to make the enabling disclosure precise.

**Independent Claim 1.** A computer-implemented method for gating a command-execution channel reachable by both human principals and autonomous AI-agent principals that hold first-class directory accounts, the method comprising: obtaining a directory snapshot of a requesting principal including at least a principal identifier, a directory user-type, and an employee-type; classifying the principal into exactly one principal kind by (a) first applying negative-exclusion rules that assign a non-human kind to guest, persona-signature, and service-pattern principals and short-circuit further classification, (b) only for principals surviving the negative-exclusion rules, assigning a human kind upon positive evidence consisting of either an explicit human-identifier allowlist match or a trusted user-type-Member condition conjoined with a present-or-non-empty employee-type, and (c) assigning a non-human kind to every principal for which no such positive evidence is found; and permitting the requested execution only when the principal is enabled and, under a require-human-for-execution condition, classified as the human kind, and otherwise producing a persona-not-permitted denial; wherein the human kind is asserted only on the positive evidence of (b) and is never assigned by default, absence, or omission.

**Claim 2.** The method of Claim 1, wherein the negative-exclusion rules are applied strictly before the positive-evidence rules, such that a principal matching a persona or service signature cannot be assigned the human kind even if it also satisfies a positive-evidence condition.

**Claim 3.** The method of Claim 1, wherein the persona-signature rule matches a persona token only at delimiter boundaries of the principal identifier's local part, so that a human identifier merely containing the token as a substring is not excluded.

**Claim 4.** The method of Claim 1, wherein the positive user-type evidence requires that the employee-type field be absent or a non-empty string, such that a principal whose employee-type is an explicitly empty string is denied the human kind.

**Claim 5.** The method of Claim 1, further comprising persisting the classified principal kind into a mirror store, wherein an absent principal kind is persisted as a non-human kind and never as the human kind.

**Claim 6.** The method of Claim 5, wherein a fast-path authorization reads the mirror store, and a mirror row older than a configured maximum age is treated as stale and yields a not-enabled result, such that source unreachability degrades to denial rather than to permission.

**Claim 7.** The method of Claim 1, wherein a live read-only directory source is consulted as primary and the mirror store is consulted only upon source unreachability, and wherein only a fresh mirror row is permitted to authorize.

**Claim 8.** The method of Claim 1, wherein the persona-not-permitted denial is produced by a first authority that is evaluated independently of a second authority that determines whether the principal holds a required capability, such that a principal holding the required capability is nonetheless denied when it is not the human kind.

**Claim 9.** The method of Claim 8, wherein the require-human-for-execution condition and the capability condition yield distinct denial reasons that are separately recorded for audit.

**Claim 10.** The method of Claim 1, further comprising a boot-time assertion that, when execution enforcement is armed, verifies that at least one positive-evidence source is configured, and refuses process startup otherwise.

**Claim 11.** The method of Claim 10, wherein the assertion prevents both a dead human-only path arising from absent positive-evidence configuration and any allow-by-default fallback at request time.

**Claim 12.** The method of Claim 1, wherein the classifier emits at least four principal kinds — human, persona, service, and unknown — of which only the human kind is treated as a human principal by the execution gate.

**Claim 13.** The method of Claim 1, wherein each behavior-controlling value — including an enable flag, an enforce-versus-shadow mode, the human-identifier allowlist, the service-pattern set, the trusted-user-type switch, the require-human-for-execution flag, and the mirror maximum age — is read from configuration at call time and defaults to a fail-closed posture.

**Claim 14.** The method of Claim 13, further comprising a shadow mode in which the classifier and gate compute and log a would-be verdict, including a would-be persona-not-permitted denial, without altering the execution outcome.

**Claim 15.** The method of Claim 1, wherein the principal identifier is a normalized email address, and a malformed or ambiguous address yields a not-enabled result prior to any directory read.

**Claim 16.** The method of Claim 1, wherein the mirror row additionally records directory group memberships, and an optional orthogonal gate confirms membership in a configured authorized group as a further, independently-evaluated condition.

**Claim 17.** A system comprising one or more processors and memory storing instructions that, when executed, cause the system to perform the method of any of Claims 1–16, wherein the directory source is accessed read-only and no write to the directory is performed by the gating path.

---

## Appendix A — Threat Model and Failure-Mode Table

| Threat / event | Naive behavior | Disclosed behavior |
|---|---|---|
| Persona with a valid capability grant on a human channel | ALLOW (capability passes) | DENY `persona-not-permitted` (orthogonal G2) |
| New persona not yet matching a service pattern | ALLOW (allow-by-omission) | DENY `unknown` (deny-by-omission) |
| `Member` object with empty `employeeType` | ALLOW (trust Member) | DENY `unknown` (conjunction fails) |
| Directory source unreachable | Often ALLOW (cache) or error | DENY if mirror stale; ALLOW only if fresh |
| Mirror row missing `kind` | ALLOW if defaulted to human | DENY (`unknown` default) |
| Enforcement armed, no positive-evidence config | Dead path or allow-by-default hack | Process refuses to boot |
| Human with disabled account | Varies | DENY `account-disabled` |

## Appendix B — Rollout Posture

Safe adoption proceeds: (1) integrate with all flags off (no-op); (2) enable shadow mode and observe would-be `persona-not-permitted` denials in logs; (3) populate positive-evidence configuration (allowlist and/or trust-`Member`); (4) confirm the boot assertion passes; (5) flip to enforce during a controlled window. Because the default posture is fail-closed and every value is externally configurable, no step changes behavior until explicitly armed.

## Appendix C — Notes on Withheld Constants

The exact production service-account pattern set and the mirror maximum-age default were empirically tuned against a live directory and are held as `[WITHHELD — trade secret]`. Their *semantics* — a substring match forcing a non-human kind, and an age threshold beyond which a mirror row cannot authorize — are fully disclosed and are sufficient to practice the mechanism; any reasonable operator-chosen values reproduce the disclosed behavior.

---

*Publisher: Gus IT LLC (Florida, USA). Author: Gustavo Assuncao, PhD. Published 2026-07-03. Licensed AGPL-3.0-or-later with a commercial option; contact gus@gusit.de. This document is released to establish public prior art.*