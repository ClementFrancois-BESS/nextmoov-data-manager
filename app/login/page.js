'use client';
import { useState } from 'react';

export default function Login() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState({ step: 'form', msg: '' });
  const refused = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('e');

  async function submit(e) {
    e.preventDefault();
    setState({ step: 'sending', msg: '' });
    try {
      const r = await fetch('/api/auth/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Erreur');
      setState({ step: 'sent', msg: '' });
    } catch (err) { setState({ step: 'form', msg: err.message }); }
  }

  const box = { maxWidth: 420, margin: '12vh auto', padding: 28, background: '#111316', border: '1px solid #262a30', borderRadius: 16 };
  const input = { width: '100%', boxSizing: 'border-box', font: '16px Inter, sans-serif', background: '#0a0c0e', color: '#eef2ef', border: '1px solid #343a42', borderRadius: 9, padding: '12px', minHeight: 44 };
  const btn = { width: '100%', marginTop: 12, minHeight: 44, border: 0, borderRadius: 9, background: '#3dff8b', color: '#04120a', font: '600 15px Inter, sans-serif', cursor: 'pointer' };

  return (
    <main style={{ padding: '0 16px' }}>
      <div style={box}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 22 }}>
          <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M3 5h8l9 10-9 10H3l9-10z" fill="#3dff8b"/><path d="M13 5h6l9 10-9 10h-6l9-10z" fill="#3dff8b" opacity=".45"/></svg>
          <div><b style={{ font: '800 19px Archivo, Inter, sans-serif' }}>NEXTMOOV</b><div style={{ color: '#3dff8b', fontSize: 12, fontWeight: 600 }}>Data Manager</div></div>
        </div>
        {state.step === 'sent' ? (
          <>
            <h1 style={{ fontSize: 22, margin: '0 0 8px' }}>Vérifiez votre boîte mail</h1>
            <p style={{ color: '#9aa49e', lineHeight: 1.5 }}>Un lien de connexion a été envoyé à <b style={{ color: '#eef2ef' }}>{email}</b>. Ouvrez-le <b style={{ color: '#eef2ef' }}>dans ce même navigateur</b>.</p>
          </>
        ) : (
          <form onSubmit={submit}>
            <h1 style={{ fontSize: 22, margin: '0 0 8px' }}>Connexion</h1>
            <p style={{ color: '#9aa49e', margin: '0 0 16px', lineHeight: 1.5 }}>Accès réservé aux adresses autorisées. Un lien de connexion vous sera envoyé par email.</p>
            {refused && <p style={{ color: '#ff6262' }}>Cette adresse n'est pas autorisée.</p>}
            <label htmlFor="email" style={{ fontSize: 13, color: '#9aa49e' }}>Email</label>
            <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} style={input} />
            <button type="submit" disabled={state.step === 'sending'} style={btn}>{state.step === 'sending' ? 'Envoi…' : 'Recevoir le lien de connexion'}</button>
            {state.msg && <p style={{ color: '#ff6262', marginTop: 12 }}>{state.msg}</p>}
          </form>
        )}
      </div>
    </main>
  );
}
