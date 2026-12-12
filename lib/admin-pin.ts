// Credencial do dono (PIN ou senha) e primitivas de hash.
//
// Transição do achado 3 da auditoria de 2026-12-12:
// - O PIN legado de 4 dígitos continua autenticando: hashes antigos foram
//   gerados com LEGACY_PIN_ITERATIONS e o gate guarda as iterações usadas
//   (gates sem o campo são legados). Ninguém fica trancado fora.
// - Definição/troca nova exige PIN de 6 a 12 dígitos OU senha de 8 a 128
//   caracteres, com PIN_ITERATIONS (600 mil, recomendação OWASP para
//   PBKDF2-HMAC-SHA-256). As iterações ficam gravadas junto ao hash no gate,
//   então subir o padrão no futuro não quebra hashes existentes.
const encoder = new TextEncoder();

export const LEGACY_PIN_ITERATIONS = 100000;
export const PIN_ITERATIONS = 600000;

// Formato legado (só para reconhecer gates antigos; não usar em definição nova).
export const validPin = (pin: unknown): pin is string => typeof pin === 'string' && /^\d{4}$/.test(pin);

// O que pode ser apresentado no login/desbloqueio: inclui o PIN legado de
// 4 dígitos e qualquer credencial nova. Limites evitam custo de hash abusivo.
export const validCredential = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= 4 && value.length <= 128 && !/[\u0000-\u001f\u007f]/.test(value);

// Política para definir/trocar a credencial daqui em diante. Além do
// tamanho, recusa as fracas óbvias (ressalva da revisão de 2026-12-12):
// sequência crescente/decrescente (inclusive com volta 9→0 no PIN e trecho
// de teclado), repetição do mesmo caractere ou de um bloco curto, só
// espaços e credenciais comuns — incluindo variações com a marca e o nome
// do dono já presentes no código (owner-auth.ts). Vale só para
// definição/troca: o PIN legado continua autenticando via validCredential.
const COMMON_CREDENTIALS = new Set([
  'senha', 'senhasenha', 'minhasenha', 'password', 'passw0rd', 'admin',
  'administrador', 'qwerty', 'abc123', 'brasil', 'futebol', 'usuario',
  'login', 'welcome', 'letmein', 'master', 'secret', 'segredo',
  'energiasolar', 'solar', 'coopsun', 'wanderson', 'targino',
]);
// Base comum seguida só de dígitos (senha123, admin2026, qwerty123…).
const COMMON_WITH_DIGITS =
  /^(senha|password|passw0rd|admin|administrador|qwerty|abc|brasil|futebol|usuario|login|welcome|letmein|master|secret|segredo|solar)\d+$/;
// Marca/dono em qualquer posição da credencial normalizada (coopsun2026,
// wanderson.solar, targino123…): quem tenta adivinhar começa por aí.
const BRAND_TOKENS = ['coopsun', 'wanderson', 'targino'];
const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890'];

// Trecho consecutivo crescente ou decrescente de 6+ caracteres (abcdef,
// 123456 dentro de uma senha maior, fedcba…). No PIN, a volta 9→0/0→9
// também conta como sequência (789012, 098765).
function hasObviousSequence(value: string, numeric: boolean): boolean {
  const step = (a: string, b: string) =>
    numeric ? (Number(b) - Number(a) + 10) % 10 : b.charCodeAt(0) - a.charCodeAt(0);
  let ascending = 1;
  let descending = 1;
  for (let i = 1; i < value.length; i++) {
    const diff = step(value[i - 1], value[i]);
    ascending = diff === 1 ? ascending + 1 : 1;
    descending = diff === (numeric ? 9 : -1) ? descending + 1 : 1;
    if (ascending >= 6 || descending >= 6) return true;
  }
  // PIN inteiro em sequência curta não existe (mínimo 6), mas senha de
  // letras pode ser a sequência inteira abaixo do trecho de 6? Não: senha
  // exige 8+, então o trecho de 6 já cobre a sequência inteira.
  return false;
}

function hasKeyboardRun(normalized: string): boolean {
  for (let i = 0; i + 6 <= normalized.length; i++) {
    const window = normalized.slice(i, i + 6);
    if (KEYBOARD_ROWS.some((row) => row.includes(window) || [...row].reverse().join('').includes(window))) {
      return true;
    }
  }
  return false;
}

// Repetição de bloco curto (121212, abcabcabc, 123123): o bloco inteiro
// repetido até fechar o comprimento.
function isRepeatedBlock(value: string): boolean {
  for (let size = 1; size * 2 <= value.length; size++) {
    if (value.length % size === 0 && value.slice(0, size).repeat(value.length / size) === value) return true;
  }
  return false;
}

export const validNewCredential = (value: unknown): value is string => {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value)) return false;
  const trimmed = value.trim();
  if (/^\d+$/.test(value)) {
    if (value.length < 6 || value.length > 12) return false;
    if (hasObviousSequence(value, true) || isRepeatedBlock(value)) return false;
    return true;
  }
  // Senha: o que conta é o conteúdo sem espaços das bordas — 8 espaços, ou
  // espaços inflando uma senha curta, não passam.
  if (trimmed.length < 8 || value.length > 128) return false;
  const lower = trimmed.toLowerCase();
  if (isRepeatedBlock(lower)) return false;
  if (hasObviousSequence(lower, false)) return false;
  const normalized = lower.replace(/[^a-z0-9]/g, '');
  if (hasKeyboardRun(normalized)) return false;
  if (COMMON_CREDENTIALS.has(normalized) || COMMON_WITH_DIGITS.test(normalized)) return false;
  if (BRAND_TOKENS.some((token) => normalized.includes(token))) return false;
  return true;
};

export const NEW_CREDENTIAL_MESSAGE =
  'Use um PIN de 6 a 12 dígitos ou uma senha de pelo menos 8 caracteres, sem sequências óbvias (como 123456), repetições do mesmo caractere ou senhas comuns.';

export const randomToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) => v.toString(16).padStart(2, '0')).join('');

export async function tokenHash(token: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(token))), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');
}

// O padrão é o legado de propósito: qualquer chamada antiga sem iterações
// continua conferindo hashes existentes. Definições novas passam PIN_ITERATIONS.
export async function pinHash(pin: string, salt: string, iterations: number = LEGACY_PIN_ITERATIONS) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: encoder.encode(salt), iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits), (v) => v.toString(16).padStart(2, '0')).join('');
}

export function equalHashes(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Comparação de segredo em tempo constante (via hash dos dois lados, para o
// comprimento também não vazar). Segredo esperado ausente/curto falha fechado.
export async function secretMatches(provided: unknown, expected: unknown): Promise<boolean> {
  if (typeof expected !== 'string' || expected.length < 24) return false;
  if (typeof provided !== 'string' || provided.length === 0 || provided.length > 512) return false;
  const [a, b] = await Promise.all([tokenHash(provided), tokenHash(expected)]);
  return equalHashes(a, b);
}
