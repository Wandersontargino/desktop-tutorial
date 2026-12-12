'use client';
import { useEffect, useState } from 'react';

// Sessões ativas e alertas de acesso do dono (achados 5 e 6 da auditoria de
// segurança de 2026-12-12), em Configurações. A lista mostra quando cada
// sessão de login nasceu e quando expira; "Encerrar todas" derruba também
// a sessão deste navegador e volta para o login.
type SessionView = { id: string; createdAt: number | null; expiresAt: number; current: boolean };
type SecurityEventView = { id: string; kind: string; detail: string; createdAt: string };

const EVENT_LABELS: Record<string, string> = {
  lockout: 'Bloqueio por tentativas',
  emergency_unlock: 'Desbloqueio de emergência',
  bootstrap_recovery: 'Recuperação por bootstrap',
  bootstrap_recovery_refused: 'Recuperação recusada',
  pin_change: 'Credencial trocada',
  sessions_revoked: 'Sessões encerradas',
};

function formatDate(value: number | string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('pt-BR');
}

export default function SecurityPanel() {
  const [sessions, setSessions] = useState<SessionView[] | null>(null);
  const [events, setEvents] = useState<SecurityEventView[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function refresh() {
    try {
      const [sessionsResponse, eventsResponse] = await Promise.all([
        fetch('/api/auth/sessions'),
        fetch('/api/auth/security-events'),
      ]);
      if (sessionsResponse.ok) {
        const data = (await sessionsResponse.json()) as { sessions?: SessionView[] };
        setSessions(data.sessions || []);
      }
      if (eventsResponse.ok) {
        const data = (await eventsResponse.json()) as { events?: SecurityEventView[] };
        setEvents(data.events || []);
      }
    } catch {
      // A lista fica vazia; o erro aparece ao tentar uma ação.
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function revoke(action: 'revoke-all' | 'revoke-others' | 'revoke', sessionId?: string) {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const response = await fetch('/api/auth/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, sessionId }),
      });
      const data = (await response.json()) as { error?: string; revoked?: number };
      if (!response.ok) throw new Error(data.error || 'Não foi possível encerrar as sessões.');
      setConfirmAll(false);
      setMessage(
        action === 'revoke-all'
          ? 'Todas as sessões foram encerradas. Faça login novamente.'
          : `${data.revoked ?? 0} ${data.revoked === 1 ? 'sessão encerrada' : 'sessões encerradas'}.`,
      );
      if (action === 'revoke-all') {
        window.location.href = '/login';
        return;
      }
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h2>Sessões e alertas de acesso</h2>
      <p className="body-copy">
        Cada login abre uma sessão de 12 horas. Se reconhecer uma sessão que não é sua, encerre-a aqui. A troca
        de PIN ou senha já encerra as outras sessões automaticamente.
      </p>
      {sessions === null ? (
        <p className="body-copy">Carregando sessões…</p>
      ) : sessions.length === 0 ? (
        <p className="body-copy">Nenhuma sessão ativa além desta.</p>
      ) : (
        <ul className="body-copy">
          {sessions.map((session) => (
            <li key={session.id}>
              Sessão {session.id} · {session.current ? 'este navegador' : 'outro navegador'} · criada em{' '}
              {session.createdAt ? formatDate(session.createdAt) : 'data anterior'} · expira em{' '}
              {formatDate(session.expiresAt)}
              {!session.current && (
                <button
                  className="text-btn"
                  type="button"
                  disabled={busy}
                  onClick={() => void revoke('revoke', session.id)}
                >
                  Encerrar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="button-row">
        <button
          className="btn secondary"
          type="button"
          disabled={busy || (sessions !== null && sessions.filter((s) => !s.current).length === 0)}
          onClick={() => void revoke('revoke-others')}
        >
          Encerrar outras sessões
        </button>
        <button
          className="btn secondary"
          type="button"
          disabled={busy}
          onClick={() => {
            if (confirmAll) void revoke('revoke-all');
            else setConfirmAll(true);
          }}
        >
          {confirmAll ? 'Confirmar: encerrar todas as sessões' : 'Encerrar todas as sessões'}
        </button>
      </div>
      {error && (
        <p className="pending-note" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="body-copy" role="status">
          {message}
        </p>
      )}
      <h3>Alertas recentes</h3>
      {events === null ? (
        <p className="body-copy">Carregando alertas…</p>
      ) : events.length === 0 ? (
        <p className="body-copy">Nenhum alerta de acesso nos últimos 90 dias.</p>
      ) : (
        <ul className="body-copy">
          {events.map((event) => (
            <li key={event.id}>
              {EVENT_LABELS[event.kind] || event.kind} · {formatDate(event.createdAt)} · {event.detail}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
