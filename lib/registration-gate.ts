// Portão de cadastro das ferramentas gratuitas (fase 3, 2026-12-14).
//
// A informação (home, novidades, hub de produções) continua aberta, sem
// cadastro. Para USAR as ferramentas gratuitas (simulador / "Análise
// Gratuita da sua conta"), o visitante precisa se cadastrar primeiro —
// decisão do dono 14/12 ~16:41 ("Cadastre-se e tem acesso às ferramentas
// gratuitas").
//
// Isto é um portão de funil, NÃO uma barreira de segurança: o marcador vive
// só no navegador do visitante (localStorage `coopsun_registrado`) e o
// cálculo continua 100% no cliente. Quem apagar o marcador (ou trocar de
// navegador) vê o cadastro de novo; nada aqui protege dado algum. A única
// parte com autenticação de verdade continua sendo a área privada (/app,
// login + PIN).
//
// O cadastro em si continua sendo captura de lead (POST /api/leads/public,
// sem senha, sem conta de usuário) — este módulo só guarda e lê o marcador.
export const REGISTRATION_MARKER_KEY='coopsun_registrado';

export type MarkerStorage={
 getItem(key:string):string|null;
 setItem(key:string,value:string):void;
};

/** true quando este navegador já concluiu o cadastro. */
export function isRegistered(storage:Pick<MarkerStorage,'getItem'>|null|undefined):boolean{
 try{
  return storage?storage.getItem(REGISTRATION_MARKER_KEY)==='1':false;
 }catch{
  return false;
 }
}

/** Marca este navegador como cadastrado (chamar após POST /api/leads/public 201). */
export function markRegistered(storage:Pick<MarkerStorage,'setItem'>|null|undefined):void{
 try{
  storage?.setItem(REGISTRATION_MARKER_KEY,'1');
 }catch{
  // Sem o marcador, o cadastro é pedido de novo na próxima visita — o
  // cadastro em si já foi registrado no servidor; nada se perde.
 }
}

export const REGISTRATION_NAME_KEY='coopsun_registrado_nome';

/**
 * Guarda o nome informado no cadastro, neste navegador, para identificar a
 * mensagem no WhatsApp (a mensagem gerada traz o nome de quem se cadastrou).
 * É o dado da própria pessoa, no aparelho dela — o cadastro em si já foi
 * registrado no servidor como lead.
 */
export function rememberRegisteredName(storage:Pick<MarkerStorage,'setItem'>|null|undefined,name:string):void{
 try{
  const value=name.trim().slice(0,300);
  if(!value)return;
  storage?.setItem(REGISTRATION_NAME_KEY,value);
 }catch{
  // Sem o nome guardado, o campo do resumo continua vazio — nada se perde.
 }
}

/** Nome guardado no cadastro, ou null quando não há. */
export function registeredName(storage:Pick<MarkerStorage,'getItem'>|null|undefined):string|null{
 try{
  const value=storage?.getItem(REGISTRATION_NAME_KEY)?.trim();
  return value?value.slice(0,300):null;
 }catch{
  return null;
 }
}
