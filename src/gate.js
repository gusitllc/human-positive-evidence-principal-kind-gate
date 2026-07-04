// gate.js
// ─────────────────────────────────────────────────────────────────────────────
// Fail-closed resolver, non-defaulting mirror, orthogonal exec gate, and the
// boot-time anti-foot-gun assertion (clean-room reference implementation).
//
// Every I/O boundary — the directory source and the mirror — is INJECTED, so
// this runs fully offline in tests and against real adapters in production by
// swapping the injected object. Dependency-free ESM. No proprietary code, no
// credentials. The directory source is READ-ONLY: the gate never writes to it.

import { classifyPrincipalKind, KIND } from './classifier.js';

function lc(v) { return String(v ?? '').trim().toLowerCase(); }

/**
 * Normalize an email to a single lowercased addr-spec, or '' when malformed /
 * ambiguous. A '' result fails closed upstream (never authorizes).
 */
export function normalizeEmail(email) {
  const raw = String(email || '').trim().toLowerCase();
  const parts = raw.split('@');
  if (parts.length !== 2 || !parts[0] || !parts[1] || /[\s<>,;]/.test(raw)) return '';
  return raw;
}

/**
 * In-memory stand-in for the DB-backed mirror (see schema.sql). Injectable.
 * The mirror NEVER defaults an absent kind to 'human': a missing kind is stored
 * and read as 'unknown' (non-human, fail-closed).
 */
export function createMemoryMirror() {
  const rows = new Map(); // principalId -> row
  return {
    async upsert(principalId, snap, now = Date.now()) {
      rows.set(principalId, {
        principalId,
        upn: snap.upn || null,
        email: snap.email || null,
        enabled: snap.enabled === true,
        principalKind: snap.principalKind || KIND.UNKNOWN, // never default-human
        groups: snap.groups || [],
        source: snap.source || 'directory',
        asOf: now,
      });
    },
    async byEmail(addr) {
      for (const row of rows.values()) {
        if (lc(row.email) === addr || lc(row.upn) === addr) return row;
      }
      return null;
    },
    _dump() { return [...rows.values()]; }, // test helper
  };
}

function notEnabled(reason, extra = {}) {
  return {
    exists: false, enabled: false, principalId: null, principalKind: null,
    groups: [], reason, stale: reason === 'stale', ...extra,
  };
}

function verdict(principalId, snap, stale, asOf) {
  return {
    exists: true,
    enabled: snap.enabled === true,
    principalId,
    principalKind: snap.principalKind || KIND.UNKNOWN, // never default-human
    groups: snap.groups || [],
    source: snap.source || 'directory',
    asOf,
    stale,
  };
}

/**
 * Resolve a directory principal for an email — FAIL-CLOSED on every path.
 * Live source is primary (refreshing the mirror); on source failure, only a
 * FRESH mirror row may authorize — a stale row fails closed.
 *
 * @param {object} args
 *   - email    {string}
 *   - principalId {string?} platform principal id (defaults to upn/addr)
 *   - source   {object}  read-only adapter: async read(addr) -> snapshot|{exists:false}
 *   - mirror   {object}  createMemoryMirror() or a DB-backed equivalent
 *   - config   {object}  classifier config + { directoryMaxAgeSeconds }
 *   - now      {number}  injectable clock (ms) for tests
 */
export async function resolveDirectoryPrincipal(args = {}) {
  const { email, principalId = null, source, mirror, config = {}, now = Date.now() } = args;
  const addr = normalizeEmail(email);
  if (!addr) return notEnabled('ambiguous');

  // 1. Live source read (primary). Classify + refresh the mirror on success.
  try {
    const snap = await source.read(addr);
    if (!snap || snap.exists !== true) return notEnabled('unknown', { email: addr });
    const kind = classifyPrincipalKind(snap, config);
    const enriched = {
      upn: snap.upn || snap.userPrincipalName || addr,
      email: snap.mail || snap.email || addr,
      enabled: snap.enabled === true,
      principalKind: kind,
      groups: snap.groups || [],
      source: snap.source || 'directory',
    };
    const pid = principalId || enriched.upn || addr;
    try { await mirror.upsert(pid, enriched, now); } catch { /* mirror best-effort */ }
    return verdict(pid, enriched, false, now);
  } catch {
    // fall through to the mirror (source unreachable)
  }

  // 2. Mirror fallback — only a FRESH row may authorize; stale => fail closed.
  const row = await mirror.byEmail(addr);
  if (!row) return notEnabled('unknown', { email: addr });
  const maxAgeS = Number(config.directoryMaxAgeSeconds ?? 90000); // [WITHHELD — trade secret]
  const ageS = (now - row.asOf) / 1000;
  const fresh = maxAgeS === 0 || ageS <= maxAgeS;
  if (!fresh) return notEnabled('stale', { email: addr, asOf: row.asOf });
  return verdict(row.principalId, row, false, row.asOf);
}

/**
 * Orthogonal execution gate. The human-kind authority (G2) and the capability
 * authority (G4) are evaluated INDEPENDENTLY. A persona holding the capability is
 * still denied 'persona-not-permitted'; a human lacking it is denied
 * 'capability-denied'. 'capabilityAllowed' is supplied by the platform's
 * existing RBAC check and is deliberately kept separate from principal kind.
 *
 * @returns {{pass, gate, deny, reason?, kind?}}
 */
export function evaluateExecGate(args = {}) {
  const { resolved, requireHumanForExec = true, capabilityAllowed } = args;

  // G2 — identity + enabled + human-kind
  if (!resolved || resolved.exists !== true) {
    return deny('g2', resolved && resolved.stale ? 'identity-stale' : 'identity-unknown');
  }
  if (resolved.enabled !== true) return deny('g2', 'account-disabled');
  if (requireHumanForExec && resolved.principalKind !== KIND.HUMAN) {
    return deny('g2', 'persona-not-permitted', { kind: resolved.principalKind });
  }

  // G4 — capability (orthogonal authority)
  if (capabilityAllowed === false) return deny('g4', 'capability-denied');

  return { pass: true, gate: null, deny: null };
}

function deny(gate, reason, extra = {}) {
  return { pass: false, gate, deny: `${gate}:${reason}`, reason, ...extra };
}

/**
 * Boot-time anti-foot-gun assertion. When enforcement is ARMED, refuse to start
 * unless a positive-evidence source exists (a non-empty human-UPN allowlist OR
 * trust-Member enabled). Prevents BOTH a dead human-only path AND any silent
 * allow-by-default fallback at request time. Throws when armed without evidence.
 *
 * @param {object} args { arming:boolean, humanUpnAllowlist?:string[], trustUserTypeMember?:boolean }
 * @returns {{ok, problems:string[]}}
 */
export function assertClassifierConfig(args = {}) {
  const { arming, humanUpnAllowlist = [], trustUserTypeMember = true } = args;
  if (!arming) return { ok: true, problems: [] };
  const hasEvidence = (humanUpnAllowlist && humanUpnAllowlist.length > 0) || trustUserTypeMember === true;
  if (hasEvidence) return { ok: true, problems: [] };
  const problem =
    'directory enforce armed but the human classifier has no positive-evidence '
    + 'config — set a human-UPN allowlist or enable trust-userType-Member';
  throw new Error(`refuse to arm — classifier foot-gun: ${problem}`);
}

export default {
  normalizeEmail, createMemoryMirror, resolveDirectoryPrincipal,
  evaluateExecGate, assertClassifierConfig,
};
