import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  LEGACY_PIN_ITERATIONS,
  PIN_ITERATIONS,
  pinHash,
  tokenHash,
  validCredential,
  validNewCredential,
} from '../lib/admin-pin.ts';
import { authStatusForClient, clientIpFromHeaders } from '../lib/owner-auth.ts';
import { attemptLogin, attemptUnlock, changeCredential, setupCredential } from '../lib/owner-login.ts';

// Correções dos achados 1, 2 e 3 da auditoria de segurança de 2026-12-12.
// Todos os PINs, e-mails, IPs e segredos abaixo são fictícios de teste.
const CONFIG = { ownerId: 'dono-teste', ownerEmail: 'dono@exemplo.com' };
const KIND = 'admin_access';
const NOW = 1_700_000_000_000;
const SETUP_SECRET = 'segredo-bootstrap-teste-123456';

// Adaptador D1 sobre SQLite em memória, com latência artificial antes de
// cada escrita para as requisições paralelas se intercalarem de verdade.
function database() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(`CREATE TABLE solar_records(id TEXT PRIMARY KEY,owner_id TEXT,kind TEXT,payload TEXT,revision INTEGER,created_at TEXT,updated_at TEXT);`);
  const migration = readFileSync(new URL('../drizzle/0004_auth_ip_attempts.sql', import.meta.url), 'utf8')
    .replaceAll('--> statement-breakpoint', ';');
  sql.exec(migration);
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

async function seedLegacyGate(db, { pin = '1234', failures = 0, lockedUntil = 0 } = {}) {
  const salt = 'a'.repeat(64);
  const gate = {
    salt,
    hash: await pinHash(pin, salt), // legado: 100 mil iterações, sem campo iterations
    failures,
    lockedUntil,
    sessions: [],
    loginSessions: [],
  };
  db.sql.prepare('INSERT INTO solar_records VALUES (?,?,?,?,1,?,?)')
    .run(`admin_${CONFIG.ownerId}`, CONFIG.ownerId, KIND, JSON.stringify(gate), '2026-01-01', '2026-01-01');
  return gate;
}
const readGate = (db) => JSON.parse(db.sql.prepare('SELECT payload FROM solar_records WHERE id=?').get(`admin_${CONFIG.ownerId}`).payload);
const login = (db, credential, ip, now = NOW, email = CONFIG.ownerEmail) =>
  attemptLogin(db, CONFIG, KIND, { email, credential, ip, now });

// Conta comandos de escrita executados (INSERT/UPDATE/DELETE), para provar
// que insistir depois do bloqueio do IP não gera flood de escritas.
function countingWrites(db, counter) {
  return {
    prepare: (sqlText) => {
      const statement = db.prepare(sqlText);
      const originalBind = statement.bind.bind(statement);
      statement.bind = (...values) => {
        const bound = originalBind(...values);
        for (const method of ['first', 'run', 'all']) {
          const original = bound[method].bind(bound);
          bound[method] = async (...args) => {
            if (/^\s*(INSERT|UPDATE|DELETE)/i.test(sqlText)) counter.writes++;
            return original(...args);
          };
        }
        return bound;
      };
      return statement;
    },
  };
}

test('achado 1: lote paralelo de PINs errados não fura o bloqueio de 5', async () => {
  const db = database();
  await seedLegacyGate(db);
  const attempts = Array.from({ length: 50 }, (_, i) => login(db, '9999', `203.0.113.${i}`));
  const results = await Promise.all(attempts);
  assert.equal(results.some((r) => r.ok), false);
  // Resposta uniforme: só 403 (avaliada) ou 429 (bloqueio/excedente), nunca 409.
  assert.ok(results.every((r) => r.status === 403 || r.status === 429),
    `statuses inesperados: ${[...new Set(results.map((r) => r.status))]}`);
  const gate = readGate(db);
  assert.ok(gate.failures >= 5, `contador deveria ter contado as falhas, veio ${gate.failures}`);
  assert.ok(gate.lockedUntil > NOW, 'bloqueio deveria estar gravado');
  // Nem o PIN certo entra durante o bloqueio.
  const correct = await login(db, '1234', '203.0.113.250');
  assert.deepEqual([correct.ok, correct.status], [false, 429]);
});

test('achado 1: PIN certo em reserva excedente recebe o mesmo 429 do errado (sem oráculo)', async () => {
  const db = database();
  // Contador já no limite sem bloqueio gravado (ex.: queda entre escritas):
  // a próxima reserva excede e não avalia a credencial, certa ou errada.
  await seedLegacyGate(db, { failures: 5, lockedUntil: 0 });
  const correct = await login(db, '1234', '203.0.113.1');
  assert.deepEqual([correct.ok, correct.status], [false, 429]);
  assert.ok(readGate(db).lockedUntil > NOW, 'reserva excedente grava o bloqueio');
  const wrong = await login(db, '9999', '203.0.113.2');
  assert.deepEqual([wrong.ok, wrong.status], [false, 429]);
  assert.equal(correct.error, wrong.error);
});

test('achado 1: uso legítimo — 4 erros, acerto zera; 5 erros bloqueiam 15 min e depois libera', async () => {
  const db = database();
  await seedLegacyGate(db);
  for (let i = 0; i < 4; i++) assert.equal((await login(db, '9999', '198.51.100.7')).status, 403);
  assert.equal((await login(db, '1234', '198.51.100.7')).ok, true);
  assert.equal(readGate(db).failures, 0);
  for (let i = 0; i < 4; i++) assert.equal((await login(db, '9999', '198.51.100.7')).status, 403);
  assert.equal((await login(db, '9999', '198.51.100.7')).status, 429);
  assert.equal((await login(db, '1234', '198.51.100.7', NOW + 60_000)).status, 429);
  const after = await login(db, '1234', '198.51.100.7', NOW + 16 * 60_000);
  assert.equal(after.ok, true);
  assert.equal(readGate(db).failures, 0);
});

test('achado 1: limite por IP recusa antes de tocar o contador global', async () => {
  const db = database();
  await seedLegacyGate(db);
  for (let i = 0; i < 5; i++) await login(db, '9999', '198.51.100.9');
  const before = readGate(db);
  assert.equal(before.failures, 5);
  // Mesmo IP, agora com o PIN certo: recusado pelo limite do IP, sem
  // incrementar nem renovar o bloqueio global.
  const sameIp = await login(db, '1234', '198.51.100.9', NOW + 60_000);
  assert.equal(sameIp.status, 429);
  const after = readGate(db);
  assert.equal(after.failures, before.failures);
  assert.equal(after.lockedUntil, before.lockedUntil);
  // Outro IP durante o bloqueio global também recebe 429 e a tentativa
  // CONTA no limite do IP dele (ressalva da revisão: reserva nunca é
  // devolvida sem prova do segredo de bootstrap).
  const otherIp = await login(db, '1234', '198.51.100.10', NOW + 60_000);
  assert.equal(otherIp.status, 429);
  const ipRows = db.sql.prepare('SELECT COUNT(*) AS n FROM auth_ip_attempts').get().n;
  assert.equal(ipRows, 2);
  // Só o hash do IP é gravado.
  const stored = JSON.stringify(db.sql.prepare('SELECT * FROM auth_ip_attempts').all());
  assert.equal(stored.includes('198.51.100.9'), false);
});

test('achado 1: IP vem só do cabeçalho da Cloudflare; X-Forwarded-For é ignorado', () => {
  const headers = (map) => ({ get: (name) => map[name] ?? null });
  assert.equal(clientIpFromHeaders(headers({ 'cf-connecting-ip': '203.0.113.5' })), '203.0.113.5');
  assert.equal(clientIpFromHeaders(headers({ 'x-forwarded-for': '203.0.113.5' })), 'desconhecido');
  assert.equal(clientIpFromHeaders(headers({})), 'desconhecido');
  assert.equal(clientIpFromHeaders(headers({ 'cf-connecting-ip': 'a, b' })), 'desconhecido');
});

test('achado 1: falha de escrita do bloqueio não é ignorada e fecha a porta', async () => {
  const db = database();
  await seedLegacyGate(db, { failures: 4 });
  let sabotage = true;
  const flaky = {
    prepare: (sqlText) => {
      const statement = db.prepare(sqlText);
      if (sabotage && sqlText.includes("COALESCE(json_extract(payload, '$.failures'), 0) >=")) {
        const originalBind = statement.bind.bind(statement);
        statement.bind = (...values) => {
          const bound = originalBind(...values);
          bound.first = async () => { sabotage = false; throw new Error('D1 indisponível (teste)'); };
          return bound;
        };
      }
      return statement;
    },
  };
  await assert.rejects(() => login(flaky, '9999', '203.0.113.9'), /D1 indisponível/);
  // A reserva já contou a 5ª falha: mesmo sem o bloqueio gravado, o PIN
  // certo não entra (reserva excedente) e o bloqueio acaba gravado.
  assert.equal(readGate(db).failures, 5);
  const correct = await login(db, '1234', '203.0.113.10');
  assert.equal(correct.status, 429);
  assert.ok(readGate(db).lockedUntil > NOW);
});

test('achado 2: primeiro acesso exige segredo de bootstrap e status não revela configured', async () => {
  const db = database();
  const setup = (over) => setupCredential(db, CONFIG, KIND, {
    email: CONFIG.ownerEmail,
    credential: '739204',
    confirmation: '739204',
    setupSecret: SETUP_SECRET,
    expectedSetupSecret: SETUP_SECRET,
    ip: '203.0.113.20',
    now: NOW,
    ...over,
  });
  assert.equal((await setup({ setupSecret: undefined, ip: '203.0.113.21' })).status, 403);
  assert.equal((await setup({ setupSecret: 'segredo-errado-teste-000000', ip: '203.0.113.22' })).status, 403);
  assert.equal((await setup({ expectedSetupSecret: undefined, ip: '203.0.113.23' })).status, 403);
  assert.equal((await setup({ email: 'outra@pessoa.com', ip: '203.0.113.24' })).status, 403);
  assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM solar_records').get().n, 0);
  // Com prova forte, PIN curto continua recusado (achado 3).
  assert.equal((await setup({ credential: '1234', confirmation: '1234' })).status, 400);
  const created = await setup({});
  assert.equal(created.ok, true);
  assert.equal(readGate(db).iterations, PIN_ITERATIONS);
  // Já configurado: sem segredo, resposta genérica; com segredo, 409 claro.
  assert.equal((await setup({ setupSecret: 'segredo-errado-teste-000000', ip: '203.0.113.25' })).status, 403);
  assert.equal((await setup({ ip: '203.0.113.26' })).status, 409);
  assert.equal((await login(db, '739204', '203.0.113.27')).ok, true);
  // Status público não carrega configured/lockedUntil sem autenticação.
  const publicStatus = authStatusForClient({ configured: true, authenticated: false, adminUnlocked: false, lockedUntil: NOW });
  assert.deepEqual(publicStatus, { authenticated: false, adminUnlocked: false });
  const privateStatus = authStatusForClient({ configured: true, authenticated: true, adminUnlocked: true, lockedUntil: 0 });
  assert.equal(privateStatus.configured, true);
});

test('achado 3: PIN legado de 4 dígitos autentica e desbloqueia; troca exige padrão novo', async () => {
  const db = database();
  await seedLegacyGate(db);
  assert.equal((await login(db, '1234', '198.51.100.20')).ok, true);
  const unlock = await attemptUnlock(db, CONFIG, KIND, { credential: '1234', ip: '198.51.100.20', now: NOW });
  assert.equal(unlock.ok, true);
  const change = (over) => changeCredential(db, CONFIG, KIND, {
    currentCredential: '1234',
    newCredential: '739204',
    confirmation: '739204',
    ip: '198.51.100.20',
    currentSessionHash: 'f'.repeat(64),
    currentAdminHash: 'e'.repeat(64),
    now: NOW,
    ...over,
  });
  assert.equal((await change({ newCredential: '4321', confirmation: '4321' })).status, 400);
  assert.equal((await change({ newCredential: '73920', confirmation: '73920' })).status, 400); // fronteira: 5 dígitos
  assert.equal((await change({ currentCredential: '9999' })).status, 403);
  assert.equal((await change({})).ok, true);
  const gate = readGate(db);
  assert.equal(gate.iterations, PIN_ITERATIONS);
  assert.equal(gate.failures, 0);
  // Outras sessões revogadas; a atual continua.
  assert.deepEqual(gate.loginSessions.map((s) => s.hash), ['f'.repeat(64)]);
  assert.deepEqual(gate.sessions.map((s) => s.hash), ['e'.repeat(64)]);
  assert.equal((await login(db, '1234', '198.51.100.21')).status, 403);
  assert.equal((await login(db, '739204', '198.51.100.21')).ok, true);
  // Troca para senha também funciona e autentica.
  assert.equal((await change({
    currentCredential: '739204',
    newCredential: 'senha-teste-longa',
    confirmation: 'senha-teste-longa',
  })).ok, true);
  assert.equal((await login(db, 'senha-teste-longa', '198.51.100.22')).ok, true);
});

test('achado 3: política de credencial nova e iterações gravadas junto ao hash', async () => {
  assert.equal(validNewCredential('739204'), true);
  assert.equal(validNewCredential('739204815063'), true);
  assert.equal(validNewCredential('1234'), false);
  assert.equal(validNewCredential('73920'), false); // fronteira: 5 dígitos ainda é curto
  assert.equal(validNewCredential('111111'), false);
  assert.equal(validNewCredential('1234567890123'), false);
  assert.equal(validNewCredential('senha-teste'), true);
  assert.equal(validNewCredential('curta1'), false);
  assert.equal(validCredential('1234'), true); // legado pode ser apresentado
  assert.equal(validCredential('123'), false);
  assert.ok(PIN_ITERATIONS > LEGACY_PIN_ITERATIONS);
  const salt = 'b'.repeat(64);
  const legacy = await pinHash('1234', salt);
  assert.equal(legacy, await pinHash('1234', salt, LEGACY_PIN_ITERATIONS));
  assert.notEqual(legacy, await pinHash('1234', salt, PIN_ITERATIONS));
});

test('ressalva 1: sem gate, mesmo IP recebe 429 após o limite e não escreve depois do bloqueio', async () => {
  const db = database(); // nenhum gate: acesso ainda não configurado
  const counter = { writes: 0 };
  const counted = countingWrites(db, counter);
  const statuses = [];
  let writesAtLimit = 0;
  for (let i = 0; i < 8; i++) {
    statuses.push((await login(counted, '9999', '203.0.113.40')).status);
    if (i === 4) writesAtLimit = counter.writes;
  }
  assert.deepEqual(statuses, [403, 403, 403, 403, 429, 429, 429, 429]);
  // A linha do IP existe e parou no limite: tentativas 6 a 8 nem escrevem.
  const row = db.sql.prepare('SELECT failures, locked_until FROM auth_ip_attempts').get();
  assert.equal(row.failures, 5);
  assert.ok(row.locked_until > NOW);
  assert.equal(counter.writes, writesAtLimit, 'insistência após o bloqueio do IP não pode escrever');
  assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM solar_records').get().n, 0);
});

test('ressalva 1: padrão de respostas não distingue sem gate de com gate para o mesmo IP', async () => {
  const semGate = database();
  const comGate = database();
  await seedLegacyGate(comGate);
  const pattern = async (db) => {
    const seen = [];
    for (let i = 0; i < 8; i++) {
      const result = await login(db, '9999', '203.0.113.41');
      seen.push([result.status, result.error]);
    }
    return seen;
  };
  assert.deepEqual(await pattern(semGate), await pattern(comGate));
});

test('ressalva 1: durante o bloqueio global, tentativas contam no IP, viram 429 do IP e param de escrever', async () => {
  const db = database();
  await seedLegacyGate(db, { failures: 5, lockedUntil: NOW + 60_000 });
  const counter = { writes: 0 };
  const counted = countingWrites(db, counter);
  const statuses = [];
  let writesAtLimit = 0;
  for (let i = 0; i < 10; i++) {
    // Nem o PIN certo entra durante o bloqueio global.
    statuses.push((await login(counted, '1234', '203.0.113.42')).status);
    if (i === 4) writesAtLimit = counter.writes;
  }
  assert.deepEqual(statuses, Array(10).fill(429));
  const row = db.sql.prepare('SELECT failures, locked_until FROM auth_ip_attempts').get();
  assert.equal(row.failures, 5);
  assert.ok(row.locked_until > NOW, 'o IP que insistiu fica bloqueado pelo próprio limite');
  assert.equal(counter.writes, writesAtLimit, 'depois do bloqueio do IP, nenhuma escrita nova');
  // Bloqueio global expirou: outro IP entra normalmente; o IP que insistiu
  // continua no bloqueio dele (15 min), sem prorrogar o global.
  assert.equal((await login(db, '1234', '203.0.113.43', NOW + 61_000)).ok, true);
  assert.equal((await login(db, '1234', '203.0.113.42', NOW + 61_000)).status, 429);
});

test('ressalva 1: primeiro acesso sem prova do segredo também morde no limite do IP', async () => {
  const db = database();
  const statuses = [];
  for (let i = 0; i < 7; i++) {
    const result = await setupCredential(db, CONFIG, KIND, {
      email: CONFIG.ownerEmail,
      credential: '739204',
      confirmation: '739204',
      setupSecret: 'segredo-errado-teste-000000',
      expectedSetupSecret: SETUP_SECRET,
      ip: '203.0.113.44',
      now: NOW,
    });
    statuses.push(result.status);
  }
  assert.deepEqual(statuses, [403, 403, 403, 403, 429, 429, 429]);
  assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM solar_records').get().n, 0);
});

test('ressalva 2: credenciais fracas óbvias são recusadas; fortes continuam aceitas', () => {
  const weak = [
    '123456', '012345', '654321', '789012', '098765', '123456789012',
    '111111', '121212', '123123', 'aaaaaaaa', 'abcdefgh', 'fedcba98',
    'qwerty123', 'asdfghjkl', 'senha123', 'senha1234', 'password123',
    'admin123', 'coopsun123', 'wanderson123', 'targino2026',
    '        ', 'abcd    ', '       a', 'minha123456', 'abcabcabc',
  ];
  for (const credential of weak) {
    assert.equal(validNewCredential(credential), false, `deveria recusar ${JSON.stringify(credential)}`);
  }
  const strong = ['739204', '739204815063', 'senha-teste', 'minha frase forte', 'cavalo-bateria-grampo'];
  for (const credential of strong) {
    assert.equal(validNewCredential(credential), true, `deveria aceitar ${JSON.stringify(credential)}`);
  }
});

test('ressalva 2: fraca é recusada na definição e na troca, com mensagem clara; forte entra', async () => {
  const db = database();
  const setup = (credential) => setupCredential(db, CONFIG, KIND, {
    email: CONFIG.ownerEmail,
    credential,
    confirmation: credential,
    setupSecret: SETUP_SECRET,
    expectedSetupSecret: SETUP_SECRET,
    ip: '203.0.113.45',
    now: NOW,
  });
  for (const weak of ['123456', 'senha123', 'aaaaaaaa']) {
    const refused = await setup(weak);
    assert.equal(refused.status, 400);
    assert.match(refused.error, /sequências óbvias/);
  }
  // Quem provou o segredo corrige e define a forte sem ficar trancado.
  assert.equal((await setup('739204')).ok, true);
  const change = (newCredential) => changeCredential(db, CONFIG, KIND, {
    currentCredential: '739204',
    newCredential,
    confirmation: newCredential,
    ip: '203.0.113.45',
    currentSessionHash: 'f'.repeat(64),
    currentAdminHash: 'e'.repeat(64),
    now: NOW,
  });
  const hashBefore = readGate(db).hash;
  for (const weak of ['012345', 'qwerty123', '        ']) {
    const refused = await change(weak);
    assert.equal(refused.status, 400);
    assert.match(refused.error, /senhas comuns/);
  }
  assert.equal(readGate(db).hash, hashBefore, 'troca recusada não altera a credencial');
  assert.equal((await change('cavalo-bateria-grampo')).ok, true);
  assert.equal((await login(db, 'cavalo-bateria-grampo', '203.0.113.46')).ok, true);
});

// Falha análoga à da troca de PIN e do login (2026-12-16): em setupCredential,
// uma falha na limpeza pós-sucesso (DELETE da reserva do IP) mascarava como
// 503 uma configuração cujo acesso já tinha sido criado. A limpeza agora é
// melhor esforço: mesmo com o DELETE falhando, o sucesso é devolvido.
test('primeiro acesso: falha na limpeza da reserva do IP não desfaz a configuração', async () => {
  const db = database();
  const ip = '198.51.100.46';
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
  const result = await setupCredential(failingDb, CONFIG, KIND, {
    email: CONFIG.ownerEmail,
    credential: '739204',
    confirmation: '739204',
    setupSecret: SETUP_SECRET,
    expectedSetupSecret: SETUP_SECRET,
    ip,
    now: NOW,
  });
  assert.equal(result.ok, true, 'a configuração com o acesso já criado não pode virar erro por causa da limpeza');
  assert.equal(typeof result.sessionToken, 'string');
  assert.equal(typeof result.adminToken, 'string');
  assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM solar_records').get().n, 1, 'o gate foi gravado');
  assert.equal(readGate(db).sessions.length, 1, 'a sessão de admin foi gravada');
});

// Endurecimento dos caminhos de erro (2026-12-16): em setupCredential, uma
// falha na devolução da reserva do IP (UPDATE/DELETE de releaseIpAttempt)
// mascarava como 503 a recusa original (400/409). A devolução agora é
// melhor esforço nos 4 caminhos de erro: a recusa original é o que volta.
test('primeiro acesso: credencial fraca devolve 400 mesmo com a devolução da reserva falhando', async () => {
  const db = database();
  const ip = '198.51.100.50';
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
  const result = await setupCredential(failingDb, CONFIG, KIND, {
    email: CONFIG.ownerEmail,
    credential: '12345',
    confirmation: '12345',
    setupSecret: SETUP_SECRET,
    expectedSetupSecret: SETUP_SECRET,
    ip,
    now: NOW,
  });
  assert.equal(result.ok, false, 'a recusa continua sendo uma recusa, não um erro de banco');
  assert.equal(result.status, 400, 'o 400 original é o que volta, não 503');
});

test('primeiro acesso: confirmação divergente devolve 400 mesmo com a devolução da reserva falhando', async () => {
  const db = database();
  const ip = '198.51.100.51';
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
  const result = await setupCredential(failingDb, CONFIG, KIND, {
    email: CONFIG.ownerEmail,
    credential: '739204',
    confirmation: '739205',
    setupSecret: SETUP_SECRET,
    expectedSetupSecret: SETUP_SECRET,
    ip,
    now: NOW,
  });
  assert.equal(result.ok, false, 'a recusa continua sendo uma recusa, não um erro de banco');
  assert.equal(result.status, 400, 'o 400 original é o que volta, não 503');
});

test('primeiro acesso: acesso já configurado devolve 409 mesmo com a devolução da reserva falhando', async () => {
  const db = database();
  await seedLegacyGate(db);
  const ip = '198.51.100.52';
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
  const result = await setupCredential(failingDb, CONFIG, KIND, {
    email: CONFIG.ownerEmail,
    credential: '739204',
    confirmation: '739204',
    setupSecret: SETUP_SECRET,
    expectedSetupSecret: SETUP_SECRET,
    ip,
    now: NOW,
  });
  assert.equal(result.ok, false, 'a recusa continua sendo uma recusa, não um erro de banco');
  assert.equal(result.status, 409, 'o 409 original é o que volta, não 503');
});

test('primeiro acesso: configurado em outra sessão devolve 409 mesmo com a devolução da reserva falhando', async () => {
  const db = database();
  // Linha com o mesmo id do gate mas outro kind: readGateRow não a vê, e o
  // INSERT conflita na chave — o caminho de corrida que devolve 409.
  db.sql.prepare('INSERT INTO solar_records VALUES (?,?,?,?,1,?,?)')
    .run(`admin_${CONFIG.ownerId}`, CONFIG.ownerId, 'outro_kind', '{}', '2026-01-01', '2026-01-01');
  const ip = '198.51.100.53';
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
  const result = await setupCredential(failingDb, CONFIG, KIND, {
    email: CONFIG.ownerEmail,
    credential: '739204',
    confirmation: '739204',
    setupSecret: SETUP_SECRET,
    expectedSetupSecret: SETUP_SECRET,
    ip,
    now: NOW,
  });
  assert.equal(result.ok, false, 'a recusa continua sendo uma recusa, não um erro de banco');
  assert.equal(result.status, 409, 'o 409 original é o que volta, não 503');
});

test('primeiro acesso: credencial fraca devolve 400 mesmo com o UPDATE da devolução falhando', async () => {
  const db = database();
  const ip = '198.51.100.54';
  const hashedIp = await tokenHash(`coopsun-auth-ip:${ip}`);
  db.sql.prepare('INSERT INTO auth_ip_attempts VALUES (?,?,?,?,?)')
    .run(hashedIp, 0, NOW, 0, NOW);
  // A devolução tem dois comandos (UPDATE e DELETE): o teste anterior cobre
  // o DELETE; este cobre o UPDATE. O upsert da reserva é INSERT, então a
  // reserva não é afetada pelo filtro.
  const failingDb = {
    ...db,
    prepare: (query) => {
      if (typeof query === 'string' && query.startsWith('UPDATE auth_ip_attempts')) {
        throw new Error('banco indisponível (simulado)');
      }
      return db.prepare(query);
    },
  };
  const result = await setupCredential(failingDb, CONFIG, KIND, {
    email: CONFIG.ownerEmail,
    credential: '12345',
    confirmation: '12345',
    setupSecret: SETUP_SECRET,
    expectedSetupSecret: SETUP_SECRET,
    ip,
    now: NOW,
  });
  assert.equal(result.ok, false, 'a recusa continua sendo uma recusa, não um erro de banco');
  assert.equal(result.status, 400, 'o 400 original é o que volta, não 503');
});
