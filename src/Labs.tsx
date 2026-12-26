import { useState } from 'react';
import { IonButton, IonInput, IonSpinner } from '@ionic/react';
import { db, useLoad } from './lib';

export function Labs({ id }: { id: string }) {
  const owner = useLoad<boolean>(() => db.rpc('owns_course', { c: id }), [id]).data;
  const list = useLoad<any[]>(() => db.from('lab_templates').select('*, lab_sessions(id,status,expires_at,user_id,profiles(name))').eq('course_id', id), [id]);
  const me = useLoad<any>(async () => { const r = await db.auth.getUser(); return { data: r.data.user, error: r.error }; }, []).data;
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [f, set] = useState({ name: '', ref: '' });

  const call = async (body: object) => {
    setBusy(true); setMsg('');
    const { data, error } = await db.functions.invoke('labs', { body });
    let text = error?.message ?? '';
    if (error && 'context' in error) text = (await (error as any).context.json().catch(() => null))?.error ?? text;
    setMsg(text); setBusy(false); list.load();
    if (data?.url) location.assign(data.url);
  };

  return <>
    <h2>Practical labs</h2>
    {busy && <IonSpinner />}
    <p role="status">{list.error || msg}</p>
    {list.data?.length === 0 && <p>No labs for this course yet.</p>}
    {list.data?.map(t => {
      const live = t.lab_sessions.filter((s: any) => s.status === 'active' && new Date(s.expires_at) > new Date());
      return <section key={t.id}>
        <h3>{t.name} ({t.minutes} min)</h3>
        {!live.some((s: any) => s.user_id === me?.id) && <IonButton disabled={busy} onClick={() => call({ action: 'start', template_id: t.id })}>Launch lab</IonButton>}
        {live.map((s: any) => <p key={s.id}>
          {s.user_id === me?.id ? 'Your lab' : s.profiles?.name} ends {new Date(s.expires_at).toLocaleTimeString()}
          {s.user_id === me?.id && <IonButton size="small" disabled={busy} onClick={() => call({ action: 'open', session_id: s.id })}>Open terminal</IonButton>}
          <IonButton size="small" disabled={busy} onClick={() => call({ action: 'reset', session_id: s.id })}>Reset</IonButton>
          <IonButton size="small" color="danger" disabled={busy} onClick={() => call({ action: 'end', session_id: s.id })}>End</IonButton>
        </p>)}
      </section>;
    })}
    {owner && <>
      <h3>New lab</h3>
      <IonInput label="Name" labelPlacement="stacked" value={f.name} onIonInput={e => set(s => ({ ...s, name: e.detail.value ?? '' }))} />
      <IonInput label="Host template ID (e.g. nmap-basics)" labelPlacement="stacked" value={f.ref} onIonInput={e => set(s => ({ ...s, ref: e.detail.value ?? '' }))} />
      <IonButton onClick={async () => {
        const { error } = await db.from('lab_templates').insert({ course_id: id, name: f.name, provisioner_ref: f.ref });
        setMsg(error?.message ?? 'Saved'); list.load();
      }}>Add lab</IonButton>
    </>}
  </>;
}
