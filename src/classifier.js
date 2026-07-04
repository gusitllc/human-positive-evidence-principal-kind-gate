// classifier.js
// ─────────────────────────────────────────────────────────────────────────────
// Deny-by-default human classifier (clean-room reference implementation).
//
// 'human' is asserted ONLY on positive evidence. Guest, persona-named, and
// service-pattern principals are excluded FIRST and short-circuit; a human
// verdict issues only from the allowlist branch or the trusted-Member+non-empty-
// employeeType branch; every residual case returns the non-human 'unknown'.
//
// Pure, side-effect-free, dependency-free ESM. No proprietary code, no secrets.
// Empirically-tuned production constants are [WITHHELD — trade secret]; the
// values below are functional illustrative placeholders.

export const KIND = Object.freeze({
  HUMAN: 'human',
  PERSONA: 'persona',
  SERVICE: 'service',
  UNKNOWN: 'unknown', // non-human; the fail-closed default
});

// Illustrative service-account substring patterns. The exact production set is
// [WITHHELD — trade secret]; treat this as an operator-tuned parameter.
export const DEFAULT_SERVICE_PATTERNS = [
  'svc-', 'svc_', 'service-', 'ops-bot', 'automation',
  'daemon', 'system-', 'noreply', 'no-reply', 'bot@',
];

// Persona-account UPN signature: an AI persona holding a first-class directory
// account. Boundary-anchored so a human surname that merely contains 'persona'
// as a substring does not false-match.
const PERSONA_UPN_RE = /(^|[._-])persona([._-]|@)|ai-persona/;

function lc(v) { return String(v ?? '').trim().toLowerCase(); }

/**
 * Classify a directory snapshot into exactly one principal kind — DENY-BY-DEFAULT.
 *
 * @param {object} user   { userPrincipalName?, mail?, userType?, employeeType? }
 * @param {object} config { serviceAccountPatterns?: string[],
 *                          humanUpnAllowlist?: string[],
 *                          trustUserTypeMember?: boolean }  // trust defaults true
 * @returns {string} one of KIND.*
 */
export function classifyPrincipalKind(user = {}, config = {}) {
  const userType = lc(user.userType);
  const upn = lc(user.userPrincipalName || user.mail);
  const servicePatterns = (config.serviceAccountPatterns || DEFAULT_SERVICE_PATTERNS).map(lc);
  const allowlist = (config.humanUpnAllowlist || []).map(lc);
  const trustMember = config.trustUserTypeMember !== false; // default: trust Member

  // ── 1. Negative exclusions FIRST (short-circuit) ──────────────────────────
  // A persona/service can never reach the positive-evidence branches below.
  if (userType === 'guest') return KIND.SERVICE;
  if (PERSONA_UPN_RE.test(upn)) return KIND.PERSONA;
  if (servicePatterns.some((p) => p && upn.includes(p))) return KIND.SERVICE;

  // ── 2. Positive human evidence: explicit human-UPN allowlist ──────────────
  if (allowlist.includes(upn)) return KIND.HUMAN;

  // ── 3. Positive human evidence: trusted Member AND non-empty employeeType ──
  // An explicitly-EMPTY employeeType (a common non-person signature) is NOT
  // sufficient: it withholds the human verdict and falls through to 'unknown'.
  if (userType === 'member' && trustMember) {
    const empType = user.employeeType;
    const presentOrNonEmpty =
      empType === undefined || empType === null || String(empType).trim() !== '';
    if (presentOrNonEmpty) return KIND.HUMAN;
  }

  // ── 4. No positive evidence -> non-human, fail-closed ─────────────────────
  return KIND.UNKNOWN;
}

export function isHuman(kind) { return kind === KIND.HUMAN; }
export function isNonHuman(kind) { return kind !== KIND.HUMAN; }

export default { KIND, DEFAULT_SERVICE_PATTERNS, classifyPrincipalKind, isHuman, isNonHuman };
