'use client';
import {Sun,Printer,PanelTop,Zap,ShieldCheck,MessageCircle} from 'lucide-react';
import {money,num,calculate,type SolarInput} from '@/lib/solar';
import {whatsappUrl,proposalShareText} from '@/lib/whatsapp-share';
import {commercialModel,ResultSummary,ProjectBillTable,EnergyChart,RecoveryChart,SolarCoverArt,RealBillComparison} from './proposal-visuals';
import FinancingOptions from './financing-options';
type Brand={company:string;tagline:string;representative:string;phone:string;email:string;cnpj?:string};
// Apresentação pública somente-leitura. Recebe a proposta já saneada no servidor
// (sem custos internos, margem, comissão nem identificadores do cliente).
export default function PublicProposal({p,settings,code,date,updatedAt}:{p:SolarInput;settings:Brand;code:string;date:string;updatedAt?:string}){
 const c=calculate(p),t=p.proposalDetails,{x,reference,today}=commercialModel(p);
 const when=new Date(date).toLocaleDateString('pt-BR',{timeZone:'America/Fortaleza'}),valid=new Date(date);valid.setDate(valid.getDate()+p.validity);
 const updated=updatedAt?new Date(updatedAt).toLocaleDateString('pt-BR',{timeZone:'America/Fortaleza'}):null;
 return <main className="public-proposal">
  <header className="public-proposal-header">
   <span><Sun size={22}/>{settings.company}</span>
   <div className="button-row">
    <a className="btn whatsapp small" href={whatsappUrl(proposalShareText({client:p.client,code,billWithSolar:x.after,monthlySavings:c.monthlySavings,investment:c.price,kwp:c.kwp,modules:c.modules,partial:x.partial}))} target="_blank" rel="noreferrer"><MessageCircle size={15}/>Enviar proposta no WhatsApp</a>
    <button className="btn secondary small" onClick={()=>window.print()}><Printer size={15}/>Imprimir / salvar PDF</button>
   </div>
  </header>
  <section className="card section-card public-proposal-hero">
   <div>
    <small>PROPOSTA DE ENERGIA SOLAR · {code} · {when}</small>
    <h1>Energia para o seu próximo passo.</h1>
    <p>Preparada para <b>{p.client||'cliente'}</b>{p.city?<> · {p.city}</>:null}</p>
    <p>Validade: {valid.toLocaleDateString('pt-BR',{timeZone:'America/Fortaleza'})} ({p.validity} dias).</p>
    {updated&&<p>Conteúdo atualizado em {updated} · a data de emissão não muda a cada abertura.</p>}
   </div>
   <SolarCoverArt/>
  </section>
  {p.billAnalysis&&<section className="card section-card">
   <div className="section-heading"><div><h3>Você paga hoje</h3><p>Valores das faturas vinculadas a esta proposta.</p></div></div>
   <p>Conta de referência: <b>{money(today)}</b> · {reference.label}{reference.kwh!==null?` · ${num(reference.kwh,2)} kWh no ciclo`:''}.</p>
   <RealBillComparison p={p}/>
  </section>}
  <section className="card section-card">
   <div className="section-heading"><div><h3>O sistema proposto</h3><p>Dimensionamento estimado a partir do consumo informado, sujeito à vistoria.</p></div></div>
   <div className="commercial-equipment">
    <div><PanelTop/><b>{c.modules} módulos · {num(p.moduleW)} W</b><span>{t?.moduleBrand||'Marca / modelo a confirmar'} · {num(c.kwp,2)} kWp</span></div>
    <div><Zap/><b>Inversor · {num(p.inverterKw,2)} kW</b><span>{t?.inverterBrand||'Marca / modelo a confirmar'} · {p.systemType??'on-grid'}</span></div>
   </div>
   <p>Geração média estimada: <b>{num(c.monthlyGeneration)} kWh/mês</b> para uma meta de {num(c.target)} kWh/mês.</p>
   <EnergyChart p={p}/>
  </section>
  <section className="card section-card">
   <div className="section-heading"><div><h3>Quanto você poderá pagar por mês</h3><p>Conta residual, Fio B e encargos decompostos mês a mês.</p></div></div>
   <ResultSummary p={p}/>
   <ProjectBillTable p={p}/>
  </section>
  <section className="card section-card">
   <div className="section-heading"><div><h3>Geração, economia e retorno</h3><p>Projeção com as premissas informadas; estimativas não garantem fatura fixa.</p></div></div>
   <RecoveryChart p={p}/>
   <p>Investimento estimado: <b>{money(c.price)}</b>. Economia média estimada: <b>{money(c.monthlySavings)}/mês</b> no primeiro ano, antes do financiamento.</p>
  </section>
  <section className="card section-card">
   <div className="section-heading"><div><h3>Financiamento simulado</h3><p>Parcela, conta residual e manutenção somados, sem esconder o custo total.</p></div></div>
   <FinancingOptions p={p} readOnly/>
  </section>
  <section className="card section-card">
   <div className="section-heading"><div><h3>Escopo e condições</h3></div></div>
   <p><b>Fornecimento e serviços:</b> {p.scope||'Escopo a definir na cotação.'}</p>
   <p><b>Entrega e suporte:</b> {t?.delivery||'Cronograma após vistoria, estoque e etapas da distribuidora.'} {t?.support||''}</p>
   <p><b>Garantias informadas:</b> módulos {t?.moduleWarranty||'a confirmar'} · desempenho {t?.performanceWarranty||'a confirmar'} · inversor {t?.inverterWarranty||'a confirmar'} · instalação {t?.installationWarranty||'a confirmar'}.</p>
   <p>{p.notes}</p>
   <p>{t?.exclusions||'Obras civis, reforços e adequações somente quando expressamente incluídos.'}</p>
  </section>
  <footer className="public-proposal-footer">
   <span><ShieldCheck size={15}/> Link somente-leitura gerado pela {settings.company}. Custos internos não fazem parte desta apresentação.</span>
   <span>{settings.representative}{[settings.phone,settings.email].filter(Boolean).length?` · ${[settings.phone,settings.email].filter(Boolean).join(' · ')}`:''}</span>
  </footer>
 </main>;
}
export function PublicProposalUnavailable(){
 return <main className="public-proposal">
  <section className="card section-card public-proposal-unavailable">
   <Sun size={30}/>
   <h1>Proposta indisponível</h1>
   <p>Este link não está ativo no momento. Fale com a CoopSun para receber a proposta atualizada.</p>
  </section>
 </main>;
}
