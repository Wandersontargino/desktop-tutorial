// Filtro anti-abuso do Portal — limite de uso das ferramentas gratuitas.
//
// Regra do dono (14/12 ~17:01): 3 análises completas por mês por cadastro
// registrado. Passou disso, a ferramenta pede para a pessoa falar com a
// CoopSun no WhatsApp para continuar — que é justamente a conversão em
// lead. O contador vive no navegador do visitante (localStorage, junto ao
// marcador de cadastro), na mesma chave de portão de funil: NÃO é
// segurança.
//
// HONESTIDADE: este limite é "mole" — quem limpar os dados do navegador
// zera o contador. O limite duro, no servidor, é fase posterior, só se o
// abuso aparecer. Não prometer o que não foi construído.
//
// "Análise completa" = um resultado de simulação exibido na tela. Cada vez
// que a análise aparece, conta 1. O detalhamento completo continua sendo
// entregue pelo encaminhamento ao WhatsApp (o resumo fica na tela).
import type {MarkerStorage} from './registration-gate.ts';

export const USAGE_LIMIT_MONTHLY=3;
export const USAGE_LIMIT_KEY='coopsun_analises_mes';

export type UsageState={month:string;count:number;remaining:number;blocked:boolean};

function monthKey(now:Date):string{
 return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
}

function readUsage(storage:Pick<MarkerStorage,'getItem'>|null|undefined,now:Date):{month:string;count:number}{
 const month=monthKey(now);
 try{
  const raw=storage?.getItem(USAGE_LIMIT_KEY);
  if(!raw)return {month,count:0};
  const parsed=JSON.parse(raw) as {month?:unknown;count?:unknown};
  if(parsed.month!==month)return {month,count:0};
  const count=typeof parsed.count==='number'&&Number.isFinite(parsed.count)&&parsed.count>0?Math.floor(parsed.count):0;
  return {month,count};
 }catch{
  return {month,count:0};
 }
}

/** Estado do limite neste navegador, neste mês. */
export function usageThisMonth(storage:Pick<MarkerStorage,'getItem'>|null|undefined,now=new Date()):UsageState{
 const {month,count}=readUsage(storage,now);
 return {month,count,remaining:Math.max(0,USAGE_LIMIT_MONTHLY-count),blocked:count>=USAGE_LIMIT_MONTHLY};
}

/** Registra 1 análise completa. Se o armazenamento falhar, não bloqueia
 * o visitante (fail open): o limite é de funil, não de segurança. */
export function recordAnalysis(storage:Pick<MarkerStorage,'getItem'|'setItem'>|null|undefined,now=new Date()):UsageState{
 const {month,count}=readUsage(storage,now);
 const next={month,count:count+1};
 try{storage?.setItem(USAGE_LIMIT_KEY,JSON.stringify(next));}catch{/* sem contador, o limite não é aplicado neste navegador */}
 return {month:next.month,count:next.count,remaining:Math.max(0,USAGE_LIMIT_MONTHLY-next.count),blocked:next.count>=USAGE_LIMIT_MONTHLY};
}
