// Cabeçalhos de segurança da plataforma CoopSun (achado 16 da auditoria
// de segurança de 2026-12-12).
//
// Ponto de aplicação: o Worker (worker/index.ts) envolve TODA resposta
// servida em produção — páginas, API, arquivos — porque é ele quem serve
// a aplicação publicada. O next.config.ts NÃO é o ponto de aplicação:
// o build vinext serve pelo Worker e não há garantia de que os cabeçalhos
// do Next sejam honrados nesse caminho; duplicar a configuração lá só
// criaria uma segunda fonte de verdade que pode divergir.
//
// CSP — diretivas e por que cada uma existe:
// - default-src 'self': nada externo por padrão.
// - script-src 'self' 'unsafe-inline': o Next (RSC) injeta scripts inline
//   no HTML servido; sem 'unsafe-inline' a hidratação quebra. LIMITAÇÃO
//   conhecida: sem nonce por enquanto; endurecer para nonce exige reescrever
//   o HTML no Worker e é trabalho futuro, não desta leva.
// - style-src 'self' 'unsafe-inline' https://fonts.googleapis.com: o
//   gráfico (components/ui/chart.tsx) injeta <style> inline e o
//   globals.css importa a folha do Google Fonts.
// - font-src 'self' https://fonts.gstatic.com: arquivos das fontes DM Sans
//   e Manrope servidos pelo Google Fonts.
// - img-src 'self' data: blob:: imagens do acervo em /proposal/*, prévia
//   da conta lida localmente (data:/blob:) e downloads por blob:.
// - connect-src 'self': o navegador só fala com /api/*; ANEEL/PVGIS e
//   fornecedores são buscados no servidor, nunca no navegador.
// - worker-src 'self' blob:: tesseract.js (/ocr/worker.min.js) e pdf.js
//   (/pdf.worker.min.mjs), ambos mesma origem.
// - frame-ancestors 'none' (+ X-Frame-Options DENY): login e proposta
//   pública não podem ser embutidos em iframe de terceiros.
// - form-action 'self', base-uri 'self', object-src 'none': reduzem
//   superfície de injeção e plugins legados.
//
// HSTS só tem efeito sobre HTTPS (o navegador o ignora em http:// local);
// em produção o Worker serve HTTPS. O valor não inclui `preload`.

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ');

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};

// Aplica os cabeçalhos a uma resposta sem tocar nos demais cabeçalhos que
// a rota já definiu (Cache-Control, Content-Type, Content-Disposition...).
// Um Content-Security-Policy já definido pela rota é preservado, para uma
// rota poder restringir ainda mais a própria resposta.
export function applySecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
