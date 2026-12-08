// Regenera os módulos base64 dos assets do PDF a partir dos arquivos-fonte
// nesta pasta (logo-limpo.png, Poppins-Regular.ttf, Poppins-Bold.ttf).
// Uso: node lib/pdf/assets/build-assets.mjs
// Os módulos gerados são importados por lib/pdf/proposal-pdf.ts; o base64
// funciona igual no teste Node (--experimental-strip-types) e no build vinext,
// sem depender de import de asset binário nem de leitura de disco em runtime.
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const jobs = [
  {file: 'logo-limpo.png', out: 'logo-limpo-base64.ts', name: 'LOGO_LIMPO_PNG_BASE64',
   note: 'Logo canônico CoopSun (592x198), cópia de ~/workspace/targino-energiasolar/video-como-funciona-usina/logo-limpo.png. Nunca usar intro-marca.png/outro-marca.png (logo corrompido "CoopSur").'},
  {file: 'Poppins-Regular.ttf', out: 'poppins-regular-base64.ts', name: 'POPPINS_REGULAR_BASE64',
   note: 'Poppins Regular, fonte oficial Google Fonts (github.com/google/fonts, ofl/poppins), licença OFL 1.1 (OFL.txt nesta pasta).'},
  {file: 'Poppins-Bold.ttf', out: 'poppins-bold-base64.ts', name: 'POPPINS_BOLD_BASE64',
   note: 'Poppins Bold, fonte oficial Google Fonts (github.com/google/fonts, ofl/poppins), licença OFL 1.1 (OFL.txt nesta pasta).'},
];

for (const job of jobs) {
  const bytes = readFileSync(join(dir, job.file));
  const b64 = bytes.toString('base64');
  const chunks = b64.match(/.{1,100}/g) ?? [];
  const body = `// Gerado por build-assets.mjs a partir de ${job.file} (${bytes.length} bytes). Não editar manualmente.\n// ${job.note}\nexport const ${job.name}: string =\n${chunks.map(c => `  '${c}'`).join(' +\n')};\n`;
  writeFileSync(join(dir, job.out), body);
  console.log(`${job.out}: ${bytes.length} bytes -> ${b64.length} chars base64`);
}
