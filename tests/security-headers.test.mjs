import test from 'node:test';
import assert from 'node:assert/strict';
import {CONTENT_SECURITY_POLICY,SECURITY_HEADERS,applySecurityHeaders} from '../lib/security-headers.ts';

test('todas as respostas recebem o conjunto padrão de cabeçalhos',()=>{
  const response=applySecurityHeaders(new Response('<html></html>',{status:200,headers:{'content-type':'text/html'}}));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-security-policy'),CONTENT_SECURITY_POLICY);
  assert.equal(response.headers.get('x-frame-options'),'DENY');
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');
  assert.equal(response.headers.get('referrer-policy'),'strict-origin-when-cross-origin');
  assert.equal(response.headers.get('strict-transport-security'),'max-age=31536000; includeSubDomains');
  assert.match(response.headers.get('permissions-policy'),/camera=\(\)/);
  assert.match(response.headers.get('permissions-policy'),/microphone=\(\)/);
  assert.match(response.headers.get('permissions-policy'),/geolocation=\(\)/);
});

test('CSP cobre scripts, estilos, fontes, imagens, conexões e workers usados pela plataforma',()=>{
  const csp=CONTENT_SECURITY_POLICY;
  for(const directive of [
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
  ])assert.ok(csp.includes(directive),`falta diretiva: ${directive}`);
});

test('cabeçalhos da rota são preservados e CSP da rota não é sobrescrito',()=>{
  const response=applySecurityHeaders(new Response('{}',{status:200,headers:{
    'content-type':'application/json',
    'cache-control':'private, no-store',
    'content-security-policy':"default-src 'none'",
  }}));
  assert.equal(response.headers.get('content-type'),'application/json');
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.equal(response.headers.get('content-security-policy'),"default-src 'none'");
  assert.equal(response.headers.get('x-frame-options'),'DENY');
});

test('cabeçalhos se aplicam também a erro e redirecionamento',()=>{
  for(const status of [301,404,500]){
    const response=applySecurityHeaders(new Response('x',{status}));
    assert.equal(response.status,status);
    assert.equal(response.headers.get('x-content-type-options'),'nosniff');
    assert.equal(response.headers.get('x-frame-options'),'DENY');
  }
});

test('anti-frame é duplo: X-Frame-Options DENY e frame-ancestors none',()=>{
  assert.equal(SECURITY_HEADERS['X-Frame-Options'],'DENY');
  assert.match(CONTENT_SECURITY_POLICY,/frame-ancestors 'none'/);
});
