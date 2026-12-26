import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { IonPage, IonHeader, IonToolbar, IonContent, IonText, IonFooter, IonRouterLink } from '@ionic/react';

export const db = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);
export const Auth = createContext<{ signedIn: boolean; role: string }>({ signedIn: false, role: '' });
export const isAdmin = (r: string) => r === 'admin' || r === 'super_admin';

export function useLoad<T>(fn: () => PromiseLike<{ data: T | null; error: { message: string } | null }>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const r = await fn();
    setData(r.data); setError(r.error?.message ?? '');
  }, deps);
  useEffect(() => { load(); }, [load]);
  return { data, error, load };
}

function Nav({ className }: { className: string }) {
  const { signedIn, role } = useContext(Auth);
  const items = [['/', 'Home'], ...(signedIn ? [['/dashboard', 'Dashboard'], ['/code', 'Code']] : []),
    ...(role === 'instructor' || isAdmin(role) ? [['/teach', 'Studio']] : []), ...(isAdmin(role) ? [['/admin', 'Admin']] : []),
    ['/account', signedIn ? 'Account' : 'Sign in']];
  return <nav className={`nav ${className}`}>{items.map(([to, label]) => <IonRouterLink key={to} routerLink={to} routerDirection="root">{label}</IonRouterLink>)}</nav>;
}

export const Page = ({ title, error, children }: { title: string; error?: string; children: ReactNode }) => (
  <IonPage>
    <IonHeader><IonToolbar><div className="brand"><b>▶</b>CyberLab Academy</div></IonToolbar></IonHeader>
    <IonContent>
      <div className="shell">
        <Nav className="side" />
        <div className="main">
          <h2>{title}</h2>
          {error && <IonText color="danger"><p role="alert">{error}</p></IonText>}
          {children}
        </div>
      </div>
    </IonContent>
    <IonFooter><IonToolbar><Nav className="tabs" /></IonToolbar></IonFooter>
  </IonPage>
);
