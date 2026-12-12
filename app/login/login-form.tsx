'use client';
import { useState } from 'react';
import { LockKeyhole } from 'lucide-react';

// Tela única de acesso: ela não revela se o acesso já foi configurado.
// O primeiro acesso é uma escolha explícita de quem está na tela e exige o
// segredo de bootstrap configurado no servidor (COOPSUN_SETUP_SECRET).
export default function LoginForm({ returnTo }: { returnTo: string }) {
  const [mode, setMode] = useState<'login' | 'setup'>('login');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [setupSecret, setSetupSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const setup = mode === 'setup';

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch(setup ? '/api/auth/setup' : '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, pin, confirmation, setupSecret }),
      });
      const data = (await response.json()) as { error?: string };
      setPin('');
      setConfirmation('');
      setSetupSecret('');
      if (!response.ok) throw new Error(data.error || 'Não foi possível entrar.');
      window.location.href = returnTo;
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="login-card" onSubmit={(e) => void submit(e)} aria-label={setup ? 'Configurar acesso da CoopSun' : 'Entrar na CoopSun'}>
      <span className="round-icon"><LockKeyhole size={24} /></span>
      <h1>{setup ? 'CoopSun · Primeiro acesso' : 'CoopSun · Acesso do proprietário'}</h1>
      <p>
        {setup
          ? 'Defina um PIN de 6 a 12 dígitos ou uma senha de pelo menos 8 caracteres, sem sequências óbvias (como 123456), repetições ou senhas comuns, informando também o segredo de configuração do servidor.'
          : 'Entre com seu e-mail e PIN ou senha para acessar propostas, clientes e o funil de vendas.'}
      </p>
      <label className="field">
        <span>E-mail</span>
        <input autoFocus type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label className="field">
        <span>{setup ? 'Novo PIN ou senha' : 'PIN ou senha'}</span>
        <input type="password" autoComplete={setup ? 'new-password' : 'current-password'} maxLength={128} value={pin} onChange={(e) => setPin(e.target.value)} required />
      </label>
      {setup && (
        <>
          <label className="field">
            <span>Confirme o PIN ou senha</span>
            <input type="password" autoComplete="new-password" maxLength={128} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} required />
          </label>
          <label className="field">
            <span>Segredo de configuração do servidor</span>
            <input type="password" autoComplete="off" maxLength={512} value={setupSecret} onChange={(e) => setSetupSecret(e.target.value)} required />
          </label>
        </>
      )}
      {error && <p className="pending-note" role="alert">{error}</p>}
      <button className="btn primary full" disabled={busy || !email || pin.length < (setup ? 6 : 4) || (setup && (!confirmation || !setupSecret))}>
        {busy ? 'Verificando…' : setup ? 'Definir credencial e entrar' : 'Entrar'}
      </button>
      <button
        type="button"
        className="btn secondary full"
        onClick={() => { setMode(setup ? 'login' : 'setup'); setError(''); setPin(''); setConfirmation(''); setSetupSecret(''); }}
      >
        {setup ? 'Já tenho acesso: fazer login' : 'Primeiro acesso: definir PIN ou senha'}
      </button>
      <small>A sessão dura 12 horas. Cinco tentativas incorretas bloqueiam novas tentativas por 15 minutos.</small>
    </form>
  );
}
