'use client';
import {calculate,money,num,MONTHS,paybackLabel,type SolarInput} from '@/lib/solar';
import {financialComparison} from '@/lib/financial-comparison';
import {proposalBillComparison} from '@/lib/client-bill-summary';
import {roundMoney} from '@/lib/fiscal';
import {financialReference} from '@/lib/financial-reference';

export function commercialModel(p:SolarInput){
 const x=financialComparison(p),c=calculate(x.projectionInput),chosen=financialReference(p);
 const fallback=chosen.amount===null&&p.billAnalysis?financialReference({...p,referenceBasis:'last'}):null;
 const currentEstimate=chosen.amount===null&&!fallback?calculate({...p,consumptionScenario:'current'}).before:0;
 const reference=chosen.amount!==null?chosen:fallback??{...chosen,amount:currentEstimate,kwh:c.avgConsumption,label:'Consumo atual · estimativa sem fatura',source:'Conta atual estimada com consumo e tarifa informados; não é valor comprovado por documento.'};
 const today=reference.amount??currentEstimate;
 return {x,c,reference,today,unsupported:!!p.systemType&&p.systemType!=='on-grid'};
}
export function SolarCoverArt(){return <svg viewBox="0 0 700 470" role="img" aria-label="Ilustração de energia solar com módulos, sol e linhas de energia"><defs><linearGradient id="solar-sky" x2="1" y2="1"><stop stopColor="#eef9f6"/><stop offset="1" stopColor="#d5e8fb"/></linearGradient><linearGradient id="solar-panel" x2="1" y2="1"><stop stopColor="#173c69"/><stop offset="1" stopColor="#24779b"/></linearGradient></defs><rect width="700" height="470" rx="36" fill="url(#solar-sky)"/><circle cx="505" cy="125" r="64" fill="#f5c855"/><circle cx="505" cy="125" r="92" fill="none" stroke="#f5c855" strokeOpacity=".35" strokeWidth="2"/><path d="M0 360Q180 240 360 330T700 270V470H0Z" fill="#bddbd8"/><path d="M0 412Q240 310 420 382T700 330V470H0Z" fill="#8abfba"/><g transform="translate(88 168) rotate(-9 250 130)"><path d="M10 255L75 30H500L560 255Z" fill="#173b68" opacity=".15" transform="translate(0 17)"/><path d="M10 255L75 30H500L560 255Z" fill="url(#solar-panel)" stroke="#eef5fa" strokeWidth="5"/>{[1,2,3,4,5].map(i=><line key={i} x1={75+i*425/6} y1="30" x2={10+i*550/6} y2="255" stroke="#9fc5dc"/>)}{[1,2,3].map(i=><line key={i} x1={75-i*65/4} y1={30+i*225/4} x2={500+i*60/4} y2={30+i*225/4} stroke="#9fc5dc"/>)}</g><path d="M526 359h59v-48m-8 9 8-9 8 9" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round"/><circle cx="585" cy="285" r="5" fill="#fff"/></svg>;}
export function EnergyChart({p}:{p:SolarInput}){
 const {c}=commercialModel(p),max=Math.max(...c.generation,...c.projectedConsumption,1)*1.12;
 return <div className="commercial-chart"><div className="commercial-legend"><span><i style={{background:'#118568'}}/>Geração estimada</span><span><i style={{background:'#244f8c'}}/>Consumo simulado</span></div><svg viewBox="0 0 650 212" role="img" aria-label="Geração solar e consumo do projeto por mês, em kWh">{[0,.5,1].map(f=><g key={f}><line x1="42" x2="635" y1={169-f*135} y2={169-f*135} stroke="#dbe5ee"/><text x="35" y={173-f*135} textAnchor="end">{num(max*f)}</text></g>)}{c.bills.map((b,i)=><g key={i}><rect x={52+i*48} y={169-c.generation[b.month]/max*135} width="24" height={c.generation[b.month]/max*135} rx="4" fill="#118568"/><text x={64+i*48} y="193" textAnchor="middle">{MONTHS[b.month]}</text></g>)}<polyline points={c.bills.map((b,i)=>`${64+i*48},${169-c.projectedConsumption[b.month]/max*135}`).join(' ')} fill="none" stroke="#244f8c" strokeWidth="3"/><text x="42" y="17">kWh/mês</text></svg></div>;
}
export function RecoveryChart({p}:{p:SolarInput}){
 const {x,unsupported}=commercialModel(p),points=[0,...x.annual.map(a=>x.price>0?(a.accumulated+x.price)/x.price*100:0)];
 const min=Math.min(0,...points),max=Math.max(150,...points),height=135,y=(v:number)=>167-(v-min)/(max-min)*height;
 return <div className={`recovery-chart ${x.partial?'is-preliminary':''}`}><div className="recovery-heading"><div><small>RETORNO ESTIMADO À VISTA</small><strong>{unsupported||x.partial?'A confirmar':paybackLabel(x.payback)}</strong></div><span>{x.partial?'Projeção parcial':'Hipóteses do cenário'}</span></div>{unsupported?<p>O retorno desta configuração exige estudo específico.</p>:<svg viewBox="0 0 650 215" role="img" aria-label="Economia líquida acumulada como percentual do investimento; recuperação ao atingir 100 por cento">{[0,100,max].map((v,i)=><g key={i}><line x1="54" x2="630" y1={y(v)} y2={y(v)} stroke={v===100?'#bd7814':'#dbe5ee'} strokeDasharray={v===100?'5 5':undefined}/><text x="46" y={y(v)+4} textAnchor="end">{num(v)}%</text></g>)}<polyline points={points.map((v,i)=>`${54+i/25*576},${y(v)}`).join(' ')} fill="none" stroke={x.partial?'#ac7418':'#118568'} strokeWidth="3.5"/>{[0,5,10,15,20,25].map(v=><text x={54+v/25*576} y="194" textAnchor="middle" key={v}>{v===0?'Início':`${v} anos`}</text>)}<text x="630" y={Math.max(16,y(100)-9)} textAnchor="end">100% = investimento recuperado</text></svg>}<p className="commercial-note">A curva desconta manutenção e reposição previstas. O retorno depende da geração, do consumo, das tarifas e das condições do projeto. {x.partial?'O gráfico é parcial e não confirma uma data de retorno.':''}</p></div>;
}
export function MonthlyCostChart({p}:{p:SolarInput}){
 const {x,today}=commercialModel(p),max=Math.max(today,...x.monthly.map(m=>Math.max(m.cash,m.before)),1)*1.12,y=(v:number)=>166-v/max*134;
 return <div className="commercial-chart"><div className="commercial-legend"><span><i style={{background:'#7892b1'}}/>Referência atual</span><span><i style={{background:'#b4c1cf'}}/>Sem solar · demanda futura</span><span><i style={{background:'#118568'}}/>Solar + manutenção</span></div><svg viewBox="0 0 650 212" role="img" aria-label="Custo mensal de referência, demanda futura sem solar e projeto à vista">{[0,.5,1].map(f=><g key={f}><line x1="55" x2="630" y1={y(max*f)} y2={y(max*f)} stroke="#dbe5ee"/><text x="47" y={y(max*f)+4} textAnchor="end">{num(max*f)}</text></g>)}<line x1="61" x2="622" y1={y(today)} y2={y(today)} stroke="#7892b1" strokeWidth="2" strokeDasharray="5 5"/>{[{key:'before' as const,color:'#b4c1cf'},{key:'cash' as const,color:'#118568'}].map(s=><polyline key={s.key} points={x.monthly.map((m,i)=>`${61+i*51},${y(m[s.key])}`).join(' ')} fill="none" stroke={s.color} strokeWidth="3"/>)}{x.monthly.map((m,i)=><text key={i} x={61+i*51} y="192" textAnchor="middle">{MONTHS[m.month]}</text>)}<text x="55" y="18">R$/mês {x.partial?'· projeção parcial':''}</text></svg></div>;
}
// Comparação antes/depois com as contas reais vinculadas — os mesmos números
// do Raio-X ("Antes e depois, com as contas reais"). Funciona na prévia
// interna (calcula das faturas) e no documento do cliente (usa o resumo
// pré-calculado da versão pública/modo cliente). Só com referência, nada é
// renderizado: a referência já aparece em "Você paga hoje".
export function RealBillComparison({p}:{p:SolarInput}){
 const d=proposalBillComparison(p);
 if(!d?.before||!d?.after)return null;
 return <div className="real-bill-comparison" aria-label="Comparação das contas reais">
  <div className="real-bill-cards">
   <div><small>ANTES DO SOLAR · {d.before.reference}</small><strong>{money(d.before.total)}</strong><span>{num(d.before.consumption,2)} kWh no ciclo</span></div>
   <div className="real-bill-after"><small>COM SOLAR · {d.after.reference}</small><strong>{money(d.after.total)}</strong><span>{num(d.after.compensatedKwh,2)} kWh compensados</span></div>
   <div><small>DIFERENÇA ENTRE ESTAS CONTAS</small><strong>{d.difference===null?'A conferir':money(Math.abs(d.difference))}</strong><span>{d.difference===null?'Exige as duas faturas conciliadas.':d.difference>=0?'A menos na conta com solar.':'A mais na conta com solar.'}</span></div>
  </div>
  {(d.after.fioB!==null||d.after.lighting>0)&&<p className="commercial-note">Fio B / uso da rede: {d.after.fioB===null?'a conferir':money(d.after.fioB)}{d.after.lighting>0?` · Iluminação pública (CIP): ${money(d.after.lighting)}`:''}.</p>}
  <p className="hint">São valores cobrados em períodos e consumos diferentes. A diferença histórica não garante a economia dos próximos meses.{d.complete?' Duas faturas conciliadas.':''}</p>
 </div>;
}
export function ResultSummary({p,financed=false}:{p:SolarInput;financed?:boolean}){ const {x,today,reference}=commercialModel(p),total=financed?x.financedTotal:x.cashTotal,difference=today-total,pct=today>0?Math.abs(difference)/today*100:null;
 const positive=difference>=0,tone=reference.estimated?'attention':!positive?'negative':x.partial?'attention':'positive';
 return <div className={`commercial-result ${tone}`}><small>{positive?'REDUÇÃO DO DESEMBOLSO':'AUMENTO DO DESEMBOLSO'} {financed?'DURANTE O FINANCIAMENTO':'MENSAL À VISTA'}</small><strong>{pct===null?'A comparar':`${x.partial?'Estimativa · ':''}${num(pct,1)}%`}</strong><b>{money(Math.abs(difference))}/mês {positive?'a menos':'a mais'}</b><p>Frente a {reference.amount!==null?reference.label:'referência calculada'}. {reference.estimated?'Base em reais estimada. ':''}{x.partial?'Resultado condicionado ao uso direto e às cobranças destacadas.':''}</p></div>;
}
export function ProjectBillTable({p}:{p:SolarInput}){
 const {x}=commercialModel(p),f=x.fiscal,rounding=roundMoney(x.after-f.charges.reduce((s,i)=>s+roundMoney(i.gross),0));
 return <><table className="commercial-table"><thead><tr><th>Despesa projetada</th><th>Valor mensal</th></tr></thead><tbody>{f.charges.map(c=><tr key={c.id}><td>{c.label}</td><td>{c.id==='fioB'&&f.pendingFio||c.id==='compensationTax'&&f.pendingCompensation?'A conferir':money(c.gross)}</td></tr>)}{rounding!==0&&<tr><td>Ajuste de arredondamento</td><td>{money(rounding)}</td></tr>}<tr className="total"><td>Conta da concessionária</td><td>{x.partial?'Parcial · ':''}{money(x.after)}</td></tr><tr><td>Reserva de manutenção</td><td>{money(x.maintenance)}</td></tr><tr className="total"><td>Gasto mensal · compra à vista</td><td>{x.partial?'Parcial · ':''}{money(x.cashTotal)}</td></tr></tbody></table><div className="commercial-tax-line">{f.taxes.map(t=><span key={t.name}><b>{t.name}</b> {t.rate===null?'alíquota a conferir':`${num(t.rate,4)}%`} · {t.amount===null?'valor a conferir':money(t.amount)}</span>)}</div><p className="commercial-note">Tributos destacados já integram as tarifas brutas; não são somados de novo. Incidências pendentes e cobranças SCEE exigem conferência.</p></>;
}
