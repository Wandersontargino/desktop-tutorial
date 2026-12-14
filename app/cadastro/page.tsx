import type {Metadata} from 'next';
import Link from 'next/link';
import LeadSignupForm from './lead-signup-form';

export const metadata:Metadata={
 title:'Cadastre-se · CoopSun',
 description:'Deixe seu nome e WhatsApp para a CoopSun entrar em contato sobre simulação, limpeza ou projeto de energia solar. Sem senha, sem conta.',
};
export default function CadastroPage(){
 return <main className="public-page">
  <header className="public-hero public-hero--small">
   <p className="public-eyebrow">CoopSun · Energia solar</p>
   <h1>Cadastre-se</h1>
   <p>Deixe seu contato e a CoopSun te chama no WhatsApp. Sem senha, sem conta de usuário — é só um cadastro para a gente conversar sobre a sua conta de luz.</p>
  </header>
  <LeadSignupForm/>
  <p className="public-note">Prefere ir direto? <a href="/simulador">Faça a Análise Gratuita da conta</a> ou <a href="https://wa.me/5591988881609?text=Ol%C3%A1%2C%20CoopSun!%20Quero%20conversar%20sobre%20energia%20solar." target="_blank" rel="noreferrer">fale no WhatsApp</a>. <Link href="/">Voltar para a página inicial</Link></p>
 </main>;
}
