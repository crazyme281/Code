import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { Loader } from './Loader';
import { IonPage, IonHeader, IonToolbar, IonContent, IonText } from '@ionic/react';

export const db = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);
export const Auth = createContext<{ signedIn: boolean; role: string; open: boolean; setOpen: (o: boolean) => void }>({ signedIn: false, role: '', open: false, setOpen: () => {} });
export const isAdmin = (r: string) => r === 'admin' || r === 'super_admin';

export function useLoad<T>(fn: () => PromiseLike<{ data: T | null; error: { message: string } | null }>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    let timer = 0;
    try {
      const r = await Promise.race([Promise.resolve(fn()), new Promise<never>((_, no) => { timer = window.setTimeout(() => no(new Error('The connection is too slow.')), 20000); })]);
      setData(r.data); setError(r.error?.message ?? '');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load this page.');
    } finally { clearTimeout(timer); }
  }, deps);
  useEffect(() => { load(); }, [load]);
  return { data, error, load };
}

export const Page = ({ title, error, loading, children }: { title: string; error?: string; loading?: boolean; children: ReactNode }) => {
  const { setOpen } = useContext(Auth);
  return (
    <IonPage>
      <IonHeader><IonToolbar><button className="burger" aria-label="Open menu" onClick={() => setOpen(true)}>☰</button><span className="brand"><b>▶</b>CyberLab Academy</span></IonToolbar></IonHeader>
      <IonContent>
        <div className="main">
          <h2>{title}</h2>
          {error && <div role="alert"><IonText color="danger"><p>{error}</p></IonText><button className="btn alt" onClick={() => location.reload()}>Retry</button></div>}
          {loading ? <Loader /> : <div className="fade">{children}</div>}
        </div>
      </IonContent>
    </IonPage>
  );
};