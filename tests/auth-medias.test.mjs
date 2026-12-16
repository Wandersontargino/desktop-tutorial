import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  PIN_ITERATIONS,
  pinHash,
  tokenHash,
} from '../lib/admin-pin.ts';
import { isPublicRoute } from '../lib/owner-auth.ts';
import {
  attemptLogin,
  attemptUnlock,
  changeCredential,
  emergencyUnlock,
  listSessions,
  recoverCredential,
} from '../lib/owner-login.ts';
import { revokeSessions } from '../lib/owner-login.ts';
import { clientSafeProject, publicRecord } from '../lib/admin-privacy.ts';
import { DEFAULT_INPUT, calculate } from '../lib/solar.ts';

// Correções dos achados médios 5, 6 e 7 da auditoria de segurança de 2026-12-12.
// Todos os PINs, e-mails, IPs e segredos abaixo são fictícios de teste.
const CONFIG = { ownerId: 'dono-teste', ownerEmail: 'dono@exemplo.com' };
const KIND = 'admin_access';
const NOW = 1_700_000_000_000;
const SETUP_SECRET = 'segredo-bootstrap-teste-123456';

function database() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(`CREATE TABLE solar_records(id TEXT PRIMARY KEY,owner_id TEXT,kind TEXT,payload TEXT,revision INTEGER,created_at TEXT,updated_at TEXT);`);
  for (const migration of ['0004_auth_ip_attempts.sql', '0005_auth_audit_events.sql']) {
    const text = readFileSync(new URL(`../drizzle/${migration}`, import.meta.url), 'utf8')
      .replaceAll('--> statement-breakpoint', ';');
    sql.exec(text);
  }
  const tick = () => new Promise((resolve) => setTimeout(resolve, Math.random() * 2));
  class Statement {
    constructor(query) { this.query = query; this.values = []; }
    bind(...values) { this.values = values; return this; }
    async first() { await tick(); return sql.prepare(this.query).get(...this.values) || null; }
    async all() { await tick(); return { results: sql.prepare(this.query).all(...this.values) }; }
    async run() { await tick(); return { meta: sql.prepare(this.query).run(...this.values) }; }
  }
  return { sql, prepare: (q) => new Statement(q) };
}

async function seedLegacyGate(db, { pin = '1234', failures = 0, lockedUntil = 0, lastFailureAt = 0, bootstrapId = undefined } = {}) {
  const salt = 'a'.repeat(64);
  const gate = {
    salt,
    hash: await pinHash(pin, salt),
    failures,
    lastFailureAt,
    lockedUntil,
    sessions: [],
    loginSessions: [],
    ...(bootstrapId ? { bootstrapId } : {}),
  };
  db.sql.prepare('INSERT INTO solar_records VALUES (?,?,?,?,1,?,?)')
    .run(`admin_${CONFIG.ownerId}`, CONFIG.ownerId, KIND, JSON.stringify(gate), '2026-01-01', '2026-01-01');
  return gate;
}
const readGate = (db) => JSON.parse(db.sql.prepare('SELECT payload FROM solar_records WHERE id=?').get(`admin_${CONFIG.ownerId}`).payload);
const auditRows = (db) => db.sql.prepare('SELECT * FROM auth_audit_events ORDER BY created_at, rowid').all();
const login = (db, credential, ip, now = NOW, email = CONFIG.ownerEmail) =>
  attemptLogin(db, CONFIG, KIND, { email, credential, ip, now });

test('achado 5: e-mail divergente não conta no contador global nem tranca o dono', async () => {
  const db = database();
  await seedLegacyGate(db);
  for (let i = 0; i < 3; i++) {
    assert.equal((await login(db, '9999', '198.51.100.7', NOW, 'outra@pessoa.com')).status, 403);
  }
  assert.equal(readGate(db).failures, 0, 'e-mail errado não pode contar no contador do dono');
  // E-mail errado com o PIN certo também não conta — e não entra.
  assert.equal((await login(db, '1234', '198.51.100.7', NOW, 'outra@pessoa.com')).status, 403);
  assert.equal(readGate(db).failures, 0);
  // O dono entra normalmente depois (4 tentativas no IP; a 5ª ainda passa).
  assert.equal((await login(db, '1234', '198.51.100.7', NOW)).ok, true);
  assert.equal(readGate(db).failures, 0);
  // Mas errar o e-mail conta no limite do IP: 5 tentativas e o IP trava.
  for (let i = 0; i < 5; i++) {
    assert.equal((await login(db, '9999', '198.51.100.8', NOW, 'outra@pessoa.com')).status, 403);
  }
  assert.equal((await login(db, '1234', '198.51.100.8', NOW)).status, 429);
  assert.equal(readGate(db).failures, 0, 'o limite do IP não pode virar bloqueio global');
});

test('achado 5: falhas esparsas não somam; 5 falhas na janela ainda bloqueiam', async () => {
  const db = database();
  await seedLegacyGate(db);
  // 1 falha a cada 16 min, 5 vezes: nunca soma até o bloqueio.
  for (let i = 0; i < 5; i++) {
    const result = await login(db, '9999', `203.0.113.${10 + i}`, NOW + i * 16 * 60_000);
    assert.equal(result.status, 403, `falha esparsa ${i + 1} não pode bloquear`);
    assert.equal(readGate(db).failures, 1, `falha esparsa ${i + 1} recomeça a janela`);
  }
  assert.equal(readGate(db).lockedUntil, 0);
  assert.equal((await login(db, '1234', '203.0.113.20', NOW + 5 * 16 * 60_000)).ok, true);
  // 5 falhas dentro da janela de 15 min bloqueiam como antes.
  for (let i = 0; i < 4; i++) {
    assert.equal((await login(db, '9999', `203.0.113.${30 + i}`, NOW + i * 60_000)).status, 403);
  }
  assert.equal((await login(db, '9999', '203.0.113.34', NOW + 4 * 60_000)).status, 429);
  assert.ok(readGate(db).lockedUntil > NOW + 4 * 60_000);
});

test('achado 5: desbloqueio de emergência libera o bloqueio e registra o evento', async () => {
  const db = database();
  await seedLegacyGate(db);
  // Evento velho (100 dias) deve ser expurgado na próxima gravação.
  db.sql.prepare('INSERT INTO auth_audit_events VALUES (?,?,?,?,?,?)')
    .run('velho', CONFIG.ownerId, 'lockout', 'Evento velho.', null, new Date(NOW - 100 * 24 * 60 * 60 * 1000).toISOString());
  for (let i = 0; i < 5; i++) await login(db, '9999', `203.0.113.${40 + i}`);
  assert.ok(readGate(db).lockedUntil > NOW);
  assert.equal((await login(db, '1234', '203.0.113.50')).status, 429);
  const unlock = (secret, ip = '203.0.113.50') =>
    emergencyUnlock(db, CONFIG, KIND, { setupSecret: secret, expectedSetupSecret: SETUP_SECRET, ip, now: NOW });
  assert.equal((await unlock('segredo-errado-teste-000000')).status, 403);
  assert.ok(readGate(db).lockedUntil > NOW, 'segredo errado não libera');
  assert.equal((await unlock(SETUP_SECRET)).ok, true);
  assert.equal(readGate(db).failures, 0);
  assert.equal(readGate(db).lockedUntil, 0);
  assert.equal((await login(db, '1234', '203.0.113.50')).ok, true);
  // Auditoria: bloqueio e emergência registrados; evento velho expurgado;
  // nenhum IP em claro gravado.
  const events = auditRows(db);
  assert.deepEqual(events.map((e) => e.kind), ['lockout', 'emergency_unlock']);
  assert.equal(events[0].detail, 'Acesso bloqueado por 15 minutos após 5 tentativas incorretas.');
  assert.equal(JSON.stringify(events).includes('203.0.113'), false);
  assert.equal(db.sql.prepare("SELECT COUNT(*) AS n FROM auth_audit_events WHERE id='velho'").get().n, 0);
});

test('achado 5: emergência funciona mesmo com o IP bloqueado; sem gate é genérica', async () => {
  const db = database();
  await seedLegacyGate(db);
  for (let i = 0; i < 5; i++) await login(db, '9999', '198.51.100.9');
  assert.equal((await login(db, '1234', '198.51.100.9')).status, 429, 'IP e global bloqueados');
  const unlocked = await emergencyUnlock(db, CONFIG, KIND, {
    setupSecret: SETUP_SECRET, expectedSetupSecret: SETUP_SECRET, ip: '198.51.100.9', now: NOW,
  });
  assert.equal(unlocked.ok, true, 'a prova do segredo vale mesmo com o IP bloqueado');
  assert.equal((await login(db, '1234', '198.51.100.9')).ok, true);
  // Sem gate, a emergência não cria nada e responde genérico.
  const empty = database();
  const noGate = await emergencyUnlock(empty, CONFIG, KIND, {
    setupSecret: SETUP_SECRET, expectedSetupSecret: SETUP_SECRET, ip: '198.51.100.10', now: NOW,
  });
  assert.equal(noGate.status, 403);
  assert.equal(empty.sql.prepare('SELECT COUNT(*) AS n FROM solar_records').get().n, 0);
});

test('achado 6: tela de sessões lista as sessões com a atual marcada', async () => {
  const db = database();
  await seedLegacyGate(db);
  const first = await login(db, '1234', '198.51.100.20');
  const second = await login(db, '1234', '198.51.100.21', NOW + 1000);
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  const sessions = await listSessions(db, CONFIG, KIND, {
    currentLoginHash: await tokenHash(second.sessionToken),
    now: NOW + 1000,
  });
  assert.equal(sessions.length, 2);
  assert.equal(sessions.filter((s) => s.current).length, 1);
  assert.equal(sessions.find((s) => s.current).expiresAt, NOW + 1000 + 12 * 60 * 60 * 1000);
  assert.ok(sessions.every((s) => typeof s.createdAt === 'number' && s.id.length === 12));
  // A sessão antiga continua listada para o dono ver.
  const again = await listSessions(db, CONFIG, KIND, {
    currentLoginHash: await tokenHash(first.sessionToken),
    now: NOW + 1000,
  });
  assert.equal(again.find((s) => s.current).id, sessions.find((s) => !s.current).id);
});

test('achado 6: encerrar uma, outras e todas revoga só o que foi pedido', async () => {
  const db = database();
  await seedLegacyGate(db);
  const first = await login(db, '1234', '198.51.100.30');
  const second = await login(db, '1234', '198.51.100.31', NOW + 1000);
  const third = await login(db, '1234', '198.51.100.32', NOW + 2000);
  const currentHash = async (token) => tokenHash(token);
  const list = async (token) => listSessions(db, CONFIG, KIND, { currentLoginHash: await currentHash(token), now: NOW + 2000 });
  const otherId = (await list(third.sessionToken)).find((s) => !s.current).id;
  // Encerrar uma sessão alheia.
  const one = await revokeSessions(db, CONFIG, KIND, {
    mode: 'one', currentLoginHash: await currentHash(third.sessionToken),
    currentAdminHash: '', sessionId: otherId, ip: '198.51.100.32', now: NOW + 2000,
  });
  assert.deepEqual([one.ok, one.revoked], [true, 1]);
  assert.equal((await list(third.sessionToken)).length, 2);
  // Não dá para encerrar a própria sessão pelo id.
  const selfId = (await list(third.sessionToken)).find((s) => s.current).id;
  assert.deepEqual((await revokeSessions(db, CONFIG, KIND, {
    mode: 'one', currentLoginHash: await currentHash(third.sessionToken),
    currentAdminHash: '', sessionId: selfId, ip: '198.51.100.32', now: NOW + 2000,
  })).ok, false);
  // Encerrar as outras mantém só a atual (login + desbloqueio interno).
  const others = await revokeSessions(db, CONFIG, KIND, {
    mode: 'others', currentLoginHash: await currentHash(third.sessionToken),
    currentAdminHash: await currentHash(third.adminToken), ip: '198.51.100.32', now: NOW + 2000,
  });
  assert.deepEqual([others.ok, others.revoked], [true, 3]);
  const remaining = await list(third.sessionToken);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].current, true);
  // Encerrar todas zera.
  const all = await revokeSessions(db, CONFIG, KIND, {
    mode: 'all', currentLoginHash: await currentHash(third.sessionToken),
    currentAdminHash: await currentHash(third.adminToken), ip: '198.51.100.32', now: NOW + 2000,
  });
  assert.deepEqual([all.ok, all.revoked], [true, 2]);
  assert.equal((await list(third.sessionToken)).length, 0);
  // A sessão encerrada não entra mais.
  assert.equal((await login(db, '1234', '198.51.100.33', NOW + 3000)).ok, true);
  assert.equal(auditRows(db).filter((e) => e.kind === 'sessions_revoked').length, 3);
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
});

test('achado 6: troca de PIN mantém a sessão atual com origem registrada', async () => {
  const db = database();
  await seedLegacyGate(db);
  await login(db, '1234', '198.51.100.40');
  const changed = await changeCredential(db, CONFIG, KIND, {
    currentCredential: '1234',
    newCredential: '739204',
    confirmation: '739204',
    ip: '198.51.100.40',
    currentSessionHash: 'f'.repeat(64),
    currentAdminHash: 'e'.repeat(64),
    now: NOW,
  });
  assert.equal(changed.ok, true);
  const gate = readGate(db);
  assert.equal(gate.loginSessions.length, 1);
  assert.equal(gate.loginSessions[0].createdAt, NOW);
  assert.equal(typeof gate.loginSessions[0].ipHash, 'string');
  assert.equal(gate.loginSessions[0].ipHash.includes('198.51.100.40'), false);
  assert.equal(auditRows(db).some((e) => e.kind === 'pin_change'), true);
});

// Diagnóstico da troca de PIN em 2026-12-12: a troca falhou em produção com
// 503 genérico ("não foi possível acessar a área interna"). O caminho feliz
// foi reproduzido contra SQLite real e funciona; o defeito real era que uma
// falha na limpeza pós-troca (DELETE da reserva do IP) mascarava como 503
// uma troca que já tinha sido gravada — o dono achava que nada tinha
// mudado, quando o novo PIN já estava valendo. A limpeza agora é melhor
// esforço: mesmo com o DELETE falhando, a troca retorna sucesso.
test('troca de PIN: falha na limpeza da reserva do IP não desfaz a troca', async () => {
  const db = database();
  await seedLegacyGate(db);
  const ip = '198.51.100.41';
  // Linha do IP já existente, para a reserva não fazer o DELETE de expurgo
  // (que também falharia no banco com defeito e contaminaria o teste).
  const hashedIp = await tokenHash(`coopsun-auth-ip:${ip}`);
  db.sql.prepare('INSERT INTO auth_ip_attempts VALUES (?,?,?,?,?)')
    .run(hashedIp, 0, NOW, 0, NOW);
  const failingDb = {
    ...db,
    prepare: (query) => {
      if (typeof query === 'string' && query.startsWith('DELETE FROM auth_ip_attempts')) {
        throw new Error('banco indisponível (simulado)');
      }
      return db.prepare(query);
    },
  };
  const changed = await changeCredential(failingDb, CONFIG, KIND, {
    currentCredential: '1234',
    newCredential: '739204',
    confirmation: '739204',
    ip,
    currentSessionHash: '',
    currentAdminHash: '',
    now: NOW,
  });
  assert.equal(changed.ok, true, 'a troca gravada não pode virar erro por causa da limpeza');
  assert.equal(readGate(db).iterations, PIN_ITERATIONS, 'o novo hash (600 mil iterações) foi gravado');
  assert.equal((await login(db, '739204', '198.51.100.42', NOW + 1000)).ok, true, 'o novo PIN entra');
});

// Falha análoga à da troca de PIN (2026-12-16): em attemptLogin e
// attemptUnlock, uma falha na limpeza pós-sucesso (DELETE da reserva do
// IP) mascarava como 503 um login/desbloqueio cuja sessão já tinha sido
// criada. A limpeza agora é melhor esforço nos dois pontos: mesmo com o
// DELETE falhando, o sucesso é devolvido.
test('login: falha na limpeza da reserva do IP não desfaz o login', async () => {
  const db = database();
  await seedLegacyGate(db);
  const ip = '198.51.100.44';
  // Linha do IP já existente, como no teste da troca de PIN.
  const hashedIp = await tokenHash(`coopsun-auth-ip:${ip}`);
  db.sql.prepare('INSERT INTO auth_ip_attempts VALUES (?,?,?,?,?)')
    .run(hashedIp, 0, NOW, 0, NOW);
  const failingDb = {
    ...db,
    prepare: (query) => {
      if (typeof query === 'string' && query.startsWith('DELETE FROM auth_ip_attempts')) {
        throw new Error('banco indisponível (simulado)');
      }
      return db.prepare(query);
    },
  };
  const result = await login(failingDb, '1234', ip);
  assert.equal(result.ok, true, 'o login com a sessão já criada não pode virar erro por causa da limpeza');
  assert.equal(typeof result.sessionToken, 'string');
  assert.equal(typeof result.adminToken, 'string');
  assert.equal(readGate(db).loginSessions.length, 1, 'a sessão de login foi gravada');
});

test('desbloqueio: falha na limpeza da reserva do IP não desfaz o desbloqueio', async () => {
  const db = database();
  await seedLegacyGate(db);
  const ip = '198.51.100.45';
  const hashedIp = await tokenHash(`coopsun-auth-ip:${ip}`);
  db.sql.prepare('INSERT INTO auth_ip_attempts VALUES (?,?,?,?,?)')
    .run(hashedIp, 0, NOW, 0, NOW);
  const failingDb = {
    ...db,
    prepare: (query) => {
      if (typeof query === 'string' && query.startsWith('DELETE FROM auth_ip_attempts')) {
        throw new Error('banco indisponível (simulado)');
      }
      return db.prepare(query);
    },
  };
  const result = await attemptUnlock(failingDb, CONFIG, KIND, { credential: '1234', ip, now: NOW });
  assert.equal(result.ok, true, 'o desbloqueio com a sessão já criada não pode virar erro por causa da limpeza');
  assert.equal(typeof result.adminToken, 'string');
  assert.equal(readGate(db).sessions.length, 1, 'a sessão de admin foi gravada');
});

// Falha análoga à da troca de PIN e do login (2026-12-16): em emergencyUnlock
// e recoverCredential, uma falha na limpeza pós-sucesso (DELETE da reserva do
// IP) mascarava como 503 uma operação já concluída — bloqueio liberado ou
// gate substituído. A limpeza agora é melhor esforço nos dois pontos: mesmo
// com o DELETE falhando, o sucesso é devolvido.
test('desbloqueio de emergência: falha na limpeza da reserva do IP não desfaz a liberação', async () => {
  const db = database();
  await seedLegacyGate(db, { failures: 5, lockedUntil: NOW + 15 * 60_000 });
  const ip = '198.51.100.47';
  // Linha do IP já existente, como nos testes da troca de PIN e do login.
  const hashedIp = await tokenHash(`coopsun-auth-ip:${ip}`);
  db.sql.prepare('INSERT INTO auth_ip_attempts VALUES (?,?,?,?,?)')
    .run(hashedIp, 0, NOW, 0, NOW);
  const failingDb = {
    ...db,
    prepare: (query) => {
      if (typeof query === 'string' && query.startsWith('DELETE FROM auth_ip_attempts')) {
        throw new Error('banco indisponível (simulado)');
      }
      return db.prepare(query);
    },
  };
  const result = await emergencyUnlock(failingDb, CONFIG, KIND, {
    setupSecret: SETUP_SECRET, expectedSetupSecret: SETUP_SECRET, ip, now: NOW,
  });
  assert.equal(result.ok, true, 'a liberação com o bloqueio já limpo não pode virar erro por causa da limpeza');
  assert.equal(readGate(db).failures, 0, 'o contador foi zerado');
  assert.equal(readGate(db).lockedUntil, 0, 'o bloqueio foi liberado');
  assert.equal(auditRows(db).filter((e) => e.kind === 'emergency_unlock').length, 1, 'o evento foi registrado');
});

test('recuperação: falha na limpeza da reserva do IP não desfaz a recuperação', async () => {
  const db = database();
  await seedLegacyGate(db, { bootstrapId: 'a'.repeat(32) });
  const ip = '198.51.100.48';
  // Linha do IP já existente, como nos testes da troca de PIN e do login.
  const hashedIp = await tokenHash(`coopsun-auth-ip:${ip}`);
  db.sql.prepare('INSERT INTO auth_ip_attempts VALUES (?,?,?,?,?)')
    .run(hashedIp, 0, NOW, 0, NOW);
  const failingDb = {
    ...db,
    prepare: (query) => {
      if (typeof query === 'string' && query.startsWith('DELETE FROM auth_ip_attempts')) {
        throw new Error('banco indisponível (simulado)');
      }
      return db.prepare(query);
    },
  };
  const newHash = await pinHash('739204', 'b'.repeat(64), PIN_ITERATIONS);
  const result = await recoverCredential(failingDb, CONFIG, KIND, {
    setupSecret: SETUP_SECRET,
    expectedSetupSecret: SETUP_SECRET,
    bootstrap: {
      salt: 'b'.repeat(64),
      hash: newHash,
      id: 'b'.repeat(32),
      ownerEmail: CONFIG.ownerEmail,
      iterations: PIN_ITERATIONS,
    },
    ip,
    now: NOW,
  });
  assert.equal(result.ok, true, 'a recuperação com o gate já substituído não pode virar erro por causa da limpeza');
  assert.equal(readGate(db).bootstrapId, 'b'.repeat(32), 'o gate foi substituído');
  assert.equal((await login(db, '739204', '198.51.100.49')).ok, true, 'o PIN do bootstrap entra');
  assert.equal(auditRows(db).filter((e) => e.kind === 'bootstrap_recovery').length, 1, 'o evento foi registrado');
});

test('achado 6: leitura sem admin não devolve cadastro nem texto da conta', () => {
  const p = (changes = {}) => ({ ...structuredClone(DEFAULT_INPUT), ...changes });
  const original = p({
    client: 'Cliente de teste',
    phone: '(91) 90000-0000',
    email: 'cliente@exemplo.com',
    document: '000.000.000-00',
    address: 'Rua de teste, 123',
    consumerUnit: '12345678',
    billText: 'TEXTO INTEGRAL DA CONTA DE LUZ',
    billAnalysis: { special: false, document: '000.000.000-00', consumerUnit: '12345678', address: 'Rua de teste, 123', total: 450, consumption: 409, recurringTotal: 450, reference: '11/2026', accountCode: '3000000000', items: [], history: [] },
    billAnalyses: [{ special: false, items: [] }],
  });
  const safe = clientSafeProject(original);
  const before = calculate(original);
  const after = calculate(safe);
  assert.ok(Math.abs(before.price - after.price) < 1e-8);
  assert.equal(before.installment, after.installment);
  assert.deepEqual(before.generation, after.generation);
  for (const key of ['phone', 'email', 'document', 'address', 'consumerUnit', 'billText']) {
    assert.equal(safe[key], '', `leitura sem admin não pode devolver ${key}`);
  }
  // A conta de referência atravessa só na forma mínima (total/consumo/período);
  // cadastro, identificadores e texto integral ficam fora. A conta de
  // comparação não atravessa: o resumo pré-calculado a substitui.
  assert.equal(safe.billAnalysis.total, 450);
  assert.equal(safe.billAnalysis.consumption, 409);
  assert.equal(safe.billAnalysis.reference, '11/2026');
  assert.equal(safe.billAnalysis.document, '');
  assert.equal(safe.billAnalysis.consumerUnit, '');
  assert.equal(safe.billAnalysis.accountCode, '');
  assert.equal(safe.billAnalysis.address, '');
  assert.deepEqual(safe.billAnalysis.items, []);
  assert.deepEqual(safe.billAnalysis.history, []);
  assert.deepEqual(safe.billAnalyses, []);
  assert.equal(safe.solarComparison, null);
  assert.equal(safe.billComparison.before.total, 450);
  assert.ok(!JSON.stringify(safe).includes('TEXTO INTEGRAL DA CONTA DE LUZ'));
  assert.ok(!JSON.stringify(safe).includes('000.000.000-00'));
  assert.ok(!JSON.stringify(safe).includes('12345678'));
  assert.ok(!JSON.stringify(safe).includes('3000000000'));
  assert.ok(!JSON.stringify(safe).includes('Rua de teste'));
  assert.equal(safe.client, 'Cliente de teste');
  assert.equal(safe.city, original.city);
  assert.equal(safe.billTotal, original.billTotal);
  // Cadastro de cliente vira só nome e cidade.
  const client = publicRecord({
    kind: 'client',
    data: {
      name: 'Cliente de teste', document: '000.000.000-00', phone: '(91) 90000-0000',
      email: 'cliente@exemplo.com', address: 'Rua de teste, 123', consumerUnits: ['12345678'],
      city: 'Ananindeua • PA', lastBillTotal: 450,
    },
  });
  assert.deepEqual(client.data, { name: 'Cliente de teste', city: 'Ananindeua • PA' });
  // Proposta sem admin passa pela mesma minimização.
  const proposal = publicRecord({ kind: 'proposal', data: original });
  assert.equal(proposal.data.phone, '');
  assert.equal(proposal.data.billText, '');
  // Rotas novas de emergência/recuperação são públicas; sessões e alertas exigem sessão.
  assert.equal(isPublicRoute('/api/auth/emergency-unlock', 'POST'), true);
  assert.equal(isPublicRoute('/api/auth/recover', 'POST'), true);
  assert.equal(isPublicRoute('/api/auth/sessions', 'GET'), false);
  assert.equal(isPublicRoute('/api/auth/security-events', 'GET'), false);
});

test('achado 7: recuperação exige segredo e id novo; id reutilizado é recusado', async () => {
  const db = database();
  await seedLegacyGate(db, { bootstrapId: 'a'.repeat(32) });
  const bootstrap = (id) => ({
    salt: 'b'.repeat(64),
    hash: '',
    id,
    ownerEmail: CONFIG.ownerEmail,
    iterations: PIN_ITERATIONS,
  });
  const recover = (over) => recoverCredential(db, CONFIG, KIND, {
    setupSecret: SETUP_SECRET,
    expectedSetupSecret: SETUP_SECRET,
    bootstrap: bootstrap('b'.repeat(32)),
    ip: '203.0.113.60',
    now: NOW,
    ...over,
  });
  const newHash = await pinHash('739204', 'b'.repeat(64), PIN_ITERATIONS);
  // Sem a prova do segredo, nada muda.
  assert.equal((await recover({ setupSecret: 'segredo-errado-teste-000000' })).status, 403);
  assert.equal(readGate(db).bootstrapId, 'a'.repeat(32));
  assert.equal((await login(db, '1234', '203.0.113.61')).ok, true);
  // Mesmo id do gate atual: recusado e registrado.
  const sameId = await recover({ bootstrap: { ...bootstrap('a'.repeat(32)), hash: newHash } });
  assert.equal(sameId.status, 409);
  assert.match(sameId.error, /já foi usado/);
  assert.equal(readGate(db).bootstrapId, 'a'.repeat(32));
  assert.equal(auditRows(db).filter((e) => e.kind === 'bootstrap_recovery_refused').length, 1);
  // Id novo com a prova: substitui o gate, zera sessões e contador.
  await login(db, '1234', '203.0.113.62');
  const recovered = await recover({ bootstrap: { ...bootstrap('b'.repeat(32)), hash: newHash } });
  assert.equal(recovered.ok, true);
  const gate = readGate(db);
  assert.equal(gate.bootstrapId, 'b'.repeat(32));
  assert.equal(gate.hash, newHash);
  assert.equal(gate.failures, 0);
  assert.deepEqual(gate.loginSessions, []);
  assert.deepEqual(gate.sessions, []);
  assert.equal((await login(db, '1234', '203.0.113.63')).status, 403, 'PIN antigo não entra');
  assert.equal((await login(db, '739204', '203.0.113.63')).ok, true, 'PIN do bootstrap entra');
  assert.equal(auditRows(db).filter((e) => e.kind === 'bootstrap_recovery').length, 1);
  // O mesmo id não pode recuperar de novo.
  assert.equal((await recover({ bootstrap: { ...bootstrap('b'.repeat(32)), hash: newHash } })).status, 409);
});

test('achado 7: recuperação sem gate e com e-mail divergente é genérica', async () => {
  const db = database();
  const bootstrap = {
    salt: 'b'.repeat(64),
    hash: await pinHash('739204', 'b'.repeat(64), PIN_ITERATIONS),
    id: 'c'.repeat(32),
    ownerEmail: CONFIG.ownerEmail,
    iterations: PIN_ITERATIONS,
  };
  const noGate = await recoverCredential(db, CONFIG, KIND, {
    setupSecret: SETUP_SECRET,
    expectedSetupSecret: SETUP_SECRET,
    bootstrap,
    ip: '203.0.113.70',
    now: NOW,
  });
  assert.equal(noGate.status, 403);
  assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM solar_records').get().n, 0);
  await seedLegacyGate(db, { bootstrapId: 'a'.repeat(32) });
  const wrongEmail = await recoverCredential(db, CONFIG, KIND, {
    setupSecret: SETUP_SECRET,
    expectedSetupSecret: SETUP_SECRET,
    bootstrap: { ...bootstrap, ownerEmail: 'outra@pessoa.com' },
    ip: '203.0.113.71',
    now: NOW,
  });
  assert.equal(wrongEmail.status, 403);
  assert.equal(readGate(db).bootstrapId, 'a'.repeat(32));
});

// Endurecimento dos caminhos de erro (2026-12-16): em emergencyUnlock e
// recoverCredential, uma falha na devolução da reserva do IP (UPDATE/DELETE
// de releaseIpAttempt) mascarava como 503 a recusa original (403/409). A
// devolução agora é melhor esforço nos 3 caminhos de erro: a recusa
// original é o que volta.
test('desbloqueio de emergência: sem gate devolve 403 mesmo com a devolução da reserva falhando', async () => {
  const db = database();
  const ip = '198.51.100.55';
  // Linha do IP já existente, como nos testes da troca de PIN e do login.
  const hashedIp = await tokenHash(`coopsun-auth-ip:${ip}`);
  db.sql.prepare('INSERT INTO auth_ip_attempts VALUES (?,?,?,?,?)')
    .run(hashedIp, 0, NOW, 0, NOW);
  const failingDb = {
    ...db,
    prepare: (query) => {
      if (typeof query === 'string' && query.startsWith('DELETE FROM auth_ip_attempts')) {
        throw new Error('banco indisponível (simulado)');
      }
      return db.prepare(query);
    },
  };
  const result = await emergencyUnlock(failingDb, CONFIG, KIND, {
    setupSecret: SETUP_SECRET, expectedSetupSecret: SETUP_SECRET, ip, now: NOW,
  });
  assert.equal(result.ok, false, 'a recusa continua sendo uma recusa, não um erro de banco');
  assert.equal(result.status, 403, 'o 403 original é o que volta, não 503');
});

test('recuperação: sem gate devolve 403 mesmo com a devolução da reserva falhando', async () => {
  const db = database();
  const ip = '198.51.100.56';
  const hashedIp = await tokenHash(`coopsun-auth-ip:${ip}`);
  db.sql.prepare('INSERT INTO auth_ip_attempts VALUES (?,?,?,?,?)')
    .run(hashedIp, 0, NOW, 0, NOW);
  const failingDb = {
    ...db,
    prepare: (query) => {
      if (typeof query === 'string' && query.startsWith('DELETE FROM auth_ip_attempts')) {
        throw new Error('banco indisponível (simulado)');
      }
      return db.prepare(query);
    },
  };
  const newHash = await pinHash('739204', 'b'.repeat(64), PIN_ITERATIONS);
  const result = await recoverCredential(failingDb, CONFIG, KIND, {
    setupSecret: SETUP_SECRET,
    expectedSetupSecret: SETUP_SECRET,
    bootstrap: {
      salt: 'b'.repeat(64),
      hash: newHash,
      id: 'b'.repeat(32),
      ownerEmail: CONFIG.ownerEmail,
      iterations: PIN_ITERATIONS,
    },
    ip,
    now: NOW,
  });
  assert.equal(result.ok, false, 'a recusa continua sendo uma recusa, não um erro de banco');
  assert.equal(result.status, 403, 'o 403 original é o que volta, não 503');
});

test('recuperação: bootstrap já usado devolve 409 mesmo com a devolução da reserva falhando', async () => {
  const db = database();
  await seedLegacyGate(db, { bootstrapId: 'a'.repeat(32) });
  const ip = '198.51.100.57';
  const hashedIp = await tokenHash(`coopsun-auth-ip:${ip}`);
  db.sql.prepare('INSERT INTO auth_ip_attempts VALUES (?,?,?,?,?)')
    .run(hashedIp, 0, NOW, 0, NOW);
  const failingDb = {
    ...db,
    prepare: (query) => {
      if (typeof query === 'string' && query.startsWith('DELETE FROM auth_ip_attempts')) {
        throw new Error('banco indisponível (simulado)');
      }
      return db.prepare(query);
    },
  };
  const newHash = await pinHash('739204', 'b'.repeat(64), PIN_ITERATIONS);
  const result = await recoverCredential(failingDb, CONFIG, KIND, {
    setupSecret: SETUP_SECRET,
    expectedSetupSecret: SETUP_SECRET,
    bootstrap: {
      salt: 'b'.repeat(64),
      hash: newHash,
      id: 'a'.repeat(32),
      ownerEmail: CONFIG.ownerEmail,
      iterations: PIN_ITERATIONS,
    },
    ip,
    now: NOW,
  });
  assert.equal(result.ok, false, 'a recusa continua sendo uma recusa, não um erro de banco');
  assert.equal(result.status, 409, 'o 409 original é o que volta, não 503');
  assert.equal(auditRows(db).filter((e) => e.kind === 'bootstrap_recovery_refused').length, 1, 'a recusa foi registrada');
});
