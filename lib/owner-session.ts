import { and, eq } from 'drizzle-orm';
import { env } from 'cloudflare:workers';
import { getDb } from '@/db';
import { records } from '@/db/schema';
import { ADMIN_KIND } from './admin-privacy';
import { equalHashes, pinHash, randomToken, tokenHash, validPin } from './admin-pin';
import { parsePinBootstrap } from './admin-bootstrap';
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_MS,
  SESSION_COOKIE,
  SESSION_MS,
  addSession,
  applyPinAttempt,
  emailMatchesOwner,
  isValidSessionToken,
  ownerConfigFromEnv,
  ownerUser,
  parseCookieToken,
  removeSession,
  sessionActive,
  type OwnerConfig,
  type OwnerGate,
  type OwnerUser,
} from './owner-auth';

export { ADMIN_COOKIE, ADMIN_SESSION_MS, SESSION_COOKIE, SESSION_MS };
export type { OwnerGate, OwnerUser };

export function ownerConfig(): OwnerConfig {
  return ownerConfigFromEnv(env as unknown as Record<string, unknown>);
}

type GateRow = { record: typeof records.$inferSelect; gate: OwnerGate };

export async function readGate(): Promise<GateRow | null> {
  const { ownerId } = ownerConfig();
  const [record] = await getDb()
    .select()
    .from(records)
    .where(and(eq(records.ownerId, ownerId), eq(records.kind, ADMIN_KIND)))
    .limit(1);
  return record ? { record, gate: JSON.parse(record.payload) as OwnerGate } : null;
}

export async function writeGate(row: GateRow, gate: OwnerGate): Promise<boolean> {
  const updated = await getDb()
    .update(records)
    .set({ payload: JSON.stringify(gate), revision: row.record.revision + 1, updatedAt: new Date().toISOString() })
    .where(and(eq(records.id, row.record.id), eq(records.revision, row.record.revision)))
    .returning({ id: records.id });
  return updated.length === 1;
}

// Bootstrap opcional: se COOPSUN_ADMIN_PIN_BOOTSTRAP (salt/hash, nunca o PIN)
// estiver configurado para o e-mail do dono, o gate é criado a partir dele.
export async function initializeOwnerGate(): Promise<GateRow | null> {
  const config = ownerConfig();
  const bootstrap = parsePinBootstrap(
    (env as unknown as Record<string, unknown>).COOPSUN_ADMIN_PIN_BOOTSTRAP,
    config.ownerEmail,
  );
  const row = await readGate();
  if (!bootstrap || row?.gate.bootstrapId === bootstrap.id) return row;
  const gate: OwnerGate = {
    salt: bootstrap.salt,
    hash: bootstrap.hash,
    bootstrapId: bootstrap.id,
    failures: 0,
    lockedUntil: 0,
    sessions: [],
    loginSessions: [],
  };
  if (row) {
    if (!(await writeGate(row, gate))) throw new Error('Concurrent PIN configuration');
  } else {
    const now = new Date().toISOString();
    await getDb()
      .insert(records)
      .values({ id: `admin_${config.ownerId}`, ownerId: config.ownerId, kind: ADMIN_KIND, payload: JSON.stringify(gate), revision: 1, createdAt: now, updatedAt: now })
      .onConflictDoNothing();
  }
  return readGate();
}

export function cookieToken(request: Request, name: string): string {
  return parseCookieToken(request.headers.get('cookie'), name);
}

export function sessionCookie(name: string, token: string, maxAgeSeconds: number, request: Request): string {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${name}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSeconds}${secure}`;
}

export type AuthResult =
  | { ok: true; sessionToken: string; adminToken: string }
  | { ok: false; status: number; error: string };

// Primeiro acesso: cria o gate com o PIN escolhido pelo dono e abre a
// sessão de login (12h) e o desbloqueio interno (10 min).
export async function setupOwnerPin(email: unknown, pin: unknown, confirmation: unknown): Promise<AuthResult> {
  const config = ownerConfig();
  if (!emailMatchesOwner(email, config)) {
    return { ok: false, status: 403, error: 'E-mail não autorizado para configurar o acesso.' };
  }
  if (!validPin(pin)) return { ok: false, status: 400, error: 'O PIN deve ter exatamente quatro dígitos.' };
  if (pin !== confirmation) return { ok: false, status: 400, error: 'Os PINs não coincidem.' };
  const existing = await initializeOwnerGate();
  if (existing) return { ok: false, status: 409, error: 'O acesso já foi configurado. Faça login com seu PIN.' };
  const now = Date.now();
  const salt = randomToken();
  const sessionToken = randomToken();
  const adminToken = randomToken();
  const gate: OwnerGate = {
    salt,
    hash: await pinHash(pin, salt),
    failures: 0,
    lockedUntil: 0,
    sessions: [{ hash: await tokenHash(adminToken), expires: now + ADMIN_SESSION_MS }],
    loginSessions: [{ hash: await tokenHash(sessionToken), expires: now + SESSION_MS }],
  };
  const timestamp = new Date().toISOString();
  const inserted = await getDb()
    .insert(records)
    .values({ id: `admin_${config.ownerId}`, ownerId: config.ownerId, kind: ADMIN_KIND, payload: JSON.stringify(gate), revision: 1, createdAt: timestamp, updatedAt: timestamp })
    .onConflictDoNothing()
    .returning({ id: records.id });
  if (!inserted.length) return { ok: false, status: 409, error: 'O acesso foi configurado em outra sessão. Faça login.' };
  return { ok: true, sessionToken, adminToken };
}

// Login do dono: e-mail + PIN. E-mail divergente conta como falha, com
// mensagem genérica, para não revelar qual campo errou.
export async function attemptOwnerLogin(email: unknown, pin: unknown): Promise<AuthResult> {
  const config = ownerConfig();
  if (!validPin(pin)) return { ok: false, status: 400, error: 'O PIN deve ter exatamente quatro dígitos.' };
  const row = await initializeOwnerGate();
  if (!row) return { ok: false, status: 409, error: 'Acesso ainda não configurado. Defina seu PIN no primeiro acesso.' };
  const now = Date.now();
  const pinMatches = emailMatchesOwner(email, config) && equalHashes(await pinHash(pin, row.gate.salt), row.gate.hash);
  const attempt = applyPinAttempt(row.gate, pinMatches, now);
  if (attempt.outcome === 'locked') {
    if (attempt.gate !== row.gate) await writeGate(row, attempt.gate);
    return { ok: false, status: 429, error: 'Após cinco tentativas incorretas, aguarde 15 minutos para tentar novamente.' };
  }
  if (attempt.outcome === 'invalid') {
    await writeGate(row, attempt.gate);
    return { ok: false, status: 403, error: 'E-mail ou PIN incorreto.' };
  }
  const sessionToken = randomToken();
  const adminToken = randomToken();
  const gate: OwnerGate = {
    ...attempt.gate,
    loginSessions: addSession(attempt.gate.loginSessions, await tokenHash(sessionToken), now + SESSION_MS, now),
    sessions: addSession(attempt.gate.sessions, await tokenHash(adminToken), now + ADMIN_SESSION_MS, now),
  };
  if (!(await writeGate(row, gate))) return { ok: false, status: 409, error: 'O acesso foi atualizado. Tente novamente.' };
  return { ok: true, sessionToken, adminToken };
}

export type UnlockResult = { ok: true; adminToken: string } | { ok: false; status: number; error: string };

// Desbloqueio interno (apresentação protegida): exige sessão de login ativa
// e o PIN; compartilha o contador de falhas/bloqueio do login.
export async function attemptAdminUnlock(pin: unknown): Promise<UnlockResult> {
  if (!validPin(pin)) return { ok: false, status: 400, error: 'O PIN deve ter exatamente quatro dígitos.' };
  const row = await initializeOwnerGate();
  if (!row) return { ok: false, status: 400, error: 'Defina o PIN no primeiro acesso.' };
  const now = Date.now();
  const pinMatches = equalHashes(await pinHash(pin, row.gate.salt), row.gate.hash);
  const attempt = applyPinAttempt(row.gate, pinMatches, now);
  if (attempt.outcome === 'locked') {
    if (attempt.gate !== row.gate) await writeGate(row, attempt.gate);
    return { ok: false, status: 429, error: 'Após cinco tentativas incorretas, aguarde 15 minutos para tentar novamente.' };
  }
  if (attempt.outcome === 'invalid') {
    await writeGate(row, attempt.gate);
    return { ok: false, status: 403, error: 'PIN incorreto.' };
  }
  const adminToken = randomToken();
  const gate: OwnerGate = {
    ...attempt.gate,
    sessions: addSession(attempt.gate.sessions, await tokenHash(adminToken), now + ADMIN_SESSION_MS, now),
  };
  if (!(await writeGate(row, gate))) return { ok: false, status: 409, error: 'A proteção foi atualizada. Tente novamente.' };
  return { ok: true, adminToken };
}

export async function getSessionUser(request: Request): Promise<OwnerUser | null> {
  const token = cookieToken(request, SESSION_COOKIE);
  if (!isValidSessionToken(token)) return null;
  const row = await readGate();
  if (!row) return null;
  const active = sessionActive(row.gate.loginSessions, await tokenHash(token), Date.now(), equalHashes);
  return active ? ownerUser(ownerConfig()) : null;
}

export async function hasAdminAccess(request: Request): Promise<boolean> {
  const token = cookieToken(request, ADMIN_COOKIE);
  if (!isValidSessionToken(token)) return false;
  const row = await readGate();
  if (!row) return false;
  return sessionActive(row.gate.sessions, await tokenHash(token), Date.now(), equalHashes);
}

// Encerra apenas o desbloqueio interno (modo apresentação protegido).
export async function lockAdminSession(request: Request): Promise<boolean> {
  const row = await readGate();
  if (!row) return true;
  const now = Date.now();
  const hashed = await tokenHash(cookieToken(request, ADMIN_COOKIE));
  return writeGate(row, { ...row.gate, sessions: removeSession(row.gate.sessions, hashed, now, equalHashes) });
}

// Encerra a sessão de login e o desbloqueio interno deste navegador.
export async function endOwnerSession(request: Request): Promise<boolean> {
  const row = await readGate();
  if (!row) return true;
  const now = Date.now();
  const sessionHash = await tokenHash(cookieToken(request, SESSION_COOKIE));
  const adminHash = await tokenHash(cookieToken(request, ADMIN_COOKIE));
  return writeGate(row, {
    ...row.gate,
    loginSessions: removeSession(row.gate.loginSessions, sessionHash, now, equalHashes),
    sessions: removeSession(row.gate.sessions, adminHash, now, equalHashes),
  });
}

export async function ownerAuthStatus(request: Request): Promise<{ configured: boolean; authenticated: boolean; adminUnlocked: boolean; lockedUntil: number }> {
  const row = await initializeOwnerGate();
  const authenticated = !!(await getSessionUser(request));
  const adminUnlocked = authenticated && (await hasAdminAccess(request));
  return { configured: !!row, authenticated, adminUnlocked, lockedUntil: row?.gate.lockedUntil || 0 };
}
