'use client';
import { useState } from 'react';

// Troca de credencial do dono (Configurações). O PIN antigo de 4 dígitos
// continua valendo até a troca; a nova credencial já nasce no padrão forte
// (PIN de 6 a 12 dígitos ou senha de pelo menos 8 caracteres, sem
// sequências óbvias, repetições ou senhas comuns).
export default function ChangePinPanel() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const response = await fetch('/api/admin-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'change-pin', pin: current, newPin: next, confirmation }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error || 'Não foi possível trocar a credencial.');
      // Só limpa os campos quando a troca foi confirmada: numa falha os
      // valores digitados permanecem, para não obrigar a redigitar tudo.
      setCurrent('');
      setNext('');
      setConfirmation('');
      setMessage('Credencial trocada. Use o novo PIN ou senha nos próximos acessos; outras sessões foram encerradas.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h2>Trocar PIN ou senha</h2>
      <p className="body-copy">
        Seu PIN atual continua funcionando. Quando quiser reforçar o acesso, defina um PIN de 6 a 12 dígitos
        ou uma senha de pelo menos 8 caracteres, sem sequências óbvias (como 123456), repetições do mesmo
        caractere ou senhas comuns. A troca encerra as sessões de outros navegadores.
      </p>
      <form onSubmit={(e) => void submit(e)}>
        <div className="form-grid">
          <label className="field">
            <span>PIN ou senha atual</span>
            <input type="password" autoComplete="current-password" maxLength={128} value={current} onChange={(e) => setCurrent(e.target.value)} required />
          </label>
          <label className="field">
            <span>Novo PIN ou senha</span>
            <input type="password" autoComplete="new-password" maxLength={128} value={next} onChange={(e) => setNext(e.target.value)} required />
          </label>
          <label className="field">
            <span>Confirme o novo PIN ou senha</span>
            <input type="password" autoComplete="new-password" maxLength={128} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} required />
          </label>
        </div>
        {error && <p className="pending-note" role="alert">{error}</p>}
        {message && <p className="body-copy" role="status">{message}</p>}
        <button className="btn primary" disabled={busy || current.length < 4 || next.length < 6 || !confirmation}>
          {busy ? 'Trocando…' : 'Trocar credencial'}
        </button>
      </form>
    </section>
  );
}
