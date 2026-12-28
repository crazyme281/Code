import { useContext } from 'react';
import { useLocation } from 'react-router-dom';
import { IonIcon, useIonRouter } from '@ionic/react';
import { homeOutline, gridOutline, codeSlashOutline, videocamOutline, shieldCheckmarkOutline, personCircleOutline, menuOutline } from 'ionicons/icons';
import { Auth, isAdmin } from './lib';

export function Sidebar() {
  const { signedIn, role, open, setOpen } = useContext(Auth);
  const { pathname } = useLocation();
  const router = useIonRouter();
  const items = [['/', 'Home', homeOutline],
    ...(signedIn ? [['/dashboard', 'Dashboard', gridOutline], ['/code', 'Code', codeSlashOutline]] : []),
    ...(role === 'instructor' || isAdmin(role) ? [['/teach', 'Studio', videocamOutline]] : []),
    ...(isAdmin(role) ? [['/admin', 'Admin', shieldCheckmarkOutline]] : []),
    ['/account', signedIn ? 'Account' : 'Sign in', personCircleOutline]];
  return <>
    {open && <div className="shade" onClick={() => setOpen(false)} />}
    <nav className={open ? 'sidebar open' : 'sidebar'} aria-label="Main">
      <button aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} title="Toggle menu" onClick={() => setOpen(!open)}><IonIcon icon={menuOutline} /><span>Menu</span></button>
      {items.map(([to, label, icon]) => {
        const on = pathname === to;
        return <a key={to} href={to} title={label} aria-current={on ? 'page' : undefined} className={on ? 'on' : ''}
          onClick={e => { e.preventDefault(); if (innerWidth < 800) setOpen(false); if (!on) router.push(to, 'root'); }}>
          <IonIcon icon={icon} /><span>{label}</span></a>;
      })}
    </nav>
  </>;
}