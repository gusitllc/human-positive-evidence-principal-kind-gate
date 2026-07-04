// example.js
// ─────────────────────────────────────────────────────────────────────────────
// Runnable, offline demonstration of the Human-Positive-Evidence Principal-Kind
// Gate. No network, no database, no credentials. Run:  node example.js
//
// Builds a fake in-memory directory, classifies each principal, runs the
// orthogonal exec gate, then demonstrates: (a) the stale-mirror fail-closed
// fallback, (b) capability/human-kind orthogonality, and (c) the boot-time
// foot-gun assertion refusing to arm without positive-evidence config.

import { classifyPrincipalKind } from './classifier.js';
import {
  createMemoryMirror, resolveDirectoryPrincipal, evaluateExecGate, assertClassifierConfig,
} from './gate.js';

// ── A fake, read-only directory source (injectable stub). ────────────────────
function fakeSource(directory) {
  return {
    async read(addr) {
      const u = directory[addr];
      if (!u) return { exists: false };
      return { exists: true, ...u };
    },
  };
}

// Fields per entry: userPrincipalName, mail, userType, employeeType, enabled, groups.
const DIRECTORY = {
  'dana@example.com':          { userPrincipalName: 'dana@example.com', mail: 'dana@example.com', userType: 'Member', employeeType: 'FTE', enabled: true, groups: ['Engineering'] },
  'owner@example.com':         { userPrincipalName: 'owner@example.com', mail: 'owner@example.com', userType: 'Member', enabled: true, groups: ['Owners'] }, // no employeeType, but allowlisted
  'persona.atlas@example.com': { userPrincipalName: 'persona.atlas@example.com', mail: 'persona.atlas@example.com', userType: 'Member', enabled: true, groups: ['Agents'] },
  'svc-deploy@example.com':    { userPrincipalName: 'svc-deploy@example.com', mail: 'svc-deploy@example.com', userType: 'Member', enabled: true, groups: ['Automation'] },
  'ext.partner@example.com':   { userPrincipalName: 'ext.partner@example.com', mail: 'ext.partner@example.com', userType: 'Guest', enabled: true, groups: [] },
  'robotics@example.com':      { userPrincipalName: 'robotics@example.com', mail: 'robotics@example.com', userType: 'Member', employeeType: '', enabled: true, groups: ['Automation'] }, // explicitly-empty employeeType
  'carol@example.com':         { userPrincipalName: 'carol@example.com', mail: 'carol@example.com', userType: null, enabled: true, groups: [] }, // unknown userType
  'eve@example.com':           { userPrincipalName: 'eve@example.com', mail: 'eve@example.com', userType: 'Member', employeeType: 'FTE', enabled: false, groups: ['Engineering'] }, // disabled human
};

const CONFIG = {
  humanUpnAllowlist: ['owner@example.com'],
  trustUserTypeMember: true,
  directoryMaxAgeSeconds: 90000, // [WITHHELD — trade secret] in production
};

const pad = (s, n) => String(s).padEnd(n);

async function main() {
  const source = fakeSource(DIRECTORY);
  const mirror = createMemoryMirror();
  const now = Date.now();

  console.log('\n=== 1. Classification + orthogonal exec gate (require-human=true) ===\n');
  console.log(pad('sender', 30), pad('kind', 9), pad('enabled', 8), 'gate outcome');
  console.log('-'.repeat(78));

  for (const addr of Object.keys(DIRECTORY)) {
    const resolved = await resolveDirectoryPrincipal({ email: addr, source, mirror, config: CONFIG, now });
    // capabilityAllowed=true for all here, to show the human-kind gate acting alone.
    const gate = evaluateExecGate({ resolved, requireHumanForExec: true, capabilityAllowed: true });
    const outcome = gate.pass ? 'ALLOW' : `DENY ${gate.deny}`;
    console.log(pad(addr, 30), pad(resolved.principalKind ?? '-', 9), pad(String(resolved.enabled), 8), outcome);
  }

  console.log('\n=== 2. Orthogonality: a PERSONA that HOLDS the capability is still denied ===\n');
  const personaResolved = await resolveDirectoryPrincipal({ email: 'persona.atlas@example.com', source, mirror, config: CONFIG, now });
  const personaWithCap = evaluateExecGate({ resolved: personaResolved, requireHumanForExec: true, capabilityAllowed: true });
  console.log('persona + capabilityAllowed=true  ->', personaWithCap.pass ? 'ALLOW' : `DENY ${personaWithCap.deny}`);
  const humanNoCap = evaluateExecGate({ resolved: await resolveDirectoryPrincipal({ email: 'dana@example.com', source, mirror, config: CONFIG, now }), requireHumanForExec: true, capabilityAllowed: false });
  console.log('human   + capabilityAllowed=false ->', humanNoCap.pass ? 'ALLOW' : `DENY ${humanNoCap.deny}`);

  console.log('\n=== 3. Fail-closed: source unreachable, mirror fresh vs stale ===\n');
  const downSource = { async read() { throw new Error('directory unreachable'); } };
  // dana was mirrored above at `now`. Fresh read (same clock):
  const freshR = await resolveDirectoryPrincipal({ email: 'dana@example.com', source: downSource, mirror, config: CONFIG, now });
  console.log('source down, mirror fresh ->', freshR.exists ? `verdict(kind=${freshR.principalKind}, enabled=${freshR.enabled})` : `not-enabled(${freshR.reason})`);
  // Same row, but the clock has advanced well beyond max-age:
  const later = now + (CONFIG.directoryMaxAgeSeconds + 3600) * 1000;
  const staleR = await resolveDirectoryPrincipal({ email: 'dana@example.com', source: downSource, mirror, config: CONFIG, now: later });
  console.log('source down, mirror stale ->', staleR.exists ? 'ALLOW (unexpected!)' : `DENY not-enabled(${staleR.reason})`);

  console.log('\n=== 4. Non-defaulting mirror: an absent kind is stored as unknown, never human ===\n');
  const m2 = createMemoryMirror();
  await m2.upsert('p-1', { upn: 'mystery@example.com', email: 'mystery@example.com', enabled: true /* no principalKind */ }, now);
  console.log('mirror row for a snapshot with no kind ->', m2._dump()[0].principalKind);

  console.log('\n=== 5. Boot-time anti-foot-gun assertion ===\n');
  try {
    assertClassifierConfig({ arming: true, humanUpnAllowlist: [], trustUserTypeMember: false });
    console.log('armed with NO positive evidence -> started (unexpected!)');
  } catch (e) {
    console.log('armed with NO positive evidence -> REFUSED:', e.message);
  }
  const ok = assertClassifierConfig({ arming: true, humanUpnAllowlist: ['owner@example.com'], trustUserTypeMember: false });
  console.log('armed WITH allowlist ->', ok.ok ? 'OK to arm' : 'refused');

  console.log('\nDone.\n');
}

main().catch((e) => { console.error(e); process.exit(1); });
