## Figures

This document collects the mechanism's diagrams with expanded captions. All figures are rendered in Mermaid so they remain diffable and text-native.

### Figure F1 — Principal-kind lattice

```mermaid
flowchart TD
  ROOT[Directory principal] --> HUMAN[human<br/>the only affirmative human verdict]
  ROOT --> PERSONA[persona<br/>AI agent with first-class account]
  ROOT --> SERVICE[service<br/>automation / guest / svc-*]
  ROOT --> UNKNOWN[unknown<br/>under-determined -> fail-closed]
  HUMAN -. only this kind passes .-> GATE[human-only exec gate]
  PERSONA -. denied .-> GATE
  SERVICE -. denied .-> GATE
  UNKNOWN -. denied .-> GATE
```

The classifier emits one of four kinds. Only `human` is treated as a person by the execution gate; `persona`, `service`, and `unknown` are all non-human. The lattice makes visible the central inversion: the *default* region of the space (`unknown`) is non-human, so any principal the classifier cannot positively resolve is refused. This is the opposite of the conventional model where an unrecognized-but-enabled account is presumed human.

### Figure F2 — Classification decision order

```mermaid
flowchart TD
  A[snapshot] --> B{guest?}
  B -- yes --> NEG1[service]
  B -- no --> C{persona signature?}
  C -- yes --> NEG2[persona]
  C -- no --> D{service pattern?}
  D -- yes --> NEG3[service]
  D -- no --> E{allowlist hit?}
  E -- yes --> POS1[human]
  E -- no --> F{trusted Member AND employeeType present/non-empty?}
  F -- yes --> POS2[human]
  F -- no --> DEF[unknown]
```

Negative exclusions (guest, persona, service) run first and short-circuit; only survivors are eligible for a positive human verdict; the residual sink is `unknown`. Ordering is load-bearing — a persona-named account that also carries `userType === Member` is caught by the persona rule before any Member-trust rule can run, so it can never be mislabeled human.

### Figure F3 — Fail-closed resolution and the freshness fence

```mermaid
sequenceDiagram
  participant G as Exec gate
  participant R as Resolver
  participant S as Live directory (read-only)
  participant M as Mirror
  G->>R: resolve(email)
  R->>S: read(addr)
  alt source up
    S-->>R: snapshot
    R->>R: classify
    R->>M: upsert(kind|unknown, as_of=now)
    R-->>G: verdict
  else source down
    R->>M: byEmail(addr)
    alt fresh (age <= maxAge)
      M-->>R: row
      R-->>G: verdict
    else stale / missing
      M-->>R: -
      R-->>G: not-enabled (DENY)
    end
  end
```

The live source is authoritative; the mirror is the hot path and the fallback. A stale mirror row cannot authorize — the freshness fence converts source silence into denial. The upsert writes `unknown` for any absent kind, so the fallback path can never surface a manufactured human verdict.

### Figure F4 — Orthogonal authorities

```mermaid
flowchart LR
  REQ[request] --> A{G2: enabled + human-kind}
  A -- fail --> DA[DENY: identity / disabled / persona-not-permitted]
  A -- pass --> B{G4: capability}
  B -- fail --> DB[DENY: capability-denied]
  B -- pass --> OK[ALLOW]
  classDef g2 fill:#1f4e5f,stroke:#0b2a33,color:#fff;
  classDef g4 fill:#5f3b1f,stroke:#331b0b,color:#fff;
  class A g2
  class B g4
```

The human-kind authority (G2) and the capability authority (G4) are evaluated independently and can disagree in either direction. A persona holding a legitimate capability passes G4 but is denied by G2 as `persona-not-permitted`; a human lacking the capability passes G2 but is denied by G4. Because humanness is not encoded as a capability, it cannot be granted by a permission change.

### Figure F5 — Boot-time arming assertion

```mermaid
stateDiagram-v2
  [*] --> Inert: not fully armed
  [*] --> Armed?: fully armed<br/>(enable+enforce+dir-auth+require-human)
  Armed? --> Refuse: no positive-evidence config
  Armed? --> Enforcing: allowlist OR trust-Member present
  Refuse --> [*]: process exits with foot-gun error
  Inert --> [*]: gates log-only / no-op
  Enforcing --> [*]: persona-not-permitted enforced
```

Enforcement can transition to `Enforcing` only when a positive-evidence source is configured. The `Refuse` transition forecloses both the dead-human-path failure and any temptation to add an allow-by-default fallback. Together the five figures fully specify the mechanism from classification through fail-closed resolution, orthogonal gating, and safe arming.