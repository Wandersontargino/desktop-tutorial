'use client';
import { useState } from 'react';
import { LockKeyhole } from 'lucide-react';

export default function LoginForm({ configured, returnTo }: { configured: boolean; returnTo: string }) {
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch(configured ? '/api/auth/login' : '/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, pin, confirmation }),
      });
      const data = (await response.json()) as { error?: string };
      setPin('');
      setConfirmation('');
      if (!response.ok) throw new Error(data.error || 'Não foi possível entrar.');
      window.location.href = returnTo;
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="login-card" onSubmit={(e) => void submit(e)} aria-label={configured ? 'Entrar na CoopSun' : 'Configurar acesso da CoopSun'}>
      <span className="round-icon"><LockKeyhole size={24} /></span>
      <h1>{configured ? 'CoopSun · Acesso do proprietário' : 'CoopSun · Primeiro acesso'}</h1>
      <p>
        {configured
          ? 'Entre com seu e-mail e PIN para acessar propostas, clientes e o funil de vendas.'
          : 'Defina seu PIN de quatro dígitos. Ele protege o acesso à plataforma e à área interna de custos.'}
      </p>
      <label className="field">
        <span>E-mail</span>
        <input autoFocus type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label className="field">
        <span>{configured ? 'PIN de quatro dígitos' : 'Novo PIN de quatro dígitos'}</span>
        <input type="password" inputMode="numeric" autoComplete={configured ? 'current-password' : 'new-password'} pattern="[0-9]{4}" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} required />
      </label>
      {!configured && (
        <label className="field">
          <span>Confirme o PIN</span>
          <input type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{4}" maxLength={4} value={confirmation} onChange={(e) => setConfirmation(e.target.value.replace(/\D/g, ''))} required />
        </label>
      )}
      {error && <p className="pending-note" role="alert">{error}</p>}
      <button className="btn primary full" disabled={busy || !email || pin.length !== 4 || (!configured && confirmation.length !== 4)}>
        {busy ? 'Verificando…' : configured ? 'Entrar' : 'Definir PIN e entrar'}
      </button>
      <small>A sessão dura 12 horas. Cinco tentativas incorretas bloqueiam novas tentativas por 15 minutos.</small>
    </form>
  );
}
