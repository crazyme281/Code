import { useContext, useState } from 'react';
import { IonInput, IonButton, IonItem, IonLabel, IonRadio, IonRadioGroup, IonSelect, IonSelectOption } from '@ionic/react';
import { db, Page, useLoad } from './lib';
import { Admins } from './Admins';
import { Auth, isAdmin } from './lib';
import { Labs } from './Labs';
import { Video, CourseWork } from './Work';

export function CourseExtras({ id }: { id: string }) {
  const videos = useLoad<any[]>(() => db.from('videos').select('*').eq('course_id', id), [id]);
  const live = useLoad<any[]>(() => db.from('live_classes').select('*').eq('course_id', id).order('starts_at'), [id]);
  const exams = useLoad<any[]>(() => db.from('exams').select('*').eq('course_id', id), [id]);
  const [exam, setExam] = useState<any>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [msg, setMsg] = useState('');
  const start = async (examId: string) => {
    const { data, error } = await db.rpc('start_exam', { p_exam: examId });
    setAnswers({}); setExam(data); setMsg(error?.message ?? '');
  };
  const submit = async () => {
    const { data, error } = await db.rpc('submit_exam', { p_attempt: exam.attempt, p_answers: answers });
    setMsg(error?.message ?? `Score ${data.score}%. ${data.passed ? 'Passed: certificate is on your dashboard.' : 'Not passed.'}`);
    if (!error) setExam(null);
  };
  return <>
    <h2>Lecture library</h2>
    {videos.data?.map(v => <div key={v.id}><h3>{v.title}</h3><Video v={v} /></div>)}
    <h2>Live classes</h2>
    {live.data?.map(c => <IonItem key={c.id} href={c.join_url} target="_blank" rel="noopener noreferrer"><IonLabel>{c.title}<p>{new Date(c.starts_at).toLocaleString()}</p></IonLabel></IonItem>)}
    <Labs id={id} />
    <CourseWork id={id} />
    <h2>Exams</h2>
    {exams.data?.map(e => <IonButton key={e.id} onClick={() => start(e.id)}>{e.title} ({e.minutes} min)</IonButton>)}
    {exam && <>
      <p>Submit before {new Date(exam.deadline).toLocaleTimeString()}</p>
      {exam.questions.map((q: any, n: number) => (
        <IonRadioGroup key={n} value={answers[n]} onIonChange={e => setAnswers(a => ({ ...a, [n]: e.detail.value }))}>
          <h3>{q.prompt}</h3>
          {q.options.map((o: string, i: number) => <IonItem key={i}><IonRadio value={i}>{o}</IonRadio></IonItem>)}
        </IonRadioGroup>))}
      <IonButton onClick={submit}>Submit exam</IonButton>
    </>}
    <p role="status">{msg}</p>
  </>;
}

export function Certificates() {
  const { data } = useLoad<any[]>(() => db.from('certificates').select('code,issued_at,courses(title)'), []);
  return <>
    <h2>Certificates</h2>
    {data?.map(c => <IonItem key={c.code} routerLink={`/verify/${c.code}`}><IonLabel>{c.courses?.title}<p>{c.code}</p></IonLabel></IonItem>)}
  </>;
}

export function Verify({ code }: { code: string }) {
  const { data, error } = useLoad<any[]>(() => db.rpc('verify_certificate', { p_code: code }), [code]);
  return <Page title="Certificate check" error={error}>
    {data?.[0] ? <><h2>Valid certificate</h2><p>{data[0].student} completed {data[0].course} on {new Date(data[0].issued_at).toLocaleDateString()}.</p></>
      : data && <p>No certificate has this code.</p>}
  </Page>;
}

export function Admin() {
  const { role: mine } = useContext(Auth);
  const users = useLoad<any[]>(() => db.rpc('admin_users'), []);
  const logs = useLoad<any[]>(() => db.from('audit_logs').select('*').order('id', { ascending: false }).limit(50), []);
  const [msg, setMsg] = useState('');
  const setRole = async (id: string, role: string) => {
    const { error } = await db.rpc('admin_set_role', { p_user: id, p_role: role });
    setMsg(error?.message ?? 'Saved'); users.load(); logs.load();
  };
  if (!isAdmin(mine)) return <Page title="Admin" loading={!mine}><p>Admins only.</p></Page>;
  return <Page title="Admin" error={users.error || logs.error} loading={!users.data && !users.error}>
    {mine === 'super_admin' && <Admins />}
    <p>{mine === 'super_admin' ? 'Create administrators above, or change the role of a registered user below.' : 'Only the super admin can create or remove admins.'}</p>
    <p role="status">{msg}</p>
    {users.data?.length === 0 && <p>Admins only.</p>}
    {users.data?.map(u => <IonItem key={u.id}>
      <IonSelect label={u.name || u.id} value={u.role} disabled={u.role === 'super_admin' || (u.role === 'admin' && mine !== 'super_admin')} onIonChange={e => e.detail.value !== u.role && setRole(u.id, e.detail.value)}>
        {['student', 'instructor', ...(mine === 'super_admin' || u.role === 'admin' ? ['admin'] : []), ...(u.role === 'super_admin' ? ['super_admin'] : [])].map(r => <IonSelectOption key={r} value={r}>{r}</IonSelectOption>)}
      </IonSelect></IonItem>)}
    <h2>Audit log</h2>
    {logs.data?.map(l => <p key={l.id}>{new Date(l.created_at).toLocaleString()}: {l.event}</p>)}
  </Page>;
}

export function TeachExtras({ courses }: { courses: any[] }) {
  const exams = useLoad<any[]>(() => db.from('exams').select('id,title'), []);
  const [f, set] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const input = (k: string, label: string) => <IonInput label={label} labelPlacement="stacked" value={f[k] ?? ''} onIonInput={e => set(s => ({ ...s, [k]: e.detail.value ?? '' }))} />;
  const pick = (k: string, label: string, items: any[]) => <IonSelect label={label} value={f[k]} onIonChange={e => set(s => ({ ...s, [k]: e.detail.value }))}>
    {items.map(i => <IonSelectOption key={i.id} value={i.id}>{i.title}</IonSelectOption>)}</IonSelect>;
  const save = async (p: PromiseLike<{ error: { message: string } | null }>) => { setMsg((await p).error?.message ?? 'Saved'); exams.load(); };
  const addQuestion = async () => {
    const options = (f.o ?? '').split('|').map(s => s.trim()).filter(Boolean);
    const answer = Number(f.a) - 1;
    if (!f.e || !f.p || !options[answer] || options.length < 2) return setMsg('Choose an exam and give a question, two options and a valid number');
    const { data, error } = await db.from('exam_keys').select('questions').eq('exam_id', f.e).maybeSingle();
    if (error) return setMsg(error.message);
    save(db.from('exam_keys').upsert({ exam_id: f.e, questions: [...(data?.questions ?? []), { prompt: f.p, options, answer }] }));
  };
  return <>
    <p role="status">{msg}</p>
    <h2>Video, live class or exam</h2>
    {pick('c', 'Course', courses)}{input('t', 'Title')}{input('u', 'Video or meeting URL (https)')}{input('w', 'Class start (YYYY-MM-DD HH:MM)')}
    <IonButton onClick={() => save(db.from('videos').insert({ course_id: f.c, title: f.t, url: f.u }))}>Add video</IonButton>
    <IonButton onClick={() => isNaN(Date.parse(f.w)) ? setMsg('Enter a valid start time') : save(db.from('live_classes').insert({ course_id: f.c, title: f.t, join_url: f.u, starts_at: new Date(f.w).toISOString() }))}>Schedule class</IonButton>
    <IonButton onClick={() => save(db.from('exams').insert({ course_id: f.c, title: f.t }))}>Create exam (30 min, pass 60%)</IonButton>
    <h2>Exam question</h2>
    {pick('e', 'Exam', exams.data ?? [])}{input('p', 'Question')}{input('o', 'Options, separated by |')}{input('a', 'Correct option number')}
    <IonButton onClick={addQuestion}>Add exam question</IonButton>
  </>;
}