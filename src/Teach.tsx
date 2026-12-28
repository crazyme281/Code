import { useState } from 'react';
import { IonInput, IonTextarea, IonButton, IonSelect, IonSelectOption, IonSearchbar } from '@ionic/react';
import { db, Page, useLoad } from './lib';
import { isAdmin } from './lib';
import { TeachExtras } from './More';

export default function Teach() {
  const me = useLoad<any>(async () => {
    const { data } = await db.auth.getUser();
    return db.from('profiles').select('id,role').eq('id', data.user!.id).single();
  }, []);
  const tree = useLoad<any[]>(() => db.from('courses').select('id,title,description,level,published,author_id,enrollments(user_id),modules(id,title,lessons(id,title))'), []);
  const [f, set] = useState<Record<string, any>>({});
  const [msg, setMsg] = useState('');
  const [tab, setTab] = useState('dashboard');
  const [q, setQ] = useState('');
  const [show, setShow] = useState('All');
  const [edit, setEdit] = useState<any>(null);
  if (!me.data || me.data.role === 'student') return <Page title="Teach" error={me.error} loading={!me.data && !me.error}><p>Instructor access only.</p></Page>;

  const mine = tree.data?.filter(c => isAdmin(me.data.role) || c.author_id === me.data.id) ?? [];
  const modules = mine.flatMap(c => c.modules.map((m: any) => ({ id: m.id, title: `${c.title} / ${m.title}` })));
  const lessons = mine.flatMap(c => c.modules.flatMap((m: any) => m.lessons));
  const save = async (p: PromiseLike<{ error: { message: string } | null }>) => {
    setMsg((await p).error?.message ?? 'Saved'); tree.load();
  };
  const bind = (k: string) => ({ value: f[k] ?? '', onIonInput: (e: any) => set(s => ({ ...s, [k]: e.detail.value })) });
  const input = (k: string, label: string) => <IonInput label={label} labelPlacement="stacked" {...bind(k)} />;
  const pick = (k: string, label: string, items: any[]) => (
    <IonSelect label={label} value={f[k]} onIonChange={e => set(s => ({ ...s, [k]: e.detail.value }))}>
      {items.map(i => <IonSelectOption key={i.id} value={i.id}>{i.title}</IonSelectOption>)}
    </IonSelect>);

  return (
    <Page title="Studio" error={tree.error} loading={!tree.data && !tree.error}>
      <p role="status">{msg}</p>
      <div className="channel"><div className="avatar">S</div><div><b>Your studio</b><div>{mine.length} courses</div></div></div>
      <div className="studio">
      <div className="smenu">{[['dashboard', '▦ Dashboard'], ['content', '▶ Content'], ['create', '＋ Create'], ['media', '◉ Exams & media']].map(([k, label]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>)}</div>
      <div>
      {tab === 'dashboard' && <>
        <div className="stats">{([['Students', new Set(mine.flatMap(c => c.enrollments.map((e: any) => e.user_id))).size], ['Enrolments', mine.reduce((n, c) => n + c.enrollments.length, 0)], ['Published', mine.filter(c => c.published).length], ['Lessons', lessons.length]] as const).map(([k, v]) => <div className="panel" key={k}>{k}<b>{v}</b></div>)}</div>
        <div className="panel"><h3>Top courses</h3>{[...mine].sort((x, y) => y.enrollments.length - x.enrollments.length).slice(0, 5).map(c => <div className="row" key={c.id}><span className="info">{c.title}</span>{c.enrollments.length} students</div>)}
          {mine.length === 0 && <p>Create your first course to see figures here.</p>}</div>
      </>}
      {tab === 'content' && <>
        <IonSearchbar placeholder="Search your courses" value={q} onIonInput={e => setQ(e.detail.value ?? '')} />
        <div className="chips">{['All', 'Public', 'Draft'].map(k => <button key={k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{k}</button>)}</div>
        {edit && <div className="panel"><h3>Course details</h3>
          {(['title', 'description', 'level'] as const).map(k => <IonInput key={k} label={k === 'level' ? 'Level (1-5)' : k[0].toUpperCase() + k.slice(1)} labelPlacement="stacked" value={edit[k]} onIonInput={e => setEdit((c: any) => ({ ...c, [k]: e.detail.value ?? '' }))} />)}
          <IonButton onClick={() => { save(db.from('courses').update({ title: edit.title, description: edit.description, level: Number(edit.level) }).eq('id', edit.id)); setEdit(null); }}>Save</IonButton>
          <IonButton fill="clear" onClick={() => setEdit(null)}>Cancel</IonButton></div>}
        {mine.filter(c => (show === 'All' || c.published === (show === 'Public')) && c.title.toLowerCase().includes(q.toLowerCase())).map(c => <div className="row" key={c.id}>
          <div className="thumb">L{c.level}</div>
          <div className="info"><b>{c.title}</b><p>{c.description || 'No description'}</p>
            <p>{c.published ? '🌐 Public' : '🔒 Draft'} · {c.enrollments.length} students · {c.modules.flatMap((m: any) => m.lessons).length} lessons</p></div>
          <IonButton size="small" fill="clear" routerLink={`/course/${c.id}`}>View</IonButton>
          <IonButton size="small" fill="clear" onClick={() => setEdit(c)}>Edit</IonButton>
          <IonButton size="small" onClick={() => save(db.from('courses').update({ published: !c.published }).eq('id', c.id))}>{c.published ? 'Unpublish' : 'Publish'}</IonButton>
        </div>)}
        {mine.length === 0 && <p>No courses yet. Open Create to add one.</p>}
      </>}
      {tab === 'media' && <div className="panel"><TeachExtras courses={mine} /></div>}
      {tab === 'create' && <>
      <div className="panel"><h3>1. New course</h3>
      {input('ct', 'Title')}{input('cd', 'Description')}{input('cl', 'Level (1-5)')}
      <IonButton onClick={() => save(db.from('courses').insert({ title: f.ct, description: f.cd, level: Number(f.cl) }))}>Create draft</IonButton></div>
      <div className="panel"><h3>2. New module</h3>
      {pick('mc', 'Course', mine)}{input('mt', 'Module title')}
      <IonButton onClick={() => save(db.from('modules').insert({ course_id: f.mc, title: f.mt }))}>Add module</IonButton></div>
      <div className="panel"><h3>3. New lesson</h3>
      {pick('lm', 'Module', modules)}{input('lt', 'Lesson title')}
      <IonTextarea label="Content" labelPlacement="stacked" autoGrow {...bind('lc')} />
      {input('lv', 'Video URL (https, optional)')}
      <IonButton onClick={() => save(db.from('lessons').insert({ module_id: f.lm, title: f.lt, content: f.lc ?? '', video_url: f.lv || null }))}>Add lesson</IonButton></div>
      <div className="panel"><h3>Edit lesson</h3>
      {pick('el', 'Lesson', lessons)}{input('et', 'New title (optional)')}
      <IonTextarea label="New content (optional)" labelPlacement="stacked" autoGrow {...bind('ec')} />
      <IonButton onClick={() => {
        const change = { ...(f.et && { title: f.et }), ...(f.ec && { content: f.ec }) };
        if (!f.el || !Object.keys(change).length) return setMsg('Choose a lesson and enter a change');
        save(db.from('lessons').update(change).eq('id', f.el));
      }}>Save changes</IonButton></div>
      <div className="panel"><h3>4. New quiz question</h3>
      {pick('ql', 'Lesson', lessons)}{input('qp', 'Question')}{input('qo', 'Options, separated by |')}{input('qa', 'Correct option number')}{input('qe', 'Explanation')}
      <IonButton onClick={() => {
        const options = String(f.qo ?? '').split('|').map(s => s.trim()).filter(Boolean);
        const answer = Number(f.qa) - 1;
        if (options.length < 2 || !options[answer]) return setMsg('Give at least two options and a valid correct number');
        save(db.from('questions').insert({ lesson_id: f.ql, prompt: f.qp, options, answer, explanation: f.qe ?? '' }));
      }}>Add question</IonButton></div>
      </>}
      </div></div>
    </Page>
  );
}