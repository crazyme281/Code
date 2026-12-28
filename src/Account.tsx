import { useState } from 'react';
import { IonInput, IonButton, IonSpinner } from '@ionic/react';
import type { Session } from '@supabase/supabase-js';
import { db, Page, useLoad } from './lib';
import { Register } from './Register';
import { Mfa } from './Work';

function MyDetails({ id }: { id: string }) {
  const { data } = useLoad<any>(() => db.from('user_details').select('personal,organization,experience').eq('user_id', id).maybeSingle(), [id]);
  if (!data) return null;
  return <div className="panel"><h3>Your details</h3>{Object.entries({ ...data.personal, ...data.organization, ...data.experience }).filter(([, x]) => x !== '').map(([k, x]) => <div key={k}><b>{k.replace(/_/g, ' ')}:</b> {String(x)}</div>)}</div>;
}

export default function Account({ session, recovery }: { session: Session | null; recovery: boolean }) {
  const [f, set] = useState({ name: '', email: '', password: '' });
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const { email, password, name } = f;
  const field = (k: keyof typeof f, label: string, type: 'text' | 'email' | 'password') => (
    <IonInput mode="md" fill="outline" label={label} labelPlacement="floating" type={type === 'password' && show ? 'text' : type}
      value={f[k]} onIonInput={e => set(s => ({ ...s, [k]: e.detail.value ?? '' }))} />
  );
  const run = async (p: PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    setBusy(true); setMsg('');
    const { error } = await p;
    setMsg(error?.message ?? ok); setBusy(false);
  };
  const newPassword = () => password.length < 8 ? setMsg('Use at least 8 characters') : run(db.auth.updateUser({ password }), 'Password updated');
  const redirect = `${location.origin}/account`;
  const submit = () => {
    if (!email || !password || (!name && mode === 'up')) return setMsg('Fill in all the fields');
    if (mode === 'in') return run(db.auth.signInWithPassword({ email, password }), 'Signed in');
    if (password.length < 8) return setMsg('Use at least 8 characters');
    run(db.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: redirect } }), 'Check your email to verify your account');
  };
  const toggle = <label><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} /> Show password</label>;

  if (session && !recovery) return (
    <Page title="Your account">
      <div className="channel"><div className="avatar">{session.user.email?.[0].toUpperCase()}</div>
        <div><b>{session.user.user_metadata?.name}</b><div>{session.user.email}</div></div></div>
      <MyDetails id={session.user.id} />
      <div className="panel"><h3>Change password</h3><div className="form">{field('password', 'New password', 'password')}{toggle}</div>
        <IonButton onClick={newPassword}>Update password</IonButton></div>
      <div className="panel"><Mfa /></div>
      <p role="status">{msg}</p>
      <IonButton fill="outline" color="danger" onClick={() => run(db.auth.signOut(), 'Signed out')}>Sign out</IonButton>
    </Page>
  );
  return (
    <Page title="">
      <div className="auth">
        <div className="hero"><div className="logo">🛡️</div><h1>Learn. Practise. Investigate. Secure.</h1>
          <ul><li>Structured cybersecurity courses</li><li>Quizzes, exams and certificates</li><li>A code editor in your browser</li></ul></div>
        <div className="form" onKeyDown={e => { if (e.key === 'Enter' && !recovery) submit(); }}>
          {recovery ? <h2>Choose a new password</h2> : <>
            <h2>{mode === 'in' ? 'Welcome back' : 'Create your account'}</h2>
            <div className="chips">{(['in', 'up'] as const).map(m => <button key={m} className={mode === m ? 'on' : ''} onClick={() => { setMode(m); setMsg(''); }}>{m === 'in' ? 'Sign in' : 'Register'}</button>)}</div>
            {mode === 'in' && field('email', 'Email', 'email')}
          </>}
          {!recovery && mode === 'up' ? <Register /> : <>
          {field('password', recovery ? 'New password' : 'Password', 'password')}
          {toggle}
          <p role="status">{msg}</p>
          <IonButton expand="block" disabled={busy} onClick={recovery ? newPassword : submit}>
            {busy ? <IonSpinner /> : recovery ? 'Save password' : mode === 'in' ? 'Sign in' : 'Create account'}</IonButton>
          {!recovery && mode === 'in' && <IonButton expand="block" fill="clear"
            onClick={() => email ? run(db.auth.resetPasswordForEmail(email, { redirectTo: redirect }), 'Reset link sent') : setMsg('Enter your email first')}>Forgot password?</IonButton>}
          </>}
        </div>
      </div>
    </Page>
  );
}