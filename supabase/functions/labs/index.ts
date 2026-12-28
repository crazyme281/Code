import { createClient } from 'npm:@supabase/supabase-js@2.45.0';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
const env = (k: string) => Deno.env.get(k)!;

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = env('SUPABASE_URL');
    const caller = createClient(url, env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const db = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY'));
    const { data: auth } = await caller.auth.getUser();
    if (!auth.user) return reply({ error: 'Sign in first' }, 401);
    // is_admin() applies the active and two-factor rules; the role check narrows it to the super admin
    const { data: ok } = await caller.rpc('is_admin');
    const { data: me } = await db.from('profiles').select('role').eq('id', auth.user.id).single();
    if (!ok || me?.role !== 'super_admin') return reply({ error: 'Super admin only' }, 403);

    const { action, id, email, name, phone } = await req.json();
    const log = (event: string) => db.from('audit_logs').insert({ user_id: auth.user!.id, event });
    const link = async (address: string) => {
      const { data, error } = await db.auth.admin.generateLink({ type: 'recovery', email: address, options: { redirectTo: req.headers.get('origin') + '/account' } });
      if (error) throw error;
      return data.properties.action_link;
    };
    const validName = typeof name === 'string' && name.trim().length >= 2 && name.length <= 200;
    const validPhone = !phone || /^\+?[0-9 ()-]{7,20}$/.test(phone);

    if (action === 'list') {
      const { data, error } = await db.from('profiles').select('id,name,phone,active').eq('role', 'admin').order('name');
      if (error) throw error;
      return reply({ admins: await Promise.all(data.map(async a => ({ ...a, email: (await db.auth.admin.getUserById(a.id)).data.user?.email }))) });
    }
    if (action === 'create') {
      if (!validName || !validPhone || !/^\S+@\S+\.\S+$/.test(email ?? '')) return reply({ error: 'Enter a full name, a valid email and a valid phone number' }, 400);
      const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true, password: crypto.randomUUID() + 'Aa1!', user_metadata: { name } });
      if (error) return reply({ error: /already/i.test(error.message) ? 'That email already has an account. Change its role in the user list.' : error.message }, 409);
      const up = await db.from('profiles').update({ role: 'admin', name, phone: phone || null }).eq('id', data.user.id);
      if (up.error) throw up.error;
      await log('administrator created: ' + data.user.id);
      return reply({ link: await link(email) });
    }

    const { data: target } = await db.from('profiles').select('role').eq('id', id).single();
    if (target?.role !== 'admin') return reply({ error: 'Not an administrator' }, 400);
    if (action === 'link') {
      const { data } = await db.auth.admin.getUserById(id);
      await log('password link issued: ' + id);
      return reply({ link: await link(data.user!.email!) });
    }
    let change: Record<string, unknown>;
    if (action === 'update') {
      if (!validName || !validPhone) return reply({ error: 'Check the name and phone number' }, 400);
      change = { name, phone: phone || null };
    } else if (['activate', 'deactivate', 'revoke'].includes(action)) {
      const ban = await db.auth.admin.updateUserById(id, { ban_duration: action === 'deactivate' ? '876000h' : 'none' });
      if (ban.error) throw ban.error;
      change = action === 'revoke' ? { role: 'student', active: true } : { active: action === 'activate' };
    } else return reply({ error: 'Unknown action' }, 400);
    const up = await db.from('profiles').update(change).eq('id', id);
    if (up.error) throw up.error;
    await log(`administrator ${action}: ${id}`);
    return reply({ ok: true });
  } catch (e) {
    console.error(e);
    return reply({ error: 'The request failed. Try again.' }, 500);
  }
});