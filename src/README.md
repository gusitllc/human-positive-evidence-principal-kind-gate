# Reference Implementation — Clean-Room Illustrative Code

**This is clean-room, illustrative reference code.** It was written from scratch to demonstrate the mechanism described in [`../DEFENSIVE-PUBLICATION.md`](../DEFENSIVE-PUBLICATION.md). It contains **no proprietary code, no real provider integrations, and no credentials**. Every external boundary — the directory source and the identity mirror — is an **injectable stub**, so the code runs fully **offline** with no network, no database, and no secrets.

It is intended to make the disclosure *enabling*: a reader can execute the mechanism end-to-end and observe the deny-by-default behavior. It is not production code, is not hardened, and omits the real directory/DB adapters by design.

## Run it

```bash
cd src
node example.js
```

Requires a modern Node.js with ESM support. No `npm install` — there are zero dependencies.

## Files

| File | Purpose |
|---|---|
| `classifier.js` | The deny-by-default human classifier: `classifyPrincipalKind(user, config)`. Negative exclusions (guest / persona / service) run first and short-circuit; a `human` verdict issues only from positive evidence (allowlist, or trusted `userType === Member` conjoined with a non-empty `employeeType`); every residual case returns the non-human `unknown`. Pure and side-effect-free. |
| `gate.js` | The fail-closed resolver and orthogonal exec gate: `normalizeEmail`, `createMemoryMirror` (an injectable in-memory stand-in for the DB mirror), `resolveDirectoryPrincipal` (live-source-primary, fresh-mirror fallback, never default-human), `evaluateExecGate` (human-kind authority orthogonal to an injected capability authority, emitting the distinct `persona-not-permitted` deny), and `assertClassifierConfig` (the boot-time anti-foot-gun assertion). |
| `example.js` | A runnable harness: a fake in-memory directory of humans, personas, service/guest/empty-employeeType/unknown accounts, and a disabled human; classifies each; runs the gate; demonstrates the stale-mirror fail-closed fallback, capability/human-kind orthogonality, and the boot assertion refusing to arm without positive-evidence config. Prints a readable outcome table. |
| `schema.sql` | Reference DDL for the mirror table `directory_identity`, with the load-bearing invariants: `principal_kind` NOT NULL defaulting to the non-human `unknown`, and an `as_of` column driving the staleness fence. |

## What to read first

Start with `classifier.js` (the core decision), then `gate.js` (how the classifier is embedded in a fail-closed, orthogonal gate), then run `example.js` to see it behave. `schema.sql` shows how the non-defaulting mirror is expressed in the database.

## Withheld constants

Empirically-tuned values appear as `[WITHHELD — trade secret]` in comments where relevant (the production service-pattern set, the mirror max-age). The illustrative defaults used here are functional placeholders, not the tuned production values.