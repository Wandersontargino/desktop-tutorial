'use client';
import { useState } from 'react';
import { LockKeyhole } from 'lucide-react';

// Tela única de acesso: ela não revela se o acesso já foi configurado.
// O primeiro acesso é uma escolha explícita de quem está na tela e exige o
// segredo de bootstrap configurado no servidor (COOPSUN_SETUP_SECRET).
// As vias de emergência e de recuperação (achados 5 e 7 da auditoria de
// 2026-12-12) também pedem só esse segredo: o desbloqueio de emergência
// libera o bloqueio global sem criar sessão, e a recuperação por bootstrap
// substitui o acesso a partir do código de bootstrap de ambiente (com um
// id novo a cada recuperação).
type Mode = 'login' | 'setup' | 'emergency' | 'recover';
const ENDPOINT: Record<Mode, string> = {
  login: '/api/auth/login',
  setup: '/api/auth/setup',
  emergency: '/api/auth/emergency-unlock',
  recover: '/api/auth/recover',
};
const TITLE: Record<Mode, string> = {
  login: 'CoopSun · Acesso do proprietário',
  setup: 'CoopSun · Primeiro acesso',
  emergency: 'CoopSun · Desbloqueio de emergência',
  recover: 'CoopSun · Recuperar acesso',
};

export default function LoginForm({ returnTo }: { returnTo: string }) {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [setupSecret, setSetupSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const setup = mode === 'setup';
  const secretOnly = mode === 'emergency' || mode === 'recover';

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(ENDPOINT[mode], {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, pin, confirmation, setupSecret }),
      });
      const data = (await response.json()) as { error?: string; message?: string };
      setPin('');
      setConfirmation('');
      setSetupSecret('');
      if (!response.ok) throw new Error(data.error || 'Não foi possível entrar.');
      if (mode === 'emergency') {
        setMessage('Bloqueio liberado. Faça login com seu PIN ou senha.');
        setMode('login');
        setBusy(false);
        return;
      }
      if (mode === 'recover') {
        setMessage('Acesso recuperado. Entre com a credencial do bootstrap, troque o PIN em Configurações e remova a variável de bootstrap do ambiente.');
        setMode('login');
        setBusy(false);
        return;
      }
      window.location.href = returnTo;
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  function switchMode(next: Mode) {
    setMode(next);
    setError('');
    setMessage('');
    setPin('');
    setConfirmation('');
    setSetupSecret('');
  }

  return (
    <form className="login-card" onSubmit={(e) => void submit(e)} aria-label={TITLE[mode]}>
      <span className="round-icon"><LockKeyhole size={24} /></span>
      <h1>{TITLE[mode]}</h1>
      <p>
        {setup
          ? 'Defina um PIN de 6 a 12 dígitos ou uma senha de pelo menos 8 caracteres, sem sequências óbvias (como 123456), repetições ou senhas comuns, informando também o segredo de configuração do servidor.'
          : mode === 'emergency'
            ? 'Se o bloqueio por tentativas impede o login, libere o acesso com o segredo de configuração do servidor. Isso não cria sessão: depois, entre com seu PIN ou senha.'
            : mode === 'recover'
              ? 'Se perdeu o PIN, recupere o acesso com o segredo de configuração do servidor e um código de bootstrap novo configurado no ambiente. Todas as sessões são encerradas.'
              : 'Entre com seu e-mail e PIN ou senha para acessar propostas, clientes e o funil de vendas.'}
      </p>
      {!secretOnly && (
        <>
          <label className="field">
            <span>E-mail</span>
            <input autoFocus type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="field">
            <span>{setup ? 'Novo PIN ou senha' : 'PIN ou senha'}</span>
            <input type="password" autoComplete={setup ? 'new-password' : 'current-password'} maxLength={128} value={pin} onChange={(e) => setPin(e.target.value)} required />
          </label>
        </>
      )}
      {setup && (
        <>
          <label className="field">
            <span>Confirme o PIN ou senha</span>
            <input type="password" autoComplete="new-password" maxLength={128} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} required />
          </label>
        </>
      )}
      {(setup || secretOnly) && (
        <label className="field">
          <span>Segredo de configuração do servidor</span>
          <input type="password" autoComplete="off" autoFocus={secretOnly} maxLength={512} value={setupSecret} onChange={(e) => setSetupSecret(e.target.value)} required />
        </label>
      )}
      {error && <p className="pending-note" role="alert">{error}</p>}
      {message && <p className="body-copy" role="status">{message}</p>}
      <button
        className="btn primary full"
        disabled={busy || (secretOnly ? !setupSecret : !email || pin.length < (setup ? 6 : 4) || (setup && (!confirmation || !setupSecret)))}
      >
        {busy ? 'Verificando…' : setup ? 'Definir credencial e entrar' : secretOnly ? 'Confirmar com o segredo' : 'Entrar'}
      </button>
      {mode === 'login' && (
        <>
          <button type="button" className="btn secondary full" onClick={() => switchMode('setup')}>
            Primeiro acesso: definir PIN ou senha
          </button>
          <button type="button" className="text-btn" onClick={() => switchMode('emergency')}>
            Bloqueado por tentativas? Desbloqueio de emergência
          </button>
          <button type="button" className="text-btn" onClick={() => switchMode('recover')}>
            Perdeu o PIN? Recuperar acesso com bootstrap
          </button>
        </>
      )}
      {mode !== 'login' && (
        <button type="button" className="btn secondary full" onClick={() => switchMode('login')}>
          Voltar para o login
        </button>
      )}
      <small>A sessão dura 12 horas. Cinco tentativas incorretas bloqueiam novas tentativas por 15 minutos.</small>
    </form>
  );
}
