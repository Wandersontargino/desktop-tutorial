// Núcleo testável da autenticação do dono (sem cloudflare:workers): login,
// desbloqueio interno, primeiro acesso e troca de credencial sobre um banco
// com a interface prepare/bind do D1. A camada de cookies/ambiente vive em
// owner-session.ts.
//
// Correção do achado 1 (auditoria 2026-12-12): a tentativa é RESERVADA com
// um único UPDATE atômico que incrementa o contador e devolve o novo valor
// ANTES de conferir o PIN. Só as primeiras MAX_PIN_FAILURES reservas são
// avaliadas; as excedentes (inclusive com o PIN certo) recebem o mesmo 429,
// sem oráculo. Nenhuma escrita do contador é ignorada: erro de banco sobe e
// a rota responde 503 genérico. O limite por IP (tabela auth_ip_attempts,
// migration 0004) é conferido antes e recusado sem tocar o contador global.
// A reserva do IP conta em qualquer estado (sem gate, com gate, durante o
// bloqueio global) e nunca é devolvida sem prova do segredo de bootstrap:
// o mesmo IP recebe 429 após o limite sempre, sem oráculo de estado e sem
// escrita depois do bloqueio do IP.
import {
  LEGACY_PIN_ITERATIONS,
  NEW_CREDENTIAL_MESSAGE,
  PIN_ITERATIONS,
  equalHashes,
  pinHash,
  randomToken,
  secretMatches,
  tokenHash,
  validCredential,
  validNewCredential,
} from './admin-pin.ts';
import type { PinBootstrap } from './admin-bootstrap.ts';
import {
  ADMIN_SESSION_MS,
  IP_LOCK_MS,
  MAX_IP_FAILURES,
  MAX_PIN_FAILURES,
  PIN_LOCK_MS,
  SESSION_MS,
  emailMatchesOwner,
  pruneSessions,
  sessionDisplayId,
  type AuthAuditKind,
  type OwnerConfig,
  type OwnerGate,
} from './owner-auth.ts';

export type AuthStatement = {
  bind(...values: unknown[]): {
    first<T>(): Promise<T | null>;
    all<T>(): Promise<{ results: T[] }>;
    run(): Promise<unknown>;
  };
};
export type AuthDb = { prepare(sql: string): AuthStatement };

export type AuthResult =
  | { ok: true; sessionToken: string; adminToken: string }
  | { ok: false; status: number; error: string };
export type UnlockResult = { ok: true; adminToken: string } | { ok: false; status: number; error: string };
export type ChangeResult = { ok: true } | { ok: false; status: number; error: string };

const LOCKED_MESSAGE = 'Após cinco tentativas incorretas, aguarde 15 minutos para tentar novamente.';
const INVALID_LOGIN_MESSAGE = 'E-mail ou PIN/senha incorreto.';
const INVALID_PIN_MESSAGE = 'PIN/senha incorreto.';
const gateIdFor = (config: OwnerConfig) => `admin_${config.ownerId}`;

// Auditoria de segurança (achados 5 e 7): eventos do acesso do dono na
// tabela auth_audit_events (migration 0005), com retenção de 90 dias.
// Melhor esforço de propósito: se o registro falhar (tabela ausente num
// banco antigo, por exemplo), a autenticação continua — nunca se tranca o
// dono fora por causa do log.
const AUTH_AUDIT_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
export async function logAuthEvent(
  db: AuthDb,
  config: OwnerConfig,
  kind: AuthAuditKind,
  detail: string,
  ipHash: string | null,
  now: number,
): Promise<void> {
  try {
    await db
      .prepare(
        'INSERT INTO auth_audit_events (id, owner_id, kind, detail, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(randomToken(), config.ownerId, kind, detail, ipHash, new Date(now).toISOString())
      .run();
    await db
      .prepare('DELETE FROM auth_audit_events WHERE owner_id = ? AND created_at <= ?')
      .bind(config.ownerId, new Date(now - AUTH_AUDIT_RETENTION_MS).toISOString())
      .run();
  } catch {
    // Auditoria é registro, não porta: falhar aqui não muda a resposta.
  }
}

export async function ipHash(ip: string): Promise<string> {
  // Só o hash do IP é gravado (com domínio próprio), nunca o IP em claro.
  return tokenHash(`coopsun-auth-ip:${ip || 'desconhecido'}`);
}

type IpRow = { failures: number; locked_until: number };

// Reserva atômica no contador do IP. Devolve se ESTA tentativa pode ser
// avaliada e em qual contagem ela caiu: reservas até o limite podem; acima
// dele (ou durante o bloqueio do IP) não podem, e o prazo do bloqueio não
// é renovado por insistência. IP já bloqueado é recusado só com leitura,
// sem escrita nenhuma: insistir depois do bloqueio não gera flood de
// escritas no D1 (ressalva da revisão de 2026-12-12). A leitura é só o
// caminho rápido — quem decide sob concorrência continua sendo o UPSERT
// atômico abaixo.
async function reserveIpAttempt(
  db: AuthDb,
  hashedIp: string,
  now: number,
): Promise<{ allowed: boolean; failures: number }> {
  const existing = await db
    .prepare('SELECT failures, locked_until FROM auth_ip_attempts WHERE ip_hash = ?')
    .bind(hashedIp)
    .first<IpRow>();
  if (existing && existing.locked_until > now) {
    return { allowed: false, failures: existing.failures };
  }
  if (!existing) {
    // Expurgo oportunista ao estrear um IP: linhas paradas há mais de 24h
    // não servem mais. Fora da estreia, nenhuma escrita extra por tentativa.
    await db
      .prepare('DELETE FROM auth_ip_attempts WHERE updated_at <= ?')
      .bind(now - 24 * 60 * 60 * 1000)
      .run();
  }
  const row = await db
    .prepare(
      `INSERT INTO auth_ip_attempts (ip_hash, failures, window_start, locked_until, updated_at)
       VALUES (?, 1, ?, CASE WHEN 1 >= ? THEN ? ELSE 0 END, ?)
       ON CONFLICT(ip_hash) DO UPDATE SET
         failures = CASE
           WHEN auth_ip_attempts.locked_until > ? THEN MIN(auth_ip_attempts.failures + 1, 1000)
           WHEN auth_ip_attempts.locked_until > 0 THEN 1
           WHEN auth_ip_attempts.window_start <= ? THEN 1
           ELSE auth_ip_attempts.failures + 1 END,
         window_start = CASE
           WHEN auth_ip_attempts.locked_until > ? THEN auth_ip_attempts.window_start
           WHEN auth_ip_attempts.locked_until > 0 THEN ?
           WHEN auth_ip_attempts.window_start <= ? THEN ?
           ELSE auth_ip_attempts.window_start END,
         locked_until = CASE
           WHEN auth_ip_attempts.locked_until > ? THEN auth_ip_attempts.locked_until
           WHEN (CASE WHEN auth_ip_attempts.locked_until > 0 THEN 1
                      WHEN auth_ip_attempts.window_start <= ? THEN 1
                      ELSE auth_ip_attempts.failures + 1 END) >= ? THEN ?
           ELSE 0 END,
         updated_at = ?
       RETURNING failures, locked_until`,
    )
    .bind(
      hashedIp, now, MAX_IP_FAILURES, now + IP_LOCK_MS, now,
      now, now - IP_LOCK_MS,
      now, now, now - IP_LOCK_MS, now,
      now, now - IP_LOCK_MS, MAX_IP_FAILURES, now + IP_LOCK_MS,
      now,
    )
    .first<IpRow>();
  if (!row) throw new Error('Falha ao registrar tentativa de acesso.');
  return { allowed: row.failures <= MAX_IP_FAILURES, failures: row.failures };
}

// Devolve a reserva do IP só no primeiro acesso, depois que o segredo de
// bootstrap e o e-mail do dono já foram provados e a recusa é de validação
// (credencial fraca, confirmação, já configurado): quem provou o segredo
// não pode ficar trancado por corrigir um erro de digitação. Sem essa
// prova — e em todo o login/desbloqueio/troca — a reserva NUNCA é
// devolvida: sem gate ou durante o bloqueio global, as tentativas contam
// no limite do IP igual às avaliadas, senão o limite nunca morde nesses
// estados, o padrão de respostas revela se o acesso está configurado e a
// insistência vira flood de requisições/escritas (ressalva 2026-12-12).
async function releaseIpAttempt(db: AuthDb, hashedIp: string, now: number): Promise<void> {
  await db
    .prepare(
      `UPDATE auth_ip_attempts
       SET failures = MAX(failures - 1, 0),
           locked_until = CASE WHEN failures - 1 < ? THEN 0 ELSE locked_until END,
           updated_at = ?
       WHERE ip_hash = ?`,
    )
    .bind(MAX_IP_FAILURES, now, hashedIp)
    .run();
  await db
    .prepare('DELETE FROM auth_ip_attempts WHERE ip_hash = ? AND failures = 0')
    .bind(hashedIp)
    .run();
}

async function resetIpAttempt(db: AuthDb, hashedIp: string): Promise<void> {
  await db.prepare('DELETE FROM auth_ip_attempts WHERE ip_hash = ?').bind(hashedIp).run();
}

export async function readGateRow(
  db: AuthDb,
  config: OwnerConfig,
  kind: string,
): Promise<{ payload: string; revision: number; gate: OwnerGate } | null> {
  const row = await db
    .prepare('SELECT payload, revision FROM solar_records WHERE id = ? AND owner_id = ? AND kind = ?')
    .bind(gateIdFor(config), config.ownerId, kind)
    .first<{ payload: string; revision: number }>();
  return row ? { ...row, gate: JSON.parse(row.payload) as OwnerGate } : null;
}

// Reserva atômica no contador global: um UPDATE soma e devolve o gate já
// incrementado. Bloqueio expirado zera a contagem nesta mesma escrita, e
// falhas fora da janela de PIN_LOCK_MS também não acumulam (achado 5):
// 1 falha a cada 15 min nunca soma até o bloqueio; só 5 falhas dentro da
// mesma janela de 15 min bloqueiam. Sem linha de volta = bloqueio vigente
// ou gate inexistente (quem chama lê para distinguir, sem avaliar o PIN).
// Sem lastFailureAt registrado (gate legado), a janela não se aplica: a
// contagem segue somando e a primeira falha após a correção já grava o
// instante, de modo que a janela passa a valer em seguida.
async function reserveGateAttempt(
  db: AuthDb,
  config: OwnerConfig,
  kind: string,
  now: number,
): Promise<OwnerGate | null> {
  const row = await db
    .prepare(
      `UPDATE solar_records
       SET payload = json_set(payload,
             '$.failures', CASE WHEN COALESCE(json_extract(payload, '$.lockedUntil'), 0) > 0
                                THEN 1
                                WHEN COALESCE(json_extract(payload, '$.lastFailureAt'), 0) > 0
                                 AND COALESCE(json_extract(payload, '$.lastFailureAt'), 0) <= ?
                                THEN 1
                                ELSE COALESCE(json_extract(payload, '$.failures'), 0) + 1 END,
             '$.lockedUntil', 0,
             '$.lastFailureAt', ?),
           revision = revision + 1,
           updated_at = ?
       WHERE id = ? AND owner_id = ? AND kind = ?
         AND COALESCE(json_extract(payload, '$.lockedUntil'), 0) <= ?
       RETURNING payload`,
    )
    .bind(now - PIN_LOCK_MS, now, new Date(now).toISOString(), gateIdFor(config), config.ownerId, kind, now)
    .first<{ payload: string }>();
  return row ? (JSON.parse(row.payload) as OwnerGate) : null;
}

// Depois de uma falha avaliada (ou de reserva excedente), grava o bloqueio
// se o contador atingiu o limite. Escrita atômica e conferida: sem linha,
// lança — nunca segue como se tivesse gravado. Quando o bloqueio é
// gravado agora (achado 5), registra o evento na auditoria para o dono ver
// em Configurações: o bloqueio é o sinal de que alguém tenta entrar.
async function markGateLocked(
  db: AuthDb,
  config: OwnerConfig,
  kind: string,
  now: number,
  ipHash: string | null = null,
): Promise<OwnerGate> {
  const row = await db
    .prepare(
      `UPDATE solar_records
       SET payload = json_set(payload, '$.lockedUntil',
             CASE WHEN COALESCE(json_extract(payload, '$.failures'), 0) >= ?
                   AND COALESCE(json_extract(payload, '$.lockedUntil'), 0) <= ?
                  THEN ?
                  ELSE COALESCE(json_extract(payload, '$.lockedUntil'), 0) END),
           revision = revision + 1,
           updated_at = ?
       WHERE id = ? AND owner_id = ? AND kind = ?
       RETURNING payload`,
    )
    .bind(MAX_PIN_FAILURES, now, now + PIN_LOCK_MS, new Date(now).toISOString(), gateIdFor(config), config.ownerId, kind)
    .first<{ payload: string }>();
  if (!row) throw new Error('Falha ao registrar bloqueio de acesso.');
  const gate = JSON.parse(row.payload) as OwnerGate;
  if (gate.lockedUntil === now + PIN_LOCK_MS) {
    await logAuthEvent(db, config, 'lockout', 'Acesso bloqueado por 15 minutos após 5 tentativas incorretas.', ipHash, now);
  }
  return gate;
}

// Sucesso: zera contador/bloqueio e anexa as sessões no mesmo UPDATE
// atômico, sem sobrescrever escritas concorrentes. O teto de 8 entradas por
// lista evita crescimento sem fim do payload (sessões vencidas caem juntas).
// Cada sessão guarda quando nasceu e de qual IP (só o hash), para a tela de
// sessões do dono (achado 6). Se a credencial trocou entre a conferência e
// esta escrita, nenhuma linha volta e quem chama responde genérico — sessão
// de PIN antigo não nasce.
async function completeSuccess(
  db: AuthDb,
  config: OwnerConfig,
  kind: string,
  now: number,
  verifiedHash: string,
  adminSessionHash: string,
  loginSessionHash: string | null,
  sessionMeta: { createdAt: number; ipHash: string },
): Promise<boolean> {
  const append = (path: string) =>
    `CASE WHEN COALESCE(json_array_length(json_extract(payload, '${path}')), 0) >= 8
          THEN json_array(json_object('hash', ?, 'expires', ?, 'createdAt', ?, 'ipHash', ?))
          ELSE json_insert(COALESCE(json_extract(payload, '${path}'), json('[]')), '$[#]',
                           json_object('hash', ?, 'expires', ?, 'createdAt', ?, 'ipHash', ?)) END`;
  const sets = [`'$.failures', 0`, `'$.lockedUntil', 0`, `'$.lastFailureAt', 0`, `'$.sessions', ${append('$.sessions')}`];
  const values: unknown[] = [
    adminSessionHash, now + ADMIN_SESSION_MS, sessionMeta.createdAt, sessionMeta.ipHash,
    adminSessionHash, now + ADMIN_SESSION_MS, sessionMeta.createdAt, sessionMeta.ipHash,
  ];
  if (loginSessionHash) {
    sets.push(`'$.loginSessions', ${append('$.loginSessions')}`);
    values.push(
      loginSessionHash, now + SESSION_MS, sessionMeta.createdAt, sessionMeta.ipHash,
      loginSessionHash, now + SESSION_MS, sessionMeta.createdAt, sessionMeta.ipHash,
    );
  }
  const row = await db
    .prepare(
      `UPDATE solar_records
       SET payload = json_set(payload, ${sets.join(', ')}),
           revision = revision + 1,
           updated_at = ?
       WHERE id = ? AND owner_id = ? AND kind = ?
         AND json_extract(payload, '$.hash') = ?
       RETURNING payload`,
    )
    .bind(...values, new Date(now).toISOString(), gateIdFor(config), config.ownerId, kind, verifiedHash)
    .first<{ payload: string }>();
  return !!row;
}

type AttemptOutcome =
  | { outcome: 'ok'; gate: OwnerGate }
  | { outcome: 'invalid' | 'locked' | 'not-configured' };

// Fluxo comum de conferir a credencial com reserva atômica (global + IP).
// 'ok' significa credencial conferida; quem chama conclui (sessões/troca)
// ainda dentro do mesmo pedido. E-mail divergente não toca o contador
// global (achado 5): conta só no limite do IP e recebe a mesma resposta
// genérica, com o mesmo custo de hash — errar o e-mail não tranca o dono.
async function verifyCredential(
  db: AuthDb,
  config: OwnerConfig,
  kind: string,
  input: { emailOk: boolean; credential: unknown; ip: string; now: number },
): Promise<AttemptOutcome> {
  const hashedIp = await ipHash(input.ip);
  const ip = await reserveIpAttempt(db, hashedIp, input.now);
  if (!ip.allowed) return { outcome: 'locked' };
  const existing = await readGateRow(db, config, kind);
  if (!existing) {
    // Sem gate, a resposta imita a de PIN errado com gate: 403 nas
    // primeiras tentativas — com o mesmo custo de hash, para o tempo não
    // entregar o estado — e 429 ao atingir o limite do IP, igual à 5ª
    // falha avaliada. Depois do limite, o caminho rápido do IP responde
    // 429 sem escrita, com ou sem gate.
    await pinHash(input.credential as string, 'coopsun-acesso-nao-configurado', PIN_ITERATIONS);
    return { outcome: ip.failures >= MAX_IP_FAILURES ? 'locked' : 'not-configured' };
  }
  if (!input.emailOk) {
    await pinHash(input.credential as string, existing.gate.salt, existing.gate.iterations ?? LEGACY_PIN_ITERATIONS);
    return { outcome: 'invalid' };
  }
  const gate = await reserveGateAttempt(db, config, kind, input.now);
  if (!gate) return { outcome: 'locked' }; // bloqueio global vigente
  if (gate.failures > MAX_PIN_FAILURES) {
    // Reserva excedente de lote paralelo: não avalia o PIN (nem o certo) e
    // garante o bloqueio gravado. Resposta idêntica para certo e errado.
    await markGateLocked(db, config, kind, input.now, hashedIp);
    return { outcome: 'locked' };
  }
  const iterations = gate.iterations ?? LEGACY_PIN_ITERATIONS;
  const candidate = await pinHash(input.credential as string, gate.salt, iterations);
  if (equalHashes(candidate, gate.hash)) return { outcome: 'ok', gate };
  const after = await markGateLocked(db, config, kind, input.now, hashedIp);
  return { outcome: after.lockedUntil > input.now ? 'locked' : 'invalid' };
}

export async function attemptLogin(
  db: AuthDb,
  config: OwnerConfig,
  kind: string,
  input: { email: unknown; credential: unknown; ip: string; now?: number },
): Promise<AuthResult> {
  if (!validCredential(input.credential)) {
    return { ok: false, status: 400, error: 'Informe seu PIN ou senha.' };
  }
  const now = input.now ?? Date.now();
  const result = await verifyCredential(db, config, kind, {
    emailOk: emailMatchesOwner(input.email, config),
    credential: input.credential,
    ip: input.ip,
    now,
  });
  if (result.outcome === 'locked') return { ok: false, status: 429, error: LOCKED_MESSAGE };
  if (result.outcome !== 'ok') return { ok: false, status: 403, error: INVALID_LOGIN_MESSAGE };
  const sessionToken = randomToken();
  const adminToken = randomToken();
  const done = await completeSuccess(
    db, config, kind, now, result.gate.hash,
    await tokenHash(adminToken), await tokenHash(sessionToken),
    { createdAt: now, ipHash: await ipHash(input.ip) },
  );
  if (!done) return { ok: false, status: 403, error: INVALID_LOGIN_MESSAGE };
  // A sessão já nasceu neste ponto. A limpeza da reserva do IP é melhor
  // esforço, como na troca de PIN: se o DELETE falhar (banco indisponível
  // no instante), a reserva expira sozinha e o login NÃO pode ser relatado
  // como falha — antes desta correção, um erro aqui virava 503 genérico
  // com a sessão já criada.
  try {
    await resetIpAttempt(db, await ipHash(input.ip));
  } catch {
    // Limpeza é registro, não porta: falhar aqui não muda a resposta.
  }
  return { ok: true, sessionToken, adminToken };
}

export async function attemptUnlock(
  db: AuthDb,
  config: OwnerConfig,
  kind: string,
  input: { credential: unknown; ip: string; now?: number },
): Promise<UnlockResult> {
  if (!validCredential(input.credential)) {
    return { ok: false, status: 400, error: 'Informe seu PIN ou senha.' };
  }
  const now = input.now ?? Date.now();
  const result = await verifyCredential(db, config, kind, {
    emailOk: true,
    credential: input.credential,
    ip: input.ip,
    now,
  });
  if (result.outcome === 'locked') return { ok: false, status: 429, error: LOCKED_MESSAGE };
  if (result.outcome !== 'ok') return { ok: false, status: 403, error: INVALID_PIN_MESSAGE };
  const adminToken = randomToken();
  const done = await completeSuccess(
    db, config, kind, now, result.gate.hash, await tokenHash(adminToken), null,
    { createdAt: now, ipHash: await ipHash(input.ip) },
  );
  if (!done) return { ok: false, status: 403, error: INVALID_PIN_MESSAGE };
  // O desbloqueio já nasceu neste ponto. A limpeza da reserva do IP é
  // melhor esforço, como na troca de PIN: se o DELETE falhar (banco
  // indisponível no instante), a reserva expira sozinha e o desbloqueio
  // NÃO pode ser relatado como falha — antes desta correção, um erro aqui
  // virava 503 genérico com a sessão já criada.
  try {
    await resetIpAttempt(db, await ipHash(input.ip));
  } catch {
    // Limpeza é registro, não porta: falhar aqui não muda a resposta.
  }
  return { ok: true, adminToken };
}

// Troca de credencial (achado 3): exige a atual (conta no mesmo bloqueio) e
// a nova já no padrão forte. Ao trocar, outras sessões são revogadas; a
// sessão e o desbloqueio atuais (hashes informados) continuam valendo.
export async function changeCredential(
  db: AuthDb,
  config: OwnerConfig,
  kind: string,
  input: {
    currentCredential: unknown;
    newCredential: unknown;
    confirmation: unknown;
    ip: string;
    currentSessionHash: string;
    currentAdminHash: string;
    now?: number;
  },
): Promise<ChangeResult> {
  if (!validCredential(input.currentCredential)) {
    return { ok: false, status: 400, error: 'Informe seu PIN ou senha atual.' };
  }
  if (!validNewCredential(input.newCredential)) {
    return { ok: false, status: 400, error: NEW_CREDENTIAL_MESSAGE };
  }
  if (input.newCredential !== input.confirmation) {
    return { ok: false, status: 400, error: 'A confirmação não coincide com a nova credencial.' };
  }
  const now = input.now ?? Date.now();
  const result = await verifyCredential(db, config, kind, {
    emailOk: true,
    credential: input.currentCredential,
    ip: input.ip,
    now,
  });
  if (result.outcome === 'locked') return { ok: false, status: 429, error: LOCKED_MESSAGE };
  if (result.outcome !== 'ok') return { ok: false, status: 403, error: INVALID_PIN_MESSAGE };
  const salt = randomToken();
  const hash = await pinHash(input.newCredential, salt, PIN_ITERATIONS);
  const hashedIp = await ipHash(input.ip);
  const keep = (hashValue: string, ttl: number) =>
    hashValue ? JSON.stringify([{ hash: hashValue, expires: now + ttl, createdAt: now, ipHash: hashedIp }]) : '[]';
  const row = await db
    .prepare(
      `UPDATE solar_records
       SET payload = json_set(payload,
             '$.salt', ?, '$.hash', ?, '$.iterations', ?,
             '$.failures', 0, '$.lockedUntil', 0,
             '$.sessions', json(?), '$.loginSessions', json(?)),
           revision = revision + 1,
           updated_at = ?
       WHERE id = ? AND owner_id = ? AND kind = ?
         AND json_extract(payload, '$.hash') = ?
       RETURNING payload`,
    )
    .bind(
      salt, hash, PIN_ITERATIONS,
      keep(input.currentAdminHash, ADMIN_SESSION_MS),
      keep(input.currentSessionHash, SESSION_MS),
      new Date(now).toISOString(), gateIdFor(config), config.ownerId, kind, result.gate.hash,
    )
    .first<{ payload: string }>();
  if (!row) return { ok: false, status: 409, error: 'O acesso foi atualizado. Tente novamente.' };
  // A credencial já trocou neste ponto. A limpeza da reserva do IP é
  // melhor esforço, como o registro de auditoria abaixo: se o DELETE
  // falhar (banco indisponível no instante), a reserva expira sozinha e
  // a troca NÃO pode ser relatada como falha — antes desta correção, um
  // erro aqui virava 503 genérico e o dono achava que a troca não tinha
  // acontecido, quando na verdade o novo PIN já estava valendo.
  try {
    await resetIpAttempt(db, await ipHash(input.ip));
  } catch {
    // Limpeza é registro, não porta: falhar aqui não muda a resposta.
  }
  await logAuthEvent(db, config, 'pin_change', 'Credencial trocada; outras sessões foram encerradas.', hashedIp, now);
  return { ok: true };
}

// Primeiro acesso (achado 2): definir a credencial inicial exige o segredo
// de bootstrap configurado fora do código (COOPSUN_SETUP_SECRET, comparado
// em tempo constante) além do e-mail do dono. Sem segredo configurado, a
// rota falha fechada. Erros de segredo/e-mail são genéricos e contam no
// limite por IP; já configurado só é revelado a quem provou o segredo.
export async function setupCredential(
  db: AuthDb,
  config: OwnerConfig,
  kind: string,
  input: {
    email: unknown;
    credential: unknown;
    confirmation: unknown;
    setupSecret: unknown;
    expectedSetupSecret: unknown;
    ip: string;
    now?: number;
  },
): Promise<AuthResult> {
  const now = input.now ?? Date.now();
  const hashedIp = await ipHash(input.ip);
  const ip = await reserveIpAttempt(db, hashedIp, now);
  if (!ip.allowed) {
    return { ok: false, status: 429, error: LOCKED_MESSAGE };
  }
  const proofOk =
    (await secretMatches(input.setupSecret, input.expectedSetupSecret)) &&
    emailMatchesOwner(input.email, config);
  if (!proofOk) {
    // Prova errada conta no IP e, ao atingir o limite, vira o mesmo 429 do
    // login — sem devolver reserva para quem não provou o segredo.
    if (ip.failures >= MAX_IP_FAILURES) return { ok: false, status: 429, error: LOCKED_MESSAGE };
    return { ok: false, status: 403, error: 'Não foi possível configurar o acesso.' };
  }
  if (!validNewCredential(input.credential)) {
    // A devolução da reserva é melhor esforço, como a limpeza pós-sucesso:
    // se o UPDATE/DELETE falhar (banco indisponível no instante), a reserva
    // expira sozinha e a recusa original é o que volta — antes desta
    // correção, um erro aqui virava 503 genérico e mascarava o 400.
    try {
      await releaseIpAttempt(db, hashedIp, now);
    } catch {
      // Limpeza é registro, não porta: falhar aqui não muda a resposta.
    }
    return { ok: false, status: 400, error: NEW_CREDENTIAL_MESSAGE };
  }
  if (input.credential !== input.confirmation) {
    // A devolução da reserva é melhor esforço, como a limpeza pós-sucesso:
    // se o UPDATE/DELETE falhar, a reserva expira sozinha e a recusa
    // original é o que volta — antes, um erro aqui virava 503 genérico.
    try {
      await releaseIpAttempt(db, hashedIp, now);
    } catch {
      // Limpeza é registro, não porta: falhar aqui não muda a resposta.
    }
    return { ok: false, status: 400, error: 'A confirmação não coincide com a nova credencial.' };
  }
  if (await readGateRow(db, config, kind)) {
    // A devolução da reserva é melhor esforço, como a limpeza pós-sucesso:
    // se o UPDATE/DELETE falhar, a reserva expira sozinha e a recusa
    // original é o que volta — antes, um erro aqui virava 503 genérico.
    try {
      await releaseIpAttempt(db, hashedIp, now);
    } catch {
      // Limpeza é registro, não porta: falhar aqui não muda a resposta.
    }
    return { ok: false, status: 409, error: 'O acesso já foi configurado. Faça login com seu PIN ou senha.' };
  }
  const salt = randomToken();
  const sessionToken = randomToken();
  const adminToken = randomToken();
  const gate: OwnerGate = {
    salt,
    hash: await pinHash(input.credential, salt, PIN_ITERATIONS),
    iterations: PIN_ITERATIONS,
    failures: 0,
    lockedUntil: 0,
    sessions: [{ hash: await tokenHash(adminToken), expires: now + ADMIN_SESSION_MS }],
    loginSessions: [{ hash: await tokenHash(sessionToken), expires: now + SESSION_MS }],
  };
  const timestamp = new Date(now).toISOString();
  const inserted = await db
    .prepare(
      `INSERT INTO solar_records (id, owner_id, kind, payload, revision, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)
       ON CONFLICT(id) DO NOTHING
       RETURNING id`,
    )
    .bind(gateIdFor(config), config.ownerId, kind, JSON.stringify(gate), timestamp, timestamp)
    .first<{ id: string }>();
  if (!inserted) {
    // A devolução da reserva é melhor esforço, como a limpeza pós-sucesso:
    // se o UPDATE/DELETE falhar, a reserva expira sozinha e a recusa
    // original é o que volta — antes, um erro aqui virava 503 genérico.
    try {
      await releaseIpAttempt(db, hashedIp, now);
    } catch {
      // Limpeza é registro, não porta: falhar aqui não muda a resposta.
    }
    return { ok: false, status: 409, error: 'O acesso foi configurado em outra sessão. Faça login.' };
  }
  // O acesso já foi configurado neste ponto. A limpeza da reserva do IP é
  // melhor esforço, como na troca de PIN e no login: se o DELETE falhar
  // (banco indisponível no instante), a reserva expira sozinha e a
  // configuração NÃO pode ser relatada como falha — antes desta correção,
  // um erro aqui virava 503 genérico com o acesso já configurado.
  try {
    await resetIpAttempt(db, hashedIp);
  } catch {
    // Limpeza é registro, não porta: falhar aqui não muda a resposta.
  }
  return { ok: true, sessionToken, adminToken };
}

// Desbloqueio de emergência (achado 5): quando o bloqueio global impede o
// dono de entrar, ele libera o bloqueio com o segredo de configuração do
// servidor (COOPSUN_SETUP_SECRET, comparado em tempo constante) — nunca
// com o PIN, que é justamente o que está bloqueado. Não cria sessão: só
// limpa o bloqueio para o dono entrar com o PIN em seguida. A prova do
// segredo vale mesmo que o IP de quem chama esteja bloqueado (a emergência
// é para quando o dono se trancou fora); sem a prova, o limite por IP
// continua valendo e a resposta é genérica. O evento vai para a auditoria.
export type EmergencyResult = { ok: true } | { ok: false; status: number; error: string };
export async function emergencyUnlock(
  db: AuthDb,
  config: OwnerConfig,
  kind: string,
  input: { setupSecret: unknown; expectedSetupSecret: unknown; ip: string; now?: number },
): Promise<EmergencyResult> {
  const now = input.now ?? Date.now();
  const hashedIp = await ipHash(input.ip);
  const ip = await reserveIpAttempt(db, hashedIp, now);
  const proofOk = await secretMatches(input.setupSecret, input.expectedSetupSecret);
  if (!proofOk) {
    if (!ip.allowed || ip.failures >= MAX_IP_FAILURES) return { ok: false, status: 429, error: LOCKED_MESSAGE };
    return { ok: false, status: 403, error: 'Não foi possível liberar o acesso.' };
  }
  const row = await db
    .prepare(
      `UPDATE solar_records
       SET payload = json_set(payload, '$.failures', 0, '$.lockedUntil', 0, '$.lastFailureAt', 0),
           revision = revision + 1,
           updated_at = ?
       WHERE id = ? AND owner_id = ? AND kind = ?
       RETURNING payload`,
    )
    .bind(new Date(now).toISOString(), gateIdFor(config), config.ownerId, kind)
    .first<{ payload: string }>();
  if (!row) {
    // Sem gate não há bloqueio para liberar; a resposta continua genérica.
    // A devolução da reserva é melhor esforço, como a limpeza pós-sucesso:
    // se o UPDATE/DELETE falhar, a reserva expira sozinha e a recusa
    // original é o que volta — antes, um erro aqui virava 503 genérico.
    try {
      await releaseIpAttempt(db, hashedIp, now);
    } catch {
      // Limpeza é registro, não porta: falhar aqui não muda a resposta.
    }
    return { ok: false, status: 403, error: 'Não foi possível liberar o acesso.' };
  }
  // O bloqueio já foi liberado neste ponto. A limpeza da reserva do IP é
  // melhor esforço, como na troca de PIN e no login: se o DELETE falhar
  // (banco indisponível no instante), a reserva expira sozinha e a
  // liberação NÃO pode ser relatada como falha — antes desta correção,
  // um erro aqui virava 503 genérico com o bloqueio já liberado.
  try {
    await resetIpAttempt(db, hashedIp);
  } catch {
    // Limpeza é registro, não porta: falhar aqui não muda a resposta.
  }
  await logAuthEvent(db, config, 'emergency_unlock', 'Bloqueio de acesso liberado com o segredo de emergência.', hashedIp, now);
  return { ok: true };
}

// Recuperação por bootstrap (achado 7): substitui o gate pelo bootstrap de
// ambiente, mas SÓ por este caminho explícito, com a prova do segredo de
// configuração — nunca por uma leitura (GET de status, login). Cada
// recuperação exige um id de bootstrap novo: reutilizar o id que já criou
// ou recuperou o gate é recusado e registrado. Todas as sessões caem e o
// evento vai para a auditoria. Depois de recuperar, o dono entra com a
// credencial do bootstrap e troca o PIN; a variável deve ser removida do
// ambiente (ver docs/SEGURANCA-AUTENTICACAO.md).
export type RecoverResult = { ok: true } | { ok: false; status: number; error: string };
export async function recoverCredential(
  db: AuthDb,
  config: OwnerConfig,
  kind: string,
  input: { setupSecret: unknown; expectedSetupSecret: unknown; bootstrap: PinBootstrap; ip: string; now?: number },
): Promise<RecoverResult> {
  const now = input.now ?? Date.now();
  const hashedIp = await ipHash(input.ip);
  const ip = await reserveIpAttempt(db, hashedIp, now);
  const proofOk =
    (await secretMatches(input.setupSecret, input.expectedSetupSecret)) &&
    input.bootstrap.ownerEmail.trim().toLowerCase() === config.ownerEmail;
  if (!proofOk) {
    if (!ip.allowed || ip.failures >= MAX_IP_FAILURES) return { ok: false, status: 429, error: LOCKED_MESSAGE };
    return { ok: false, status: 403, error: 'Não foi possível recuperar o acesso.' };
  }
  const existing = await readGateRow(db, config, kind);
  if (!existing) {
    // A devolução da reserva é melhor esforço, como a limpeza pós-sucesso:
    // se o UPDATE/DELETE falhar, a reserva expira sozinha e a recusa
    // original é o que volta — antes, um erro aqui virava 503 genérico.
    try {
      await releaseIpAttempt(db, hashedIp, now);
    } catch {
      // Limpeza é registro, não porta: falhar aqui não muda a resposta.
    }
    return { ok: false, status: 403, error: 'Não foi possível recuperar o acesso.' };
  }
  if (existing.gate.bootstrapId === input.bootstrap.id) {
    await logAuthEvent(db, config, 'bootstrap_recovery_refused', 'Recuperação recusada: código de bootstrap já usado.', hashedIp, now);
    // A devolução da reserva é melhor esforço, como a limpeza pós-sucesso:
    // se o UPDATE/DELETE falhar, a reserva expira sozinha e a recusa
    // original é o que volta — antes, um erro aqui virava 503 genérico.
    try {
      await releaseIpAttempt(db, hashedIp, now);
    } catch {
      // Limpeza é registro, não porta: falhar aqui não muda a resposta.
    }
    return { ok: false, status: 409, error: 'Este código de recuperação já foi usado. Gere um novo bootstrap com outro id e tente novamente.' };
  }
  const gate: OwnerGate = {
    salt: input.bootstrap.salt,
    hash: input.bootstrap.hash,
    iterations: input.bootstrap.iterations,
    bootstrapId: input.bootstrap.id,
    failures: 0,
    lastFailureAt: 0,
    lockedUntil: 0,
    sessions: [],
    loginSessions: [],
  };
  const row = await db
    .prepare(
      `UPDATE solar_records
       SET payload = ?, revision = revision + 1, updated_at = ?
       WHERE id = ? AND owner_id = ? AND kind = ?
       RETURNING payload`,
    )
    .bind(JSON.stringify(gate), new Date(now).toISOString(), gateIdFor(config), config.ownerId, kind)
    .first<{ payload: string }>();
  if (!row) return { ok: false, status: 409, error: 'O acesso foi atualizado. Tente novamente.' };
  // O acesso já foi recuperado neste ponto. A limpeza da reserva do IP é
  // melhor esforço, como na troca de PIN e no login: se o DELETE falhar
  // (banco indisponível no instante), a reserva expira sozinha e a
  // recuperação NÃO pode ser relatada como falha — antes desta correção,
  // um erro aqui virava 503 genérico com o gate já substituído.
  try {
    await resetIpAttempt(db, hashedIp);
  } catch {
    // Limpeza é registro, não porta: falhar aqui não muda a resposta.
  }
  await logAuthEvent(db, config, 'bootstrap_recovery', 'Acesso recuperado com código de bootstrap; todas as sessões foram encerradas.', hashedIp, now);
  return { ok: true };
}

// Sessões de login ativas do dono (achado 6), para a tela de sessões em
// Configurações: id opaco, quando nasceu, quando expira e qual é a deste
// navegador. O hash do token nunca sai do servidor.
export type SessionView = { id: string; createdAt: number | null; expiresAt: number; current: boolean };
export async function listSessions(
  db: AuthDb,
  config: OwnerConfig,
  kind: string,
  input: { currentLoginHash: string; now?: number },
): Promise<SessionView[]> {
  const row = await readGateRow(db, config, kind);
  if (!row) return [];
  const now = input.now ?? Date.now();
  return pruneSessions(row.gate.loginSessions, now).map((s) => ({
    id: sessionDisplayId(s.hash),
    createdAt: s.createdAt ?? null,
    expiresAt: s.expires,
    current: equalHashes(s.hash, input.currentLoginHash),
  }));
}

// Encerra sessões de login (achado 6): 'all' derruba todas (inclusive a
// atual e os desbloqueios internos), 'others' mantém só a atual, 'one'
// derruba uma sessão de login que não seja a atual, pelo id opaco. Escrita
// otimista por revisão: em conflito, quem chama responde 409 e o dono
// tenta de novo. O evento vai para a auditoria.
export type RevokeSessionsMode = 'all' | 'others' | 'one';
export async function revokeSessions(
  db: AuthDb,
  config: OwnerConfig,
  kind: string,
  input: {
    mode: RevokeSessionsMode;
    currentLoginHash: string;
    currentAdminHash: string;
    sessionId?: string;
    ip: string;
    now?: number;
  },
): Promise<{ ok: boolean; revoked: number }> {
  const row = await readGateRow(db, config, kind);
  if (!row) return { ok: true, revoked: 0 };
  const now = input.now ?? Date.now();
  const loginSessions = pruneSessions(row.gate.loginSessions, now);
  const adminSessions = pruneSessions(row.gate.sessions, now);
  let nextLogin = loginSessions;
  let nextAdmin = adminSessions;
  let revoked = 0;
  if (input.mode === 'all') {
    revoked = loginSessions.length + adminSessions.length;
    nextLogin = [];
    nextAdmin = [];
  } else if (input.mode === 'others') {
    revoked =
      loginSessions.filter((s) => !equalHashes(s.hash, input.currentLoginHash)).length +
      adminSessions.filter((s) => !equalHashes(s.hash, input.currentAdminHash)).length;
    nextLogin = loginSessions.filter((s) => equalHashes(s.hash, input.currentLoginHash));
    nextAdmin = adminSessions.filter((s) => equalHashes(s.hash, input.currentAdminHash));
  } else {
    const target = loginSessions.find(
      (s) => sessionDisplayId(s.hash) === input.sessionId && !equalHashes(s.hash, input.currentLoginHash),
    );
    if (!target) return { ok: false, revoked: 0 };
    revoked = 1;
    nextLogin = loginSessions.filter((s) => s !== target);
  }
  const updated = await db
    .prepare(
      `UPDATE solar_records
       SET payload = json_set(payload, '$.sessions', json(?), '$.loginSessions', json(?)),
           revision = revision + 1,
           updated_at = ?
       WHERE id = ? AND owner_id = ? AND kind = ? AND revision = ?
       RETURNING payload`,
    )
    .bind(
      JSON.stringify(nextAdmin),
      JSON.stringify(nextLogin),
      new Date(now).toISOString(),
      gateIdFor(config),
      config.ownerId,
      kind,
      row.revision,
    )
    .first<{ payload: string }>();
  if (!updated) return { ok: false, revoked: 0 };
  if (revoked > 0) {
    await logAuthEvent(
      db,
      config,
      'sessions_revoked',
      input.mode === 'all'
        ? 'Todas as sessões foram encerradas.'
        : input.mode === 'others'
          ? 'Outras sessões foram encerradas.'
          : 'Uma sessão foi encerrada.',
      await ipHash(input.ip),
      now,
    );
  }
  return { ok: true, revoked };
}
