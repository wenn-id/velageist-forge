import { randomUUID, createHash } from 'node:crypto';
import { kvs } from '@forge/kvs';
import { currentSession } from './readiness.js';

const recentKey = 'velageist-sessions-index';
const legacyKey = (issue) => `velageist-session:${issue}`;
const idsKey = (issue) => `velageist-ids:${issue}`;
const recordKey = (issue, id) => `velageist-worker:${issue}:${id}`;
const validId = (id) => typeof id === 'string' && /^[A-Za-z0-9_.-]{1,96}$/.test(id);
const conflict = (code, error) => ({ ok: false, code, error });

function fingerprintOf(kind, payload) {
  const json = JSON.stringify([kind, payload], (_, value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, value[key]]),
    );
  });
  return createHash('sha256').update(json).digest('hex');
}

function legacy(record) {
  return record.sessionId ? record : { ...record, sessionId: 'legacy', revision: 0 };
}

export async function issueSessions(key) {
  const issue = String(key).trim().toUpperCase();
  const ids = await kvs.get(idsKey(issue));
  if (!ids) {
    const old = await kvs.get(legacyKey(issue));
    if (old) return [currentSession(legacy(old))];
    // A migration may have committed between these two reads.
    if (await kvs.get(idsKey(issue))) return issueSessions(issue);
    return [];
  }
  const rows = await Promise.all(ids.map((id) => kvs.get(recordKey(issue, id))));
  return rows.filter(Boolean).map((row) => currentSession(row));
}

export async function recentSessions() {
  return ((await kvs.get(recentKey)) || []).map((s) => currentSession(legacy(s)));
}

export function sessionView(sessions) {
  return { sessions, activeSession: sessions.length === 1 ? sessions[0] : null };
}

// Serialize one ticket across Forge invocations. The short second lock only
// covers the shared recent-list transaction, never the remote Jira calls.
async function locked(name, run) {
  const key = 'velageist-lock:' + name;
  const owner = randomUUID();
  for (let attempt = 0; ; attempt++) {
    try {
      await kvs.set(key, owner, { keyPolicy: 'FAIL_IF_EXISTS', ttl: { value: 120, unit: 'SECONDS' } });
      break;
    } catch (err) {
      const holder = await kvs.get(key);
      if (holder === owner) break;
      if (attempt >= 6) {
        if (!holder) throw err;
        return conflict('BUSY', 'Another write is running. Retry the same event ID.');
      }
      await new Promise((resolve) => setTimeout(resolve, 20 * 2 ** attempt));
    }
  }
  try {
    return await run();
  } finally {
    if ((await kvs.get(key)) === owner) await kvs.delete(key);
  }
}

function compact(session) {
  const { history, planSummary, ...row } = session;
  return {
    ...row,
    summary: String(row.summary || '').slice(0, 320),
    testResults: String(row.testResults || '').slice(0, 320),
  };
}

async function save(issue, id, rows, session, receipt, fingerprint) {
  return locked('recent', async () => {
    const others = rows.filter((s) => s.sessionId !== id);
    const ids = others.map((s) => s.sessionId);
    const recent = (await recentSessions()).filter((s) => s.issueKey !== issue);
    const tx = kvs.transact();
    // Migrate the old single record in the same commit, including when
    // the first scoped registration creates a sibling instead of editing it.
    const old = others.find((s) => s.sessionId === 'legacy');
    if (old && !(await kvs.get(idsKey(issue)))) tx.set(recordKey(issue, 'legacy'), old);
    if (session) {
      ids.unshift(id);
      tx.set(recordKey(issue, id), session);
    } else {
      tx.delete(recordKey(issue, id));
      tx.set('velageist-cleared:' + issue + ':' + id, true);
    }
    const list = [...(session ? [session] : []), ...others, ...recent]
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
      .slice(0, 50);
    tx.set(idsKey(issue), ids).delete(legacyKey(issue)).set(recentKey, list.map(compact));
    if (receipt)
      tx.set(receipt, { fingerprint, done: true }, undefined, { ttl: { value: 7, unit: 'DAYS' } });
    await tx.execute();
    return { ok: true };
  });
}

export async function mutateSession(kind, payload, apply) {
  const issue = String(payload?.issueKey || payload?.context?.jira?.issueKey || '')
    .trim()
    .toUpperCase();
  if (issue.length > 100 || !/^[A-Z][A-Z0-9_]*-[0-9]+$/.test(issue))
    return conflict('INVALID', 'A Jira issue key is required.');
  const { sessionId, eventId, expectedRevision } = payload;
  const scoped = sessionId !== undefined || eventId !== undefined;
  if (scoped && (!validId(sessionId) || !validId(eventId))) {
    return conflict(
      'INVALID',
      'Provide both sessionId and eventId using 1–96 letters, digits, dots, underscores or hyphens.',
    );
  }
  if (kind === 'clear' && !scoped) return conflict('INVALID', 'Select a session to clear.');
  return locked('issue:' + issue, async () => {
    const rows = await issueSessions(issue);
    if (!scoped && rows.length > 1) {
      return conflict('AMBIGUOUS', 'List sessions and send sessionId, eventId and expectedRevision.');
    }
    const id = sessionId ?? rows[0]?.sessionId ?? 'legacy';
    const existing = rows.find((s) => s.sessionId === id);
    const receipt = scoped ? `velageist-event:${issue}:${id}:${eventId}` : null;
    const fingerprint = receipt ? fingerprintOf(kind, payload) : null;
    if (receipt) {
      const prior = await kvs.get(receipt);
      if (prior) {
        if (prior.fingerprint !== fingerprint)
          return conflict('EVENT_CONFLICT', 'Use a new event ID for changed input.');
        if (!prior.done)
          return conflict(
            'UNCERTAIN',
            'Inspect Jira and reload the session before reconciling this event.',
          );
        return {
          ok: true,
          replayed: true,
          session: existing || null,
          transition: { transitioned: false },
        };
      }
    }
    if (!scoped && existing && id !== 'legacy') {
      return conflict(
        'SESSION_REQUIRED',
        'This worker uses scoped updates. List sessions and include its ID and revision.',
      );
    }
    if (kind === 'register' && existing) {
      if (payload.branchName && payload.branchName !== existing.branchName) {
        return conflict('BRANCH_CONFLICT', 'Choose a new sessionId for a different branch.');
      }
      return { ok: true, replayed: true, session: existing, transition: { transitioned: false } };
    }
    if (scoped && !existing && kind !== 'register') {
      return conflict('NOT_FOUND', 'Register this session first or reload the session list.');
    }
    if (!existing && (await kvs.get('velageist-cleared:' + issue + ':' + id))) {
      return conflict('CLEARED', 'Use a new sessionId after cleanup.');
    }
    if (
      kind !== 'register' &&
      (scoped || expectedRevision !== undefined) &&
      (!existing || String(expectedRevision) !== String(existing.revision))
    ) {
      return conflict('STALE', 'Reload and send the current expectedRevision.');
    }
    if (
      existing &&
      id !== 'legacy' &&
      payload.branchName &&
      payload.branchName !== existing.branchName
    ) {
      return conflict('BRANCH_CONFLICT', 'Register a new session for a different branch.');
    }
    // Reserve before any Jira side effect. An interrupted request cannot
    // safely repeat a transition whose response was lost.
    if (receipt) await kvs.set(receipt, { fingerprint, done: false }, { keyPolicy: 'FAIL_IF_EXISTS' });
    try {
      const result = kind === 'clear' ? { ok: true } : await apply(issue, existing);
      const session = result.session;
      if (session) {
        session.sessionId = id;
        session.revision = (existing?.revision || 0) + 1;
        Object.assign(session.history.at(-1), {
          eventId: eventId || randomUUID(),
          revision: session.revision,
        });
      }
      const saved = await save(issue, id, rows, session, receipt, fingerprint);
      if (!saved.ok) return conflict('UNCERTAIN', 'Check Jira before reconciling this write.');
      return result;
    } catch (error) {
      if (!receipt) throw error;
      return conflict('UNCERTAIN', 'Reload the session and check Jira before reconciling this event.');
    }
  });
}
