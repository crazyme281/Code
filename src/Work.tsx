import { useEffect, useState } from 'react';
import { IonButton, IonInput, IonTextarea, IonSpinner } from '@ionic/react';
import { db, useLoad } from './lib';

const safe = (n: string) => `${Date.now()}-${n.replace(/[^\w.-]/g, '_')}`;
const open = async (path: string, set: (m: string) => void) => {
  const { data, error } = await db.storage.from('submissions').createSignedUrl(path, 60, { download: true });
  if (error) set(error.message); else location.assign(data.signedUrl);
};

export function Video({ v }: { v: any }) {
  const [src, setSrc] = useState<string>(v.url ?? '');
  useEffect(() => { if (v.path) db.storage.from('videos').createSignedUrl(v.path, 3600).then(r => setSrc(r.data?.signedUrl ?? '')); }, [v.path]);
  return <video controls preload="metadata" src={src} style={{ width: '100%' }} />;
}

export function CourseWork({ id }: { id: string }) {
  const owner = useLoad<boolean>(() => db.rpc('owns_course', { c: id }), [id]).data;
  const list = useLoad<any[]>(() => db.from('assignments').select('*, submissions(*, profiles(name))').eq('course_id', id).order('due_at'), [id]);
  const videos = useLoad<any[]>(() => db.from('videos').select('id,title,path').eq('course_id', id), [id]);
  const [f, set] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, File | undefined>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const input = (k: string, label: string) => <IonInput label={label} labelPlacement="stacked" value={f[k] ?? ''} onIonInput={e => set(s => ({ ...s, [k]: e.detail.value ?? '' }))} />;
  const act = async (fn: () => Promise<{ message: string } | null>) => {
    setBusy(true); setMsg('');
    const error = await fn();
    setMsg(error?.message ?? 'Saved'); setBusy(false); list.load(); videos.load();
  };
  const submit = (a: any) => act(async () => {
    const file = files[a.id];
    const body = f['s' + a.id] ?? '';
    if (!file && !body.trim()) return { message: 'Add text or a file' };
    let file_path: string | null = null;
    if (file) {
      const { data: u } = await db.auth.getUser();
      file_path = `${a.id}/${u.user!.id}/${safe(file.name)}`;
      const { error } = await db.storage.from('submissions').upload(file_path, file);
      if (error) return error;
    }
    return (await db.from('submissions').insert({ assignment_id: a.id, body, file_path })).error;
  });
  const grade = (s: any) => act(async () => {
    const g = f['g' + s.id];
    if (!g || !(Number(g) >= 0 && Number(g) <= 100)) return { message: 'Grade must be 0 to 100' };
    return (await db.from('submissions').update({ grade: Math.round(Number(g)), feedback: f['c' + s.id] ?? '' }).eq('id', s.id)).error;
  });
  const exportCsv = (a: any) => {
    const cell = (x: unknown) => `"${String(x ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [['student', 'version', 'submitted', 'late', 'grade', 'feedback'], ...a.submissions.map((s: any) => [s.profiles?.name, s.version, s.created_at, s.late, s.grade, s.feedback])];
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([rows.map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
    link.download = 'grades.csv'; link.click(); URL.revokeObjectURL(link.href);
  };
  const upload = (file: File) => act(async () => {
    const path = `${id}/${safe(file.name)}`;
    const up = await db.storage.from('videos').upload(path, file);
    if (up.error) return up.error;
    return (await db.from('videos').insert({ course_id: id, title: f.vt || file.name, path })).error;
  });
  const remove = (v: any) => act(async () => {
    const r = await db.storage.from('videos').remove([v.path]);
    return r.error ?? (await db.from('videos').delete().eq('id', v.id)).error;
  });

  return <>
    <h2>Assignments</h2>
    {busy && <IonSpinner />}
    <p role="status">{list.error || msg}</p>
    {list.data?.length === 0 && <p>No assignments yet.</p>}
    {list.data?.map(a => <section key={a.id}>
      <h3>{a.title}</h3>
      <p style={{ whiteSpace: 'pre-wrap' }}>{a.instructions}</p>
      <p>Due {new Date(a.due_at).toLocaleString()}{a.allow_late ? '' : ' (no late work)'}</p>
      {!owner && <>
        <IonTextarea label="Your answer" labelPlacement="stacked" value={f['s' + a.id] ?? ''} onIonInput={e => set(s => ({ ...s, ['s' + a.id]: e.detail.value ?? '' }))} />
        <input type="file" aria-label="Attachment" accept=".pdf,.txt,.png,.jpg,.zip,.docx" onChange={e => setFiles(s => ({ ...s, [a.id]: e.target.files?.[0] }))} />
        <IonButton disabled={busy} onClick={() => submit(a)}>Submit</IonButton>
      </>}
      {owner && <IonButton fill="outline" onClick={() => exportCsv(a)}>Export CSV</IonButton>}
      {a.submissions.sort((x: any, y: any) => y.version - x.version).map((s: any) => <div key={s.id}>
        <p>{owner ? `${s.profiles?.name} · ` : ''}Version {s.version}{s.late ? ' · late' : ''} · {s.grade == null ? 'awaiting grade' : `${s.grade}/100`}</p>
        <p style={{ whiteSpace: 'pre-wrap' }}>{s.body}</p>
        {s.feedback && <p>Feedback: {s.feedback}</p>}
        {s.file_path && <IonButton size="small" fill="clear" onClick={() => open(s.file_path, setMsg)}>Download file</IonButton>}
        {owner && <>{input('g' + s.id, 'Grade')}{input('c' + s.id, 'Feedback')}<IonButton size="small" onClick={() => grade(s)}>Save grade</IonButton></>}
      </div>)}
    </section>)}
    {owner && <>
      <h3>New assignment</h3>
      {input('t', 'Title')}{input('i', 'Instructions')}{input('d', 'Due (YYYY-MM-DD HH:MM)')}
      <IonButton onClick={() => act(async () => isNaN(Date.parse(f.d)) ? { message: 'Enter a valid due date' }
        : (await db.from('assignments').insert({ course_id: id, title: f.t, instructions: f.i ?? '', due_at: new Date(f.d).toISOString() })).error)}>Publish assignment</IonButton>
      <h3>Upload video (MP4 or WebM, up to 50 MB)</h3>
      {input('vt', 'Video title')}
      <input type="file" aria-label="Video file" accept="video/mp4,video/webm" disabled={busy} onChange={e => e.target.files?.[0] && upload(e.target.files[0])} />
      {videos.data?.filter(v => v.path).map(v => <p key={v.id}>{v.title} <IonButton size="small" color="danger" onClick={() => remove(v)}>Delete</IonButton></p>)}
    </>}
  </>;
}

export function Mfa() {
  const [factor, setFactor] = useState<{ id: string; verified: boolean; qr?: string } | null>(null);
  const [aal2, setAal2] = useState(false);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const refresh = async () => {
    const [f, a] = await Promise.all([db.auth.mfa.listFactors(), db.auth.mfa.getAuthenticatorAssuranceLevel()]);
    const v = f.data?.totp[0];
    setFactor(v ? { id: v.id, verified: true } : null);
    setAal2(a.data?.currentLevel === 'aal2');
    setMsg(f.error?.message ?? '');
  };
  useEffect(() => { refresh(); }, []);
  const enroll = async () => {
    const all = await db.auth.mfa.listFactors();
    for (const x of all.data?.all ?? []) if (x.status !== 'verified') await db.auth.mfa.unenroll({ factorId: x.id });
    const { data, error } = await db.auth.mfa.enroll({ factorType: 'totp' });
    if (error) return setMsg(error.message);
    setFactor({ id: data.id, verified: false, qr: data.totp.qr_code });
  };
  const verify = async () => {
    const { error } = await db.auth.mfa.challengeAndVerify({ factorId: factor!.id, code: code.trim() });
    if (error) return setMsg(error.message);
    setCode(''); refresh();
  };
  const disable = async () => {
    const { error } = await db.auth.mfa.unenroll({ factorId: factor!.id });
    if (error) return setMsg(error.message);
    await db.auth.refreshSession(); refresh();
  };
  return <>
    <h2>Two-factor authentication</h2>
    <p role="status">{msg}</p>
    {!factor && <IonButton onClick={enroll}>Set up authenticator app</IonButton>}
    {factor?.qr && <img src={factor.qr} alt="QR code for your authenticator app" width={200} />}
    {factor && !(factor.verified && aal2) && <>
      <IonInput label="6-digit code" labelPlacement="stacked" inputmode="numeric" value={code} onIonInput={e => setCode(e.detail.value ?? '')} />
      <IonButton onClick={verify}>Verify</IonButton>
    </>}
    {factor?.verified && aal2 && <><p>On and verified.</p><IonButton color="danger" onClick={disable}>Turn off</IonButton></>}
  </>;
}
