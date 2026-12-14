import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SESSION_MS,
  ADMIN_SESSION_MS,
  MAX_PIN_FAILURES,
  PIN_LOCK_MS,
  ownerConfigFromEnv,
  emailMatchesOwner,
  applyPinAttempt,
  addSession,
  removeSession,
  sessionActive,
  parseCookieToken,
  isValidSessionToken,
  isPublicRoute,
  authorizeRequest,
  safeReturnPath,
  loginPath,
} from '../lib/owner-auth.ts';
import { pinHash, tokenHash, equalHashes, validPin } from '../lib/admin-pin.ts';

const gate = (over = {}) => ({ salt: 's'.repeat(64), hash: 'h'.repeat(64), failures: 0, lockedUntil: 0, sessions: [], loginSessions: [], ...over });
const NOW = 1_700_000_000_000;

test('configuração do dono usa as variáveis de ambiente e tem padrão estável', () => {
  assert.deepEqual(ownerConfigFromEnv({}), { ownerId: 'wanderson-targino', ownerEmail: 'wanderson.targino@gmail.com' });
  assert.deepEqual(
    ownerConfigFromEnv({ COOPSUN_OWNER_ID: 'dono-1', COOPSUN_OWNER_EMAIL: ' Dono@Exemplo.com ' }),
    { ownerId: 'dono-1', ownerEmail: 'dono@exemplo.com' },
  );
  assert.equal(ownerConfigFromEnv({ COOPSUN_OWNER_ID: '  ' }).ownerId, 'wanderson-targino');
});

test('e-mail do login precisa ser o do dono, sem diferenciar maiúsculas', () => {
  const config = ownerConfigFromEnv({});
  assert.equal(emailMatchesOwner('Wanderson.Targino@Gmail.com', config), true);
  assert.equal(emailMatchesOwner('outra@pessoa.com', config), false);
  assert.equal(emailMatchesOwner('', config), false);
  assert.equal(emailMatchesOwner(undefined, config), false);
});

test('PIN correto zera falhas; PIN incorreto acumula até bloquear', () => {
  let g = gate({ failures: 3 });
  let r = applyPinAttempt(g, true, NOW);
  assert.equal(r.outcome, 'ok');
  assert.equal(r.gate.failures, 0);
  assert.equal(r.gate.lockedUntil, 0);

  g = gate();
  for (let i = 1; i < MAX_PIN_FAILURES; i++) {
    r = applyPinAttempt(g, false, NOW);
    assert.equal(r.outcome, 'invalid');
    g = r.gate;
  }
  r = applyPinAttempt(g, false, NOW);
  assert.equal(r.outcome, 'locked');
  assert.equal(r.lockedUntil, NOW + PIN_LOCK_MS);
});

test('durante o bloqueio nem o PIN correto entra; após o prazo volta a aceitar', () => {
  const locked = gate({ failures: MAX_PIN_FAILURES, lockedUntil: NOW + PIN_LOCK_MS });
  const during = applyPinAttempt(locked, true, NOW + 1000);
  assert.equal(during.outcome, 'locked');
  assert.equal(during.gate.failures, MAX_PIN_FAILURES);
  const after = applyPinAttempt(locked, true, NOW + PIN_LOCK_MS + 1);
  assert.equal(after.outcome, 'ok');
  assert.equal(after.gate.failures, 0);
});

test('sessão de login vale por 12h e o desbloqueio interno por 10 min', async () => {
  const loginToken = 'a'.repeat(64);
  const adminToken = 'b'.repeat(64);
  const loginHash = await tokenHash(loginToken);
  const adminHash = await tokenHash(adminToken);
  const loginSessions = addSession([], loginHash, NOW + SESSION_MS, NOW);
  const adminSessions = addSession([], adminHash, NOW + ADMIN_SESSION_MS, NOW);
  assert.equal(sessionActive(loginSessions, loginHash, NOW + SESSION_MS - 1, equalHashes), true);
  assert.equal(sessionActive(loginSessions, loginHash, NOW + SESSION_MS + 1, equalHashes), false);
  assert.equal(sessionActive(adminSessions, adminHash, NOW + ADMIN_SESSION_MS - 1, equalHashes), true);
  assert.equal(sessionActive(adminSessions, adminHash, NOW + ADMIN_SESSION_MS + 1, equalHashes), false);
  // Token de outra sessão não abre a sessão alheia.
  assert.equal(sessionActive(loginSessions, adminHash, NOW, equalHashes), false);
  assert.equal(sessionActive(loginSessions, '', NOW, equalHashes), false);
  assert.equal(sessionActive(undefined, loginHash, NOW, equalHashes), false);
});

test('encerrar sessão remove só o token atual e poda expiradas', async () => {
  const h1 = await tokenHash('c'.repeat(64));
  const h2 = await tokenHash('d'.repeat(64));
  const sessions = addSession(addSession([], h1, NOW + 1000, NOW), h2, NOW + 2000, NOW);
  const after = removeSession(sessions, h1, NOW, equalHashes);
  assert.equal(after.length, 1);
  assert.equal(after[0].hash, h2);
  const pruned = removeSession(sessions, 'x'.repeat(64), NOW + 1500, equalHashes);
  assert.equal(pruned.length, 1);
  assert.equal(pruned[0].hash, h2);
});

test('cookie de sessão é lido pelo nome e exige formato de token', () => {
  const token = 'e'.repeat(64);
  assert.equal(parseCookieToken(`outro=1; coopsun_session=${token}; coopsun_admin=${'f'.repeat(64)}`, 'coopsun_session'), token);
  assert.equal(parseCookieToken('coopsun_admin=abc', 'coopsun_session'), '');
  assert.equal(parseCookieToken(null, 'coopsun_session'), '');
  assert.equal(isValidSessionToken(token), true);
  assert.equal(isValidSessionToken('abc'), false);
  assert.equal(isValidSessionToken(''), false);
});

test('hash do PIN confere só com o PIN certo e o formato é de 4 dígitos', async () => {
  const salt = '1'.repeat(64);
  const hash = await pinHash('1234', salt);
  assert.equal(equalHashes(await pinHash('1234', salt), hash), true);
  assert.equal(equalHashes(await pinHash('9876', salt), hash), false);
  assert.equal(validPin('1234'), true);
  assert.equal(validPin('123'), false);
  assert.equal(validPin('12345'), false);
  assert.equal(validPin('12a4'), false);
});

test('rotas públicas: proposta por token, intake e login; o resto exige sessão', () => {
  assert.equal(isPublicRoute('/p/abc123', 'GET'), true);
  assert.equal(isPublicRoute('/api/leads/intake', 'POST'), true);
  assert.equal(isPublicRoute('/api/leads/intake', 'GET'), false);
  // Frente pública (fase 2): a home virou pública e a área privada foi para /app.
  assert.equal(isPublicRoute('/', 'GET'), true);
  assert.equal(isPublicRoute('/simulador', 'GET'), true);
  assert.equal(isPublicRoute('/cadastro', 'GET'), true);
  assert.equal(isPublicRoute('/app', 'GET'), false);
  assert.equal(isPublicRoute('/api/leads/public', 'POST'), true);
  assert.equal(isPublicRoute('/api/leads/public', 'GET'), false);
  assert.equal(isPublicRoute('/login', 'GET'), true);
  assert.equal(isPublicRoute('/api/auth/login', 'POST'), true);
  assert.equal(isPublicRoute('/api/auth/setup', 'POST'), true);
  assert.equal(isPublicRoute('/api/auth/logout', 'POST'), true);
  assert.equal(isPublicRoute('/api/auth/status', 'GET'), true);
  assert.equal(isPublicRoute('/', 'GET'), true);
  assert.equal(isPublicRoute('/api/records', 'GET'), false);
  assert.equal(isPublicRoute('/api/records', 'POST'), false);
  assert.equal(isPublicRoute('/api/crm/tasks', 'GET'), false);
  assert.equal(isPublicRoute('/api/proposal-share', 'POST'), false);
  assert.equal(isPublicRoute('/api/import-bill', 'POST'), false);
  assert.equal(isPublicRoute('/api/admin-access', 'POST'), false);
});

test('sem sessão, APIs protegidas respondem 401 e rotas públicas passam', () => {
  assert.deepEqual(authorizeRequest({ pathname: '/api/records', method: 'GET', hasSession: false }), { allowed: false, status: 401 });
  assert.deepEqual(authorizeRequest({ pathname: '/api/crm/stage', method: 'POST', hasSession: false }), { allowed: false, status: 401 });
  assert.deepEqual(authorizeRequest({ pathname: '/p/token-publico', method: 'GET', hasSession: false }), { allowed: true });
  assert.deepEqual(authorizeRequest({ pathname: '/api/leads/intake', method: 'POST', hasSession: false }), { allowed: true });
  assert.deepEqual(authorizeRequest({ pathname: '/api/records', method: 'GET', hasSession: true }), { allowed: true });
});

test('return_to aceita só caminhos internos fora das rotas de autenticação', () => {
  assert.equal(safeReturnPath('/'), '/');
  assert.equal(safeReturnPath('/?view=proposals'), '/?view=proposals');
  assert.equal(safeReturnPath('//evil.com'), '/');
  assert.equal(safeReturnPath('https://evil.com'), '/');
  assert.equal(safeReturnPath('/login'), '/');
  assert.equal(safeReturnPath('/api/auth/login'), '/');
  assert.equal(loginPath('/'), '/login?return_to=%2F');
});
