import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {allowedWorkspacePath,collectWorkspaceFiles,createWorkspaceArchive,findSecret} from '../scripts/claude-workspace.mjs';

function fixture(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'coopsun-workspace-test-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const write=(name,content)=>{
    const filename=path.join(root,name);fs.mkdirSync(path.dirname(filename),{recursive:true});
    fs.writeFileSync(filename,content);
  };
  write('CLAUDE.md','Regras sintéticas do projeto');
  write('ABRIR_COOPSUN_COM_IA.cmd','@echo off\r\n');
  write('package.json','{"name":"synthetic-coopsun"}');
  // O pacote contém SÓ arquivos versionados (achado 17): o fixture é um
  // repositório git e os arquivos base já entram no índice.
  execFileSync('git',['-c','init.defaultBranch=main','init','-q'],{cwd:root});
  execFileSync('git',['add','-A'],{cwd:root});
  const stage=()=>execFileSync('git',['add','-A'],{cwd:root});
  return {root,write,stage};
}

// Segredos fictícios construídos por fragmentos, para o próprio arquivo de
// teste nunca conter um segredo literal que a varredura barraria no pacote.
const fake={
  aws:'AKIA'+'A'.repeat(16),
  github:'ghp_'+'y'.repeat(30),
  openai:'sk-'+'x'.repeat(28),
  stripe:'sk_live_'+'z'.repeat(24),
  slack:'xoxb-'+'1'.repeat(12),
  jwt:'eyJ'+'a'.repeat(12)+'.'+'b'.repeat(12)+'.'+'c'.repeat(12),
  privateKey:'-----BEGIN '+'PRIVATE KEY-----',
  password:'pass'+'word: "'+'RealSecret9'+'"',
};

test('pacote portátil inclui fonte e exclui dados locais e imagens de clientes',t=>{
  const {root,write,stage}=fixture(t);
  write('app/page.tsx','export default function Page(){return null;}');
  write('tests/synthetic.test.mjs','// synthetic data only');
  for(const name of ['.env','.dev.vars','uploads/client.json','backups/records.json','db/customer.sqlite','docs/invoice.pdf','public/proposal/inspection.jpg','lib/generated/claude-workspace.ts'])write(name,'synthetic-private-data');
  stage();
  const names=collectWorkspaceFiles(root).map(file=>file.name);
  assert.deepEqual(names,[
    'CoopSun/ABRIR_COOPSUN_COM_IA.cmd','CoopSun/CLAUDE.md','CoopSun/app/page.tsx',
    'CoopSun/package.json','CoopSun/tests/synthetic.test.mjs',
  ]);
});

test('identificação do pacote é estável e muda quando o código muda',t=>{
  const {root,write,stage}=fixture(t);
  const first=createWorkspaceArchive(root),again=createWorkspaceArchive(root);
  assert.equal(first.fingerprint,again.fingerprint);
  assert.deepEqual(first.archive,again.archive);
  write('CLAUDE.md','Regras sintéticas revisadas');
  stage();
  assert.notEqual(createWorkspaceArchive(root).fingerprint,first.fingerprint);
});

test('código contendo possível chave NVIDIA interrompe a geração',t=>{
  const {root,write,stage}=fixture(t);
  write('app/unsafe.ts','const key="'+'nvapi-'+'x'.repeat(28)+'";');
  stage();
  assert.throws(()=>createWorkspaceArchive(root),/Possível credencial/);
});

test('pacote incompleto falha em vez de fornecer iniciador sem orientações',t=>{
  const {root,stage}=fixture(t);
  fs.unlinkSync(path.join(root,'CLAUDE.md'));
  execFileSync('git',['rm','-q','--cached','CLAUDE.md'],{cwd:root});
  stage();
  assert.throws(()=>createWorkspaceArchive(root),/Falta arquivo necessário: CLAUDE.md/);
});

test('filtro não permite caminhos absolutos, travessia ou arquivos privados',()=>{
  for(const name of ['/app/page.tsx','../app/page.tsx','app/../../private.ts','C:/app/page.tsx','app\\page.tsx','lib/.env.local','docs/backups/client.json','scripts/node_modules/key.js','certs/id.pem','keys/deploy.key','certs/bundle.p12'])assert.equal(allowedWorkspacePath(name),false,name);
  assert.equal(allowedWorkspacePath('.openai/hosting.json'),true);
  assert.equal(allowedWorkspacePath('public/favicon.svg'),true);
});

test('arquivo não versionado fica fora do pacote mesmo em diretório permitido',t=>{
  const {root,write,stage}=fixture(t);
  write('app/page.tsx','export default function Page(){return null;}');
  stage();
  write('app/rascunho-local.ts','// rascunho nunca commitado');
  const names=collectWorkspaceFiles(root).map(file=>file.name);
  assert.ok(!names.includes('CoopSun/app/rascunho-local.ts'));
  assert.ok(names.includes('CoopSun/app/page.tsx'));
});

test('arquivo .pem versionado fica fora do pacote',t=>{
  const {root,write,stage}=fixture(t);
  write('certs/id.pem',fake.privateKey+'\n'+'synthetic-body');
  stage();
  const names=collectWorkspaceFiles(root).map(file=>file.name);
  assert.ok(!names.includes('CoopSun/certs/id.pem'));
});

test('varredura cobre chaves e tokens comuns e falha o empacotamento',t=>{
  const cases={
    aws:fake.aws,github:fake.github,openai:fake.openai,stripe:fake.stripe,
    slack:fake.slack,jwt:fake.jwt,privateKey:fake.privateKey,password:fake.password,
  };
  for(const [label,secret] of Object.entries(cases)){
    const {root,write,stage}=fixture(t);
    write('app/unsafe.ts','const value="'+secret+'";');
    stage();
    assert.throws(()=>createWorkspaceArchive(root),/Possível credencial/,label);
  }
});

test('findSecret reconhece cada formato e ignora valor de exemplo',()=>{
  for(const secret of [fake.aws,fake.github,fake.openai,fake.stripe,fake.slack,fake.jwt,fake.privateKey]){
    assert.notEqual(findSecret('const value="'+secret+'";'),null,secret.slice(0,8));
  }
  assert.equal(findSecret('const value="'+fake.password+'";'),'credencial em atribuição');
  assert.equal(findSecret('api_key = "test-api-key-12345678";'),null);
  assert.equal(findSecret('password = "your-password-here";'),null);
  assert.equal(findSecret('const ok="sem segredo aqui";'),null);
});

test('valor de exemplo documentado não interrompe a geração',t=>{
  const {root,write,stage}=fixture(t);
  write('app/example.ts','const api_key = "test-api-key-12345678";\nconst password = "your-password-here";');
  stage();
  assert.doesNotThrow(()=>createWorkspaceArchive(root));
  assert.ok(collectWorkspaceFiles(root).some(file=>file.name==='CoopSun/app/example.ts'));
});
