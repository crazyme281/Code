import { useState } from 'react';
import { IonList, IonItem, IonLabel, IonButton, IonNote, IonRadioGroup, IonRadio, IonRouterLink, IonSearchbar } from '@ionic/react';
import { db, Page, useLoad } from './lib';
import { CourseExtras, Certificates } from './More';

const Card = ({ to, title, level, sub, progress }: { to: string; title: string; level: number; sub: string; progress?: number }) => (
  <IonRouterLink className="card" routerLink={to}>
    <div className="thumb">L{level}{progress !== undefined && <i style={{ width: `${progress * 100}%` }} />}</div>
    <div className="meta"><div className="avatar">{title[0]}</div><div><h3>{title}</h3><p>{sub}</p></div></div>
  </IonRouterLink>
);

export function Catalogue() {
  const { data, error } = useLoad<any[]>(() => db.from('courses').select('*').eq('published', true).order('level'), []);
  const [q, setQ] = useState('');
  const [level, setLevel] = useState(0);
  const shown = data?.filter(c => (!level || c.level === level) && `${c.title} ${c.description}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Page title="Home" error={error} loading={!data && !error}>
      <IonSearchbar placeholder="Search courses" value={q} onIonInput={e => setQ(e.detail.value ?? '')} />
      <div className="chips">{[0, 1, 2, 3, 4, 5].map(n => <button key={n} className={n === level ? 'on' : ''} onClick={() => setLevel(n)}>{n ? `Level ${n}` : 'All'}</button>)}</div>
      <div className="grid">{shown?.map(c => <Card key={c.id} to={`/course/${c.id}`} title={c.title} level={c.level} sub={c.description} />)}</div>
      {shown?.length === 0 && <p>No courses found.</p>}
    </Page>
  );
}

export function Course({ id, signedIn }: { id: string; signedIn: boolean }) {
  const { data, error, load } = useLoad<any>(() => db.from('courses')
    .select('*, enrollments(user_id), modules(id,title,position,lessons(id,title,position,estimated_minutes))')
    .eq('id', id).single(), [id, signedIn]);
  const [err, setErr] = useState('');
  const by = (a: any, b: any) => a.position - b.position;
  const enrol = async () => {
    const { error } = await db.from('enrollments').upsert({ course_id: id }, { ignoreDuplicates: true });
    setErr(error?.message ?? ''); load();
  };
  return (
    <Page title={data?.title ?? 'Course'} error={error || err} loading={!data && !error}>
      <p>{data?.description}</p>
      {!signedIn ? <IonButton routerLink="/account">Log in to enrol</IonButton>
        : <IonButton onClick={enrol}>Enrol</IonButton>}
      {signedIn && <CourseExtras id={id} />}
      {data?.modules.sort(by).map((m: any) => (
        <IonList key={m.id}>
          <h2>{m.title}</h2>
          {m.lessons.sort(by).map((l: any) => (
            <IonItem key={l.id} routerLink={`/lesson/${l.id}`}>
              <IonLabel>{l.title}</IonLabel><IonNote slot="end">{l.estimated_minutes} min</IonNote>
            </IonItem>))}
        </IonList>))}
    </Page>
  );
}

export function Lesson({ id }: { id: string }) {
  const lesson = useLoad<any>(() => db.from('lessons').select('*, modules(course_id)').eq('id', id).single(), [id]);
  const quiz = useLoad<any[]>(() => db.rpc('get_quiz', { p_lesson: id }), [id]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const submit = async () => {
    const { data, error } = await db.rpc('submit_quiz', { p_lesson: id, p_answers: answers });
    setResult(data); setMsg(error?.message ?? '');
  };
  const complete = async () => {
    const { error } = await db.from('completions').upsert({ lesson_id: id }, { ignoreDuplicates: true });
    setMsg(error?.message ?? 'Marked complete');
  };
  const l = lesson.data;
  const courseId = l?.modules?.course_id;
  const next = useLoad<any[]>(() => courseId ? db.from('modules').select('position,lessons(id,title,position,estimated_minutes)').eq('course_id', courseId).order('position') : Promise.resolve({ data: [], error: null }), [courseId]);
  const playlist = next.data?.flatMap(m => [...m.lessons].sort((a: any, b: any) => a.position - b.position)) ?? [];
  return (
    <Page title={l?.title ?? 'Lesson'} loading={!l && !lesson.error} error={lesson.error || quiz.error}>
      <div className="watch"><div>
      {l?.video_url?.startsWith('https://') ? <video controls src={l.video_url} style={{ width: '100%', borderRadius: 12 }} /> : <div className="thumb">▶</div>}
      <p style={{ whiteSpace: 'pre-wrap' }}>{l?.content}</p>
      {quiz.data?.map(q => (
        <IonRadioGroup key={q.id} value={answers[q.id]} onIonChange={e => setAnswers(a => ({ ...a, [q.id]: e.detail.value }))}>
          <h3>{q.prompt}</h3>
          {q.options.map((o: string, i: number) => <IonItem key={i}><IonRadio value={i}>{o}</IonRadio></IonItem>)}
        </IonRadioGroup>))}
      {!!quiz.data?.length && <IonButton onClick={submit}>Submit quiz</IonButton>}
      {result && <div role="status">
        <h3>Score: {result.score}/{result.total}</h3>
        {result.feedback.map((f: any, i: number) => <p key={i}>{f.correct ? '✓' : '✗'} {f.prompt}: {f.explanation}</p>)}
      </div>}
      <IonButton expand="block" onClick={complete}>Mark lesson complete</IonButton>
      <p role="status">{msg}</p>
      </div><aside><h3>Up next</h3>
        {playlist.map((x: any, i: number) => <IonRouterLink key={x.id} className={x.id === id ? 'next on' : 'next'} routerLink={`/lesson/${x.id}`}>
          <div className="thumb">{i + 1}</div><div className="meta"><div><h3>{x.title}</h3><p>{x.estimated_minutes} min</p></div></div>
        </IonRouterLink>)}
      </aside></div>
    </Page>
  );
}

export function Dashboard() {
  const courses = useLoad<any[]>(async () => {
    const { data: u } = await db.auth.getUser();
    return db.from('enrollments').select('courses(id,title,level,modules(lessons(id)))').eq('user_id', u.user!.id);
  }, []);
  const done = useLoad<any[]>(() => db.from('completions').select('lesson_id'), []);
  const tries = useLoad<any[]>(() => db.from('attempts').select('id,score,total,lessons(title)').order('created_at', { ascending: false }).limit(10), []);
  const ids = new Set(done.data?.map(d => d.lesson_id));
  const reload = () => { courses.load(); done.load(); tries.load(); };
  return (
    <Page title="Dashboard" loading={!courses.data && !courses.error} error={courses.error || done.error || tries.error}>
      <IonButton fill="outline" onClick={reload}>Refresh</IonButton>
      <h3>Continue learning</h3>
      {courses.data?.length === 0 && <p>You have not enrolled yet. Pick a course on Home.</p>}
      <div className="grid">{courses.data?.filter(x => x.courses).map(({ courses: c }) => {
        const all = c.modules.flatMap((m: any) => m.lessons);
        const n = all.filter((l: any) => ids.has(l.id)).length;
        return <Card key={c.id} to={`/course/${c.id}`} title={c.title} level={c.level} sub={`${n} of ${all.length} lessons done`} progress={all.length ? n / all.length : 0} />;
      })}</div>
      <Certificates />
      <h2>Recent quiz results</h2>
      {tries.data?.map(t => <p key={t.id}>{t.lessons?.title}: {t.score}/{t.total}</p>)}
    </Page>
  );
}