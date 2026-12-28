import { useState } from 'react';
import { db } from './lib';

type F = [key: string, label: string, type?: string, options?: string[]];
const interests = ['Network security', 'Web security', 'Digital forensics', 'Ethical hacking', 'Cloud security', 'Secure programming'];
const orgTypes = ['University', 'School', 'Company', 'Government agency', 'Non-profit', 'Training provider'];
const steps = ['Personal', 'Organisation', 'Experience'];
const optional = ['middle_name', 'email_org', 'website', 'certifications', 'skills'];

export function Register() {
  const [step, setStep] = useState(0);
  const [v, set] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const alone = v.independent === 'true';
  const academic = v.type === 'University' || v.type === 'School';
  const fields: F[][] = [
    [['first_name', 'First name'], ['middle_name', 'Middle name (optional)'], ['last_name', 'Last name'], ['email', 'Email address', 'email'], ['phone', 'Phone number', 'tel'],
      ['country', 'Country'], ['state', 'State'], ['city', 'City'], ['password', 'Password (8+ characters)', 'password'], ['confirm', 'Confirm password', 'password']],
    alone ? [] : [['name', 'Organisation or institution'], ['type', 'Organisation type', 'select', orgTypes], ['department', academic ? 'Faculty or department' : 'Department'],
      ['position', academic ? 'Position (e.g. student, lecturer)' : 'Job title'], ['email_org', 'Organisation email (optional)', 'email'],
      ['org_country', 'Organisation country'], ['org_state', 'Organisation state'], ['org_city', 'Organisation city'], ['website', 'Website (optional)', 'url']],
    [['level', 'Experience level', 'select', ['Beginner', 'Intermediate', 'Advanced', 'Professional']], ['years', 'Years of experience', 'number'],
      ['skills', 'Skills or technologies (optional)'], ['certifications', 'Training or certifications (optional)'], ['goals', 'Learning goals', 'textarea']],
  ];
  const put = (k: string, value: string) => { set(s => ({ ...s, [k]: value })); setErrors(s => ({ ...s, [k]: '' })); };
  const validate = () => {
    const e: Record<string, string> = {};
    for (const [k] of fields[step]) if (!optional.includes(k) && !v[k]?.trim()) e[k] = 'Required';
    for (const k of ['email', 'email_org']) if (v[k] && !/^\S+@\S+\.\S+$/.test(v[k])) e[k] = 'Enter a valid email';
    if (step === 0) {
      if (v.phone && !/^\+?[0-9 ()-]{7,20}$/.test(v.phone)) e.phone = 'Use 7 to 20 digits, e.g. +234 800 000 0000';
      if (v.password && v.password.length < 8) e.password = 'Use at least 8 characters';
      if (v.confirm && v.confirm !== v.password) e.confirm = 'Passwords do not match';
    }
    if (step === 2) {
      if (v.years && !(Number(v.years) >= 0 && Number(v.years) <= 70)) e.years = 'Enter 0 to 70';
      if (!v.interests) e.interests = 'Choose at least one';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };
  const next = async () => {
    setMsg('');
    if (!validate()) return;
    if (step < 2) return setStep(step + 1);
    setBusy(true);
    const pick = (keys: string[]) => Object.fromEntries(keys.map(k => [k, v[k]?.trim() ?? '']));
    const { data, error } = await db.auth.signUp({
      email: v.email.trim(), password: v.password,
      options: {
        emailRedirectTo: `${location.origin}/account`,
        data: {
          name: `${v.first_name} ${v.last_name}`,
          registration: {
            personal: pick(['first_name', 'middle_name', 'last_name', 'phone', 'country', 'state', 'city']),
            organization: alone ? { independent: true } : pick(['name', 'type', 'department', 'position', 'email_org', 'org_country', 'org_state', 'org_city', 'website']),
            experience: pick(['level', 'years', 'interests', 'skills', 'certifications', 'goals']),
          },
        },
      },
    });
    setBusy(false);
    if (error) return setMsg(error.message);
    if (data.user?.identities?.length === 0) return setMsg('That email is already registered. Sign in or reset your password.');
    setMsg('Account created. Check your email to verify it.');
  };
  const chosen = v.interests ? v.interests.split(', ') : [];

  return <form noValidate onSubmit={e => { e.preventDefault(); next(); }}>
    <ol className="steps">{steps.map((s, i) => <li key={s} className={i <= step ? 'on' : ''} aria-current={i === step ? 'step' : undefined}><b>{i + 1}</b>{s}</li>)}</ol>
    {step === 1 && <label className="check"><input type="checkbox" checked={alone} onChange={e => { put('independent', String(e.target.checked)); setErrors({}); }} /> I am an independent learner</label>}
    <div className="fields">{fields[step].map(([k, label, type = 'text', options]) => <label className="fld" key={k}>{label}
      {type === 'select' ? <select value={v[k] ?? ''} onChange={e => put(k, e.target.value)}><option value="">Choose…</option>{options!.map(o => <option key={o}>{o}</option>)}</select>
        : type === 'textarea' ? <textarea rows={3} maxLength={1000} value={v[k] ?? ''} onChange={e => put(k, e.target.value)} />
          : <input type={type} maxLength={200} value={v[k] ?? ''} onChange={e => put(k, e.target.value)} />}
      {errors[k] && <small role="alert">{errors[k]}</small>}
    </label>)}</div>
    {step === 2 && <fieldset><legend>Areas of interest</legend>{interests.map(i => <label className="check" key={i}>
      <input type="checkbox" checked={chosen.includes(i)} onChange={e => put('interests', (e.target.checked ? [...chosen, i] : chosen.filter(c => c !== i)).join(', '))} /> {i}</label>)}
      {errors.interests && <small role="alert">{errors.interests}</small>}</fieldset>}
    <p role="status">{msg}</p>
    {step > 0 && <button type="button" className="btn alt" onClick={() => { setStep(step - 1); setErrors({}); }}>Previous</button>}
    <button className="btn" disabled={busy}>{busy ? 'Creating…' : step < 2 ? 'Continue' : 'Create account'}</button>
  </form>;
}