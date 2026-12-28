import { useEffect, useState } from 'react';
import { db } from './lib';
import { Loader } from './Loader';

const empty = { name: '', email: '', phone: '' };

export function Admins() {
  const [list, setList] = useState<any[] | null>(null);
  const [f, set] = useState(empty);
  const [edit, setEdit] = useState<any>(null);
  const [link, setLink] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const call = async (body: object) => {
    const { data, error } = await db.functions.invoke('admins', { body });
    if (!error) return data;
    const detail = await (error as any).context?.json?.().catch(() => null);
    setMsg(detail?.error ?? 'Could not reach the administrator service. Check that the "admins" function is deployed.');
    return null;
  };
  const load = async () => { const d = await call({ action: 'list' }); setList(d?.admins ?? []); };
  useEffect(() => { load(); }, []);
  const act = async (body: object, done: string) => {
    setBusy(true); setMsg(''); setLink('');
    const d = await call(body);
    if (d) { setMsg(done); setLink(d.link ?? ''); setEdit(null); await load(); }
    setBusy(false);
    return d;
  };
  const input = (value: string, label: string, onChange: (v: string) => void, type = 'text') => (
    <label className="fld">{label}<input type={type} value={value} onChange={e => onChange(e.target.value)} /></label>);

  return <div className="panel">
    <h3>Manage administrators</h3>
    <form onSubmit={async e => { e.preventDefault(); if (await act({ action: 'create', ...f }, 'Administrator created')) set(empty); }}>
      <div className="fields">
        {input(f.name, 'Full name *', v => set(s => ({ ...s, name: v })))}
        {input(f.email, 'Email *', v => set(s => ({ ...s, email: v })), 'email')}
        {input(f.phone, 'Phone', v => set(s => ({ ...s, phone: v })), 'tel')}
        <label className="fld">Role<input value="Administrator" disabled /></label>
      </div>
      <button className="btn" disabled={busy}>Create administrator</button>
    </form>
    <p role="status">{msg}</p>
    {link && <div className="panel"><p>Send this one-time link to the administrator privately so they can set a password. It expires.</p>
      <input className="wide" readOnly value={link} onFocus={e => e.target.select()} />
      <button className="btn" onClick={() => navigator.clipboard.writeText(link)}>Copy link</button></div>}
    {!list && <Loader />}
    {list?.length === 0 && <p>No administrators yet.</p>}
    {list?.map(a => <div className="row" key={a.id}>
      {edit?.id === a.id ? <div className="info">
        {input(edit.name, 'Full name', v => setEdit((s: any) => ({ ...s, name: v })))}
        {input(edit.phone ?? '', 'Phone', v => setEdit((s: any) => ({ ...s, phone: v })), 'tel')}
        <button className="btn" disabled={busy} onClick={() => act({ action: 'update', id: a.id, name: edit.name, phone: edit.phone }, 'Saved')}>Save</button>
        <button className="btn alt" onClick={() => setEdit(null)}>Cancel</button>
      </div> : <>
        <div className="info"><b>{a.name}</b><p>{a.email} · {a.phone || 'no phone'} · {a.active ? 'Active' : 'Deactivated'}</p></div>
        <button className="btn alt" onClick={() => setEdit(a)}>Edit</button>
        <button className="btn alt" disabled={busy} onClick={() => act({ action: a.active ? 'deactivate' : 'activate', id: a.id }, 'Saved')}>{a.active ? 'Deactivate' : 'Activate'}</button>
        <button className="btn alt" disabled={busy} onClick={() => act({ action: 'link', id: a.id }, 'New link ready')}>Password link</button>
        <button className="btn danger" disabled={busy} onClick={() => act({ action: 'revoke', id: a.id }, 'Access revoked')}>Revoke</button>
      </>}
    </div>)}
  </div>;
}