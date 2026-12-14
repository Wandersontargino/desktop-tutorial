'use client';
import {useRef,useState} from 'react';
import {Upload,RotateCcw,Check} from 'lucide-react';
import {money,num} from '@/lib/solar';
import {readBillFile} from '@/lib/read-bill';
import {parseBill,extractPublicBill,reconcilePublicBill,billConfirmationText,billToSimulationInput,type PublicBillExtraction,type ReconciliationCheck} from '@/lib/public-bill';

// "Enviar a conta de luz" — upload da fatura no fluxo do simulador, depois
// do cadastro (a ferramenta é gated, como o simulador).
//
// Privacidade: a leitura é 100% no navegador do visitante (PDF via pdf.js,
// foto via OCR em português, tudo local — o arquivo nunca sai do aparelho
// dele e não é salvo em lugar nenhum). O arquivo e o texto lido são
// descartados logo após a extração; só os números confirmados seguem para
// a simulação. NUNCA são exibidos, armazenados ou enviados: CPF/CNPJ,
// endereço, unidade consumidora, código da conta, código de barras ou
// chave de acesso.
//
// Antes de confiar na extração, rodam as três reconciliações de
// lib/public-bill.ts. Se alguma falhar (ou a conta estiver ilegível), a
// ferramenta NÃO prossegue com número duvidoso: pede uma foto mais nítida
// da conta inteira ou o valor mensal digitado.
export default function BillUpload({onConfirmed,onCancel}:{onConfirmed:(input:{billValue:number;consumptionKwh:number})=>void;onCancel:()=>void}){
 const [stage,setStage]=useState<'idle'|'reading'|'confirm'|'error'|'solar'>('idle');
 const [progress,setProgress]=useState('');
 const [error,setError]=useState('');
 const [extraction,setExtraction]=useState<PublicBillExtraction|null>(null);
 const [checks,setChecks]=useState<ReconciliationCheck[]>([]);
 const inputRef=useRef<HTMLInputElement>(null);

 async function handleFile(file:File|undefined){
  if(!file)return;
  setStage('reading');setError('');setProgress('Enviando…');
  try{
   const text=await readBillFile(file,setProgress);
   // O texto lido vive só aqui, nesta chamada: após a extração, ele é
   // descartado junto com o arquivo (nenhuma referência é guardada).
   const result=extractPublicBill(parseBill(text));
   if(!result.ok){
    if(result.reason==='solar'){setStage('solar');setError(result.detail);}
    else{setStage('error');setError(result.detail);}
    return;
   }
   const rec=reconcilePublicBill(result.extraction);
   setExtraction(result.extraction);setChecks(rec.checks);
   if(!rec.passed){
    setStage('error');
    setError('Os números lidos não batem entre si — não vou prosseguir com número duvidoso. '+rec.checks.filter(c=>c.status==='falha').map(c=>c.detail).join(' ')+' Tire uma foto mais nítida da conta inteira (sem corte e sem reflexo) ou digite o valor mensal da conta.');
    return;
   }
   setStage('confirm');
  }catch(e){setStage('error');setError(e instanceof Error?e.message:'Não consegui ler a conta. Tire uma foto mais nítida da conta inteira ou digite o valor mensal.');}
 }

 function confirm(){
  if(!extraction)return;
  onConfirmed(billToSimulationInput(extraction));
 }

 if(stage==='confirm'&&extraction){
  return <section className="card section-card" aria-label="Confirme os números da sua conta">
   <div className="section-heading"><div><h3>Confere pra mim?</h3><p>Li estes números da sua conta. Confira antes de ver a análise.</p></div><span className="badge amber">Números da sua conta</span></div>
   <p><strong>{billConfirmationText(extraction)}</strong></p>
   <div className="summary-list">
    <div><span>Consumo faturado</span><b>{num(extraction.consumptionKwh,2)} kWh</b></div>
    <div><span>Preço unitário com tributos</span><b>R$ {num(extraction.unitTariff,6)}/kWh</b></div>
    <div><span>Valor da energia</span><b>{money(extraction.energyValue)}</b></div>
    <div><span>CIP (iluminação pública)</span><b>{money(extraction.lighting)}</b></div>
    {extraction.flag>0&&<div><span>Adicional de bandeira</span><b>{money(extraction.flag)}</b></div>}
    <div><span>Total a pagar</span><b>{money(extraction.total)}</b></div>
    <div><span>Mês de referência</span><b>{extraction.reference}</b></div>
    {extraction.averageConsumptionKwh!==null&&<div><span>Média dos últimos 12 meses</span><b>{num(extraction.averageConsumptionKwh,2)} kWh/mês</b></div>}
    <div><span>Distribuidora</span><b>{extraction.distributor||'Não identificada na conta'}</b></div>
    <div><span>Classificação</span><b>{extraction.classification||'Não identificada na conta'}</b></div>
    <div><span>Fase</span><b>{extraction.phase===30?'Monofásico':extraction.phase===50?'Bifásico':extraction.phase===100?'Trifásico':'Não identificada na conta'}</b></div>
   </div>
   <div className="conversion-explainer" aria-label="Conferência dos números lidos">
    <h4>Os números batem?</h4>
    {checks.map(c=><p key={c.id}>{c.status==='ok'?'✓':c.status==='falha'?'✗':'–'} {c.label}: {c.detail}</p>)}
    <p className="hint">Só os números acima seguem para a análise. A foto ou o PDF da conta não é salva em lugar nenhum.</p>
   </div>
   <div className="button-row">
    <button className="btn primary" type="button" onClick={confirm}><Check size={16}/>Está certo, ver minha análise</button>
    <button className="btn secondary" type="button" onClick={()=>{setStage('idle');setExtraction(null);inputRef.current?.click();}}>Enviar outra foto</button>
    <button className="btn secondary" type="button" onClick={onCancel}>Voltar e digitar o valor</button>
   </div>
  </section>;
 }

 return <section className="card section-card" aria-label="Enviar a conta de luz">
  <div className="section-heading"><div><h3>Enviar a conta de luz</h3><p>Foto (JPG ou PNG) ou PDF da conta. A leitura é feita neste aparelho — a conta não sai daqui e não é salva.</p></div></div>
  <input ref={inputRef} type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" style={{display:'none'}} onChange={e=>handleFile(e.target.files?.[0])}/>
  {stage==='reading'
   ?<p role="status">{progress||'Lendo a conta…'}</p>
   :<div className="button-row"><button className="btn primary" type="button" onClick={()=>inputRef.current?.click()}><Upload size={16}/>Escolher a foto ou o PDF da conta</button><button className="btn secondary" type="button" onClick={onCancel}>Voltar e digitar o valor</button></div>}
  {(stage==='error'||stage==='solar')&&<p className="pending-note" role="alert">{error}</p>}
  {stage==='solar'&&<div className="button-row"><button className="btn secondary" type="button" onClick={onCancel}>Voltar e digitar o valor</button></div>}
  <p className="hint">O que é lido: consumo em kWh, preço unitário com tributos, valor da energia, CIP, total a pagar, mês de referência, fase, distribuidora e classificação. O que nunca é lido nem guardado: CPF/CNPJ, endereço, unidade consumidora, código da conta, código de barras ou chave de acesso.</p>
 </section>;
}
