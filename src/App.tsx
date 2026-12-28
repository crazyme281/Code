import { useEffect, useState } from 'react';
import { IonApp, IonRouterOutlet } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { Route } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { db, Auth } from './lib';
import Account from './Account';
import { Catalogue, Course, Lesson, Dashboard } from './Learn';
import Teach from './Teach';
import { Verify, Admin } from './More';
import { Playground } from './Playground';
import './app.css';
import { Sidebar } from './Sidebar';
import { Loader } from './Loader';

export default function App() {
  const [session, setSession] = useState<Session | null>();
  const [role, setRole] = useState('');
  const [recovery, setRecovery] = useState(false);
  const [open, setMenu] = useState(() => innerWidth >= 800 && localStorage.getItem('menu') !== 'closed');
  const setOpen = (o: boolean) => { setMenu(o); if (innerWidth >= 800) localStorage.setItem('menu', o ? 'open' : 'closed'); };
  useEffect(() => {
    db.auth.getSession().then(({ data }) => setSession(data.session)).catch(() => setSession(null));
    const { data } = db.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'USER_UPDATED') setRecovery(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const uid = session?.user.id;
  useEffect(() => {
    setRole('');
    if (uid) db.from('profiles').select('role,active').eq('id', uid).single().then(({ data }) => setRole(data ? (data.active ? data.role : 'student') : 'unknown'));
  }, [uid]);
  if (session === undefined) return <Loader full />;
  const account = () => <Account session={session} recovery={recovery} />;
  // Signed-out visitors get the sign-in screen in place of any private page.
  const guard = (el: JSX.Element) => (session ? el : account());
  return (
    <Auth.Provider value={{ signedIn: !!session, role, open, setOpen }}>
      <IonApp><IonReactRouter key={uid ?? 'guest'}><div className="app"><Sidebar /><div className="view"><IonRouterOutlet>
        <Route exact path="/" component={Catalogue} />
        <Route exact path="/account" render={account} />
        <Route exact path="/course/:id" render={({ match }) => <Course id={match.params.id} signedIn={!!session} />} />
        <Route exact path="/lesson/:id" render={({ match }) => guard(<Lesson id={match.params.id} />)} />
        <Route exact path="/dashboard" render={() => guard(<Dashboard />)} />
        <Route exact path="/teach" render={() => guard(<Teach />)} />
        <Route exact path="/verify/:code" render={({ match }) => <Verify code={match.params.code} />} />
        <Route exact path="/code" render={() => guard(<Playground />)} />
        <Route exact path="/admin" render={() => guard(<Admin />)} />
      </IonRouterOutlet></div></div></IonReactRouter></IonApp>
    </Auth.Provider>
  );
}