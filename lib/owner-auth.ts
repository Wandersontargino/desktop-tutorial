// Autenticação própria do dono (substitui o gateway do ChatGPT Sites).
// Lógica pura e testável: configuração do dono, máquina de estados do login
// (falhas/bloqueio), sessões e classificação de rotas públicas.
// A camada de servidor (banco/cookies) vive em owner-session.ts.

export const SESSION_COOKIE = 'coopsun_session';
export const ADMIN_COOKIE = 'coopsun_admin';
export const SESSION_MS = 12 * 60 * 60 * 1000;
export const ADMIN_SESSION_MS = 10 * 60 * 1000;
export const MAX_PIN_FAILURES = 5;
export const PIN_LOCK_MS = 15 * 60 * 1000;
// Limite por IP somado ao global (achado 1): o mesmo IP que esgota as
// tentativas é recusado antes de tocar o contador global, pelo mesmo prazo
// do bloqueio legítimo (15 min), para não punir o dono além do já previsto.
export const MAX_IP_FAILURES = 5;
export const IP_LOCK_MS = PIN_LOCK_MS;

export type OwnerUser = {
  userId: string;
  email: string;
  displayName: string;
  fullName: string | null;
};

export type OwnerConfig = {
  ownerId: string;
  ownerEmail: string;
};

export type SessionEntry = {
  hash: string;
  expires: number;
  // Quando a sessão nasceu e de qual IP (só o hash) — para a tela de
  // sessões do dono (achado 6). Entradas antigas não têm estes campos.
  createdAt?: number;
  ipHash?: string;
};

// Registro único de acesso do dono (kind 'admin_access'): PIN (salt/hash),
// contador de falhas, bloqueio temporário, sessões de login (12h) e
// desbloqueios internos de apresentação (10 min).
export type OwnerGate = {
  salt: string;
  hash: string;
  // Iterações do PBKDF2 usadas neste hash. Ausente = gate legado (100 mil).
  iterations?: number;
  failures: number;
  // Instante (ms desde a época) da última falha avaliada. O contador só
  // acumula dentro da janela de PIN_LOCK_MS (achado 5): falhas esparsas
  // nunca somam até o bloqueio.
  lastFailureAt?: number;
  lockedUntil: number;
  sessions: SessionEntry[];
  loginSessions?: SessionEntry[];
  bootstrapId?: string;
};

// Tipos de evento de segurança registrados na tabela auth_audit_events
// (achados 5 e 7). O detalhe é sempre genérico: nunca carrega PIN,
// segredo, token ou dado de cliente.
export type AuthAuditKind =
  | 'lockout'
  | 'emergency_unlock'
  | 'bootstrap_recovery'
  | 'bootstrap_recovery_refused'
  | 'pin_change'
  | 'sessions_revoked';
export type AuthAuditEvent = {
  id: string;
  kind: AuthAuditKind;
  detail: string;
  ipHash: string | null;
  createdAt: string;
};

const DEFAULT_OWNER_ID = 'wanderson-targino';
const DEFAULT_OWNER_EMAIL = 'wanderson.targino@gmail.com';

export function ownerConfigFromEnv(env: Record<string, unknown>): OwnerConfig {
  const ownerId = typeof env.COOPSUN_OWNER_ID === 'string' && env.COOPSUN_OWNER_ID.trim()
    ? env.COOPSUN_OWNER_ID.trim()
    : DEFAULT_OWNER_ID;
  const ownerEmail = typeof env.COOPSUN_OWNER_EMAIL === 'string' && env.COOPSUN_OWNER_EMAIL.trim()
    ? env.COOPSUN_OWNER_EMAIL.trim().toLowerCase()
    : DEFAULT_OWNER_EMAIL;
  return { ownerId, ownerEmail };
}

export function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function emailMatchesOwner(email: unknown, config: OwnerConfig): boolean {
  const normalized = normalizeEmail(email);
  return normalized.length > 0 && normalized === config.ownerEmail;
}

export function ownerUser(config: OwnerConfig): OwnerUser {
  return {
    userId: config.ownerId,
    email: config.ownerEmail,
    displayName: 'Wanderson Targino',
    fullName: 'Wanderson Targino',
  };
}

export type LoginOutcome = 'ok' | 'invalid' | 'locked';

// Aplica uma tentativa de PIN ao gate. PIN correto zera as falhas;
// MAX_PIN_FAILURES falhas seguidas bloqueiam por PIN_LOCK_MS, inclusive
// para o PIN correto enquanto o bloqueio vigora.
export function applyPinAttempt(
  gate: OwnerGate,
  pinMatches: boolean,
  now: number,
): { gate: OwnerGate; outcome: LoginOutcome; lockedUntil: number } {
  if (gate.lockedUntil > now) {
    return { gate, outcome: 'locked', lockedUntil: gate.lockedUntil };
  }
  if (pinMatches) {
    return {
      gate: { ...gate, failures: 0, lockedUntil: 0 },
      outcome: 'ok',
      lockedUntil: 0,
    };
  }
  const failures = gate.failures + 1;
  const lockedUntil = failures >= MAX_PIN_FAILURES ? now + PIN_LOCK_MS : 0;
  return {
    gate: { ...gate, failures, lockedUntil },
    outcome: lockedUntil ? 'locked' : 'invalid',
    lockedUntil,
  };
}

export function pruneSessions(sessions: SessionEntry[] | undefined, now: number): SessionEntry[] {
  return (sessions || []).filter((s) => s.expires > now);
}

export function addSession(
  sessions: SessionEntry[] | undefined,
  hashedToken: string,
  expires: number,
  now: number,
): SessionEntry[] {
  return [...pruneSessions(sessions, now).slice(-4), { hash: hashedToken, expires }];
}

export function removeSession(
  sessions: SessionEntry[] | undefined,
  hashedToken: string,
  now: number,
  equal: (a: string, b: string) => boolean,
): SessionEntry[] {
  return pruneSessions(sessions, now).filter((s) => !equal(s.hash, hashedToken));
}

export function sessionActive(
  sessions: SessionEntry[] | undefined,
  hashedToken: string,
  now: number,
  equal: (a: string, b: string) => boolean,
): boolean {
  if (!hashedToken) return false;
  return pruneSessions(sessions, now).some((s) => equal(s.hash, hashedToken));
}

export function parseCookieToken(cookieHeader: string | null, name: string): string {
  if (!cookieHeader) return '';
  const found = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return found ? found.slice(name.length + 1) : '';
}

export function isValidSessionToken(token: string): boolean {
  return /^[a-f0-9]{64}$/.test(token);
}

// Identificador opaco de uma sessão para a tela de sessões (achado 6):
// os 12 primeiros caracteres hex do hash do token. Não é o token e não
// serve como credencial: o servidor só aceita o token inteiro, cujo hash
// ele recalcula e compara.
export function sessionDisplayId(hash: string): string {
  return hash.slice(0, 12);
}

// Rotas acessíveis sem sessão de login: proposta pública por token,
// entrada de leads por token próprio e o fluxo de login — mais o
// desbloqueio de emergência e a recuperação por bootstrap (achados 5 e 7),
// que por definição acontecem sem sessão.
export function isPublicRoute(pathname: string, method: string): boolean {
  if (pathname === '/login') return true;
  // Frente pública (fase 2): home, simulador e cadastro não exigem sessão.
  // A área privada vive em /app e segue exigindo sessão (não está aqui).
  if (pathname === '/' || pathname === '/simulador' || pathname === '/cadastro' || pathname === '/estudo' || pathname === '/noticias' || pathname === '/produtos') return true;
  if (pathname === '/api/auth/login' || pathname === '/api/auth/setup' || pathname === '/api/auth/logout' || pathname === '/api/auth/status') return true;
  if (pathname === '/api/auth/emergency-unlock' || pathname === '/api/auth/recover') return true;
  if (pathname.startsWith('/p/')) return true;
  if (pathname === '/api/leads/intake' && method.toUpperCase() === 'POST') return true;
  if (pathname === '/api/leads/public' && method.toUpperCase() === 'POST') return true;
  return false;
}

export function authorizeRequest(input: { pathname: string; method: string; hasSession: boolean }): { allowed: true } | { allowed: false; status: 401 } {
  if (input.hasSession || isPublicRoute(input.pathname, input.method)) return { allowed: true };
  return { allowed: false, status: 401 };
}

const RESERVED_AUTH_PATHS = new Set(['/login', '/api/auth/login', '/api/auth/setup', '/api/auth/logout', '/api/auth/status']);

export function safeReturnPath(value: string): string {
  if (!value.startsWith('/') || value.startsWith('//')) return '/';
  let url: URL;
  try {
    url = new URL(value, 'https://app.local');
  } catch {
    return '/';
  }
  if (url.origin !== 'https://app.local') return '/';
  if (RESERVED_AUTH_PATHS.has(url.pathname)) return '/';
  return `${url.pathname}${url.search}${url.hash}`;
}

export function loginPath(returnTo = '/app'): string {
  return `/login?return_to=${encodeURIComponent(safeReturnPath(returnTo))}`;
}

// Status de autenticação como pode sair para o cliente: quem não está
// autenticado não aprende se o acesso já foi configurado nem até quando vai
// um bloqueio (achado 2). Autenticado, os campos voltam para a interface.
export type AuthStatus = {
  configured: boolean;
  authenticated: boolean;
  adminUnlocked: boolean;
  lockedUntil: number;
};
export function authStatusForClient(status: AuthStatus): Partial<AuthStatus> & { authenticated: boolean; adminUnlocked: boolean } {
  if (!status.authenticated) return { authenticated: false, adminUnlocked: false };
  return status;
}

// IP do cliente para o limite por IP. Só o cabeçalho que a Cloudflare
// injeta (CF-Connecting-IP) é confiável; X-Forwarded-For é forjável pelo
// cliente e é ignorado de propósito. Sem o cabeçalho, todos caem no balde
// 'desconhecido' (ambiente local/teste), que também tem limite.
export function clientIpFromHeaders(headers: { get(name: string): string | null }): string {
  const ip = (headers.get('cf-connecting-ip') || '').trim();
  return ip.length > 0 && ip.length <= 64 && !/[\s,]/.test(ip) ? ip : 'desconhecido';
}
