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

// Política para definir/trocar a credencial daqui em diante.
export const validNewCredential = (value: unknown): value is string => {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value)) return false;
  if (/^\d+$/.test(value)) return value.length >= 6 && value.length <= 12 && !/^(\d)\1+$/.test(value);
  return value.length >= 8 && value.length <= 128;
};

export const NEW_CREDENTIAL_MESSAGE =
  'Use um PIN de 6 a 12 dígitos (sem repetir o mesmo dígito) ou uma senha de pelo menos 8 caracteres.';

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
