// Ajusta o dist/server/wrangler.json gerado pelo build para o deploy direto
// na Cloudflare: nome do Worker, banco D1 real e variáveis do dono.
// Uso: COOPSUN_D1_DATABASE_ID=<id> node scripts/prepare-cloudflare-deploy.mjs
// O token de leads NÃO entra aqui: é secret (wrangler secret put).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const configPath = new URL('../dist/server/wrangler.json', import.meta.url);
if (!existsSync(configPath)) {
  console.error('dist/server/wrangler.json não encontrado. Rode o build antes (pnpm build).');
  process.exit(1);
}

const databaseId = process.env.COOPSUN_D1_DATABASE_ID || process.argv[2] || '';
if (!databaseId) {
  console.error('Informe o ID do D1: COOPSUN_D1_DATABASE_ID=<id> node scripts/prepare-cloudflare-deploy.mjs');
  console.error('Crie o banco com: wrangler d1 create coopsun-solar');
  process.exit(1);
}

const ownerId = process.env.COOPSUN_OWNER_ID || 'wanderson-targino';
const ownerEmail = process.env.COOPSUN_OWNER_EMAIL || 'wanderson.targino@gmail.com';

const config = JSON.parse(readFileSync(configPath, 'utf8'));
config.name = 'coopsun-solar';
config.d1_databases = [
  {
    binding: 'DB',
    database_name: 'coopsun-solar',
    database_id: databaseId,
    migrations_dir: '../../drizzle',
  },
];
config.vars = {
  ...(config.vars || {}),
  COOPSUN_OWNER_ID: ownerId,
  COOPSUN_OWNER_EMAIL: ownerEmail,
  COOPSUN_LEAD_INTAKE_OWNER_ID: ownerId,
  WHATSAPP_API_ENABLED: 'false',
};
writeFileSync(configPath, JSON.stringify(config));
console.log(`dist/server/wrangler.json pronto: Worker coopsun-solar, D1 ${databaseId}, dono ${ownerId}.`);
console.log('Deploy: wrangler deploy --config dist/server/wrangler.json');
