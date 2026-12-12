import { and, eq } from 'drizzle-orm';
import { env } from 'cloudflare:workers';
import { getDb } from '@/db';
import { records } from '@/db/schema';
import { ADMIN_KIND } from './admin-privacy';
import { equalHashes, tokenHash } from './admin-pin';
import { parsePinBootstrap } from './admin-bootstrap';
import {
  attemptLogin,
  attemptUnlock,
  changeCredential,
  setupCredential,
  type AuthDb,
  type AuthResult,
  type ChangeResult,
  type UnlockResult,
} from './owner-login';
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_MS,
  SESSION_COOKIE,
  SESSION_MS,
  authStatusForClient,
  clientIpFromHeaders,
  isValidSessionToken,
  ownerConfigFromEnv,
  ownerUser,
  parseCookieToken,
  removeSession,
  sessionActive,
  type AuthStatus,
  type OwnerConfig,
  type OwnerGate,
  type OwnerUser,
} from './owner-auth';

export { ADMIN_COOKIE, ADMIN_SESSION_MS, SESSION_COOKIE, SESSION_MS, clientIpFromHeaders };
export type { AuthResult, ChangeResult, OwnerGate, OwnerUser, UnlockResult };

export function ownerConfig(): OwnerConfig {
  return ownerConfigFromEnv(env as unknown as Record<string, unknown>);
}

function authDb(): AuthDb {
  if (!env.DB) throw new Error('Banco de dados indisponível.');
  return env.DB as unknown as AuthDb;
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
    iterations: bootstrap.iterations,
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

// Primeiro acesso: exige o segredo de bootstrap do ambiente
// (COOPSUN_SETUP_SECRET) além do e-mail do dono — ver owner-login.ts.
export async function setupOwnerPin(
  email: unknown,
  pin: unknown,
  confirmation: unknown,
  setupSecret: unknown,
  ip: string,
): Promise<AuthResult> {
  await initializeOwnerGate();
  return setupCredential(authDb(), ownerConfig(), ADMIN_KIND, {
    email,
    credential: pin,
    confirmation,
    setupSecret,
    expectedSetupSecret: (env as unknown as Record<string, unknown>).COOPSUN_SETUP_SECRET,
    ip,
  });
}

// Login do dono: e-mail + PIN/senha, com reserva atômica de tentativa,
// limite por IP e resposta uniforme em concorrência — ver owner-login.ts.
export async function attemptOwnerLogin(email: unknown, pin: unknown, ip: string): Promise<AuthResult> {
  await initializeOwnerGate();
  return attemptLogin(authDb(), ownerConfig(), ADMIN_KIND, { email, credential: pin, ip });
}

// Desbloqueio interno (apresentação protegida): exige sessão de login ativa
// (conferida na rota) e a credencial; compartilha contador, bloqueio e
// limite por IP com o login.
export async function attemptAdminUnlock(pin: unknown, ip: string): Promise<UnlockResult> {
  await initializeOwnerGate();
  return attemptUnlock(authDb(), ownerConfig(), ADMIN_KIND, { credential: pin, ip });
}

// Troca de credencial pelo dono autenticado: a atual é conferida no mesmo
// bloqueio, a nova já nasce no padrão forte e as outras sessões caem.
export async function changeOwnerPin(
  request: Request,
  currentPin: unknown,
  newPin: unknown,
  confirmation: unknown,
  ip: string,
): Promise<ChangeResult> {
  await initializeOwnerGate();
  const sessionToken = cookieToken(request, SESSION_COOKIE);
  const adminToken = cookieToken(request, ADMIN_COOKIE);
  return changeCredential(authDb(), ownerConfig(), ADMIN_KIND, {
    currentCredential: currentPin,
    newCredential: newPin,
    confirmation,
    ip,
    currentSessionHash: isValidSessionToken(sessionToken) ? await tokenHash(sessionToken) : '',
    currentAdminHash: isValidSessionToken(adminToken) ? await tokenHash(adminToken) : '',
  });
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

// Status interno completo (uso de rotas já autenticadas).
export async function ownerAuthStatus(request: Request): Promise<AuthStatus> {
  const row = await initializeOwnerGate();
  const authenticated = !!(await getSessionUser(request));
  const adminUnlocked = authenticated && (await hasAdminAccess(request));
  return { configured: !!row, authenticated, adminUnlocked, lockedUntil: row?.gate.lockedUntil || 0 };
}

// Status público: sem sessão, não revela configured nem lockedUntil.
export async function publicOwnerAuthStatus(request: Request) {
  return authStatusForClient(await ownerAuthStatus(request));
}
