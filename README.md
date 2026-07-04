# Human-Positive-Evidence Principal-Kind Gate for Agent Execution Channels

> **Defensive publication + clean-room reference implementation.**
> Public prior art establishing that an AI persona holding a first-class directory account is a principal kind that must be *positively excluded* from human-only execution paths.

**Publisher:** Gus IT LLC (Florida, USA) · **Author:** Gustavo Assuncao, PhD · **Published:** 2026-07-03 · **Version:** 1.0

---

## What this is

This repository is a **technical defensive publication**. It discloses, dates, and makes freely practicable a fail-closed authorization mechanism for agent-runtime systems in which humans and autonomous AI agents share the same directory and the same execution channels.

The problem: once AI personas are given **real, enabled directory accounts** — the same kind of Entra/AD object a human employee has — every access-control check that used "the account exists and is enabled" as a stand-in for "a human is present" silently starts admitting agents. The persona's account exists too. It is enabled too. It may even hold legitimate work capabilities.

The mechanism: make **principal kind** a first-class, positively-evidenced part of the decision. A **deny-by-default human classifier** excludes guest, persona-named, and service-pattern principals first, then asserts `human` only on explicit positive evidence (an allowlist hit, or a trusted directory `userType === Member` conjoined with a non-empty `employeeType`), and treats every residual case as a non-human `unknown` that **fails the gate closed**. A require-human-for-execution flag yields a **distinct `persona-not-permitted` denial** that is *orthogonal* to the capability gate, and a **boot-time assertion** refuses to arm enforcement without positive-evidence configuration.

## Why publish it

To **bar others from patenting** the disclosed mechanism. By publishing an enabling, dated, public description — plus runnable reference code — this repository establishes prior art as of **2026-07-03**. Anyone remains free to implement the mechanism; no one may lock it up.

The prior-art strength is deliberately characterized honestly as **low-to-moderate**: the individual parts (allowlists, `userType` inspection, TTL caches, default-deny) are conventional; the novelty is the **problem framing plus the specific combination and ordering** — the enforcement side of the emerging agent-identity problem. See [`docs/PRIOR-ART.md`](docs/PRIOR-ART.md).

## Contents

| Path | What it is |
|---|---|
| [`DEFENSIVE-PUBLICATION.md`](DEFENSIVE-PUBLICATION.md) | The full ~5,000-word disclosure: mechanism, data model, worked example, prior-art delta, one independent + 16 numbered prose claims, appendices. |
| [`docs/FIGURES.md`](docs/FIGURES.md) | The five Mermaid diagrams with expanded captions. |
| [`docs/PRIOR-ART.md`](docs/PRIOR-ART.md) | Real references, a delta table, and the honest novelty nub. |
| [`docs/OPEN-SOURCE-APP.md`](docs/OPEN-SOURCE-APP.md) | How the reference maps to a deployable component + a Kubernetes/AKS sketch. |
| [`src/`](src/) | Clean-room, dependency-free, offline-runnable Node.js (ESM) reference implementation. |
| [`src/schema.sql`](src/schema.sql) | Reference DDL for the non-defaulting, staleness-fenced mirror table. |

## Run the reference (no network, no credentials, no database)

```bash
cd src
node example.js
```

The harness builds a fake in-memory directory, classifies each principal, runs the orthogonal exec gate, and demonstrates the stale-mirror fail-closed fallback and the boot-time foot-gun assertion — printing a `sender → kind → gate outcome` table so the deny-by-default behavior is directly observable. Requires only a modern Node.js (ESM). There are no dependencies to install.

## The mechanism in one screen

- **Deny-by-default.** `human` is asserted only on positive evidence; absence of evidence is `unknown` = non-human = gate fails.
- **Exclusions first.** Guest / persona-named / service-pattern principals are classified non-human *before* any positive rule runs, so they can never win a human verdict.
- **Two-factor human evidence.** Allowlist hit, OR trusted `userType === Member` **and** non-empty `employeeType`.
- **Non-defaulting mirror.** An absent kind persists and reads as `unknown`, never `human`.
- **Fail-closed resolution.** Malformed address, unknown account, disabled account, unreachable source with a stale mirror → not-enabled.
- **Orthogonal denial.** `persona-not-permitted` is separate from `capability-denied`; a persona with a capability is still denied *as a persona*.
- **Anti-foot-gun.** Enforcement refuses to arm without positive-evidence configuration.
- **Configurable + safe-by-default.** Every knob is externally configured and defaults to off / shadow / fail-closed.

## Note on withheld constants

Empirically-tuned values (the production service-account pattern set; the mirror max-age default) are shown as `[WITHHELD — trade secret]`. Their **semantics** are fully disclosed; any reasonable operator-chosen values reproduce the behavior. No secret literal — key, password, or token — appears anywhere in this repository; the disclosure describes mechanisms only.

## License

Dual-licensed: **AGPL-3.0-or-later** OR a **commercial license** from Gus IT LLC. Choose AGPL for open-source use (network use triggers source-availability obligations); contact **gus@gusit.de** for a commercial license that removes the copyleft obligation. The prose disclosure is released to establish public prior art.

---

*© 2026 Gus IT LLC (Florida, USA). Author: Gustavo Assuncao, PhD. Published 2026-07-03 to establish public prior art.*