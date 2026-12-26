import { createClient } from 'npm:@supabase/supabase-js@2.45.0';

const env = (k: string) => Deno.env.get(k) ?? '';
const cors = { 'Access-Control-Allow-Origin': env('APP_ORIGIN') || '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

async function sign(text: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env('LAB_TOKEN_SECRET')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text));
  return Array.from(new Uint8Array(mac), b => b.toString(16).padStart(2, '0')).join('');
}

const host = async (path: string, method: string, body?: unknown) => {
  const r = await fetch(env('LAB_API_URL') + path, { method, headers: { Authorization: 'Bearer ' + env('LAB_API_KEY'), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(90000) });
  if (!r.ok) throw new Error('Lab host error ' + r.status);
};

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = env('SUPABASE_URL');
    const user = createClient(url, env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const admin = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY'));
    const { data: auth } = await user.auth.getUser();
    if (!auth.user) return reply({ error: 'Sign in first' }, 401);
    if (!env('LAB_API_URL') || !env('LAB_API_KEY') || !env('LAB_TOKEN_SECRET')) return reply({ error: 'The lab server is not set up yet' }, 503);
    const { action, template_id, session_id } = await req.json();

    if (action === 'start') {
      const { data: s, error } = await admin.rpc('claim_lab', { p_template: template_id, p_user: auth.user.id, p_capacity: Number(env('LAB_CAPACITY') || 10) });
      if (error) return reply({ error: error.message }, 409);
      const { data: t } = await admin.from('lab_templates').select('provisioner_ref').eq('id', template_id).single();
      try {
        await host('/sessions', 'POST', { id: s.id, template: t!.provisioner_ref, expires_at: s.expires_at });
      } catch (e) {
        await host('/sessions/' + s.id, 'DELETE').catch(() => {});
        await admin.from('lab_sessions').update({ status: 'failed' }).eq('id', s.id);
        throw e;
      }
      await admin.from('lab_sessions').update({ status: 'active' }).eq('id', s.id);
      return reply({ ok: true });
    }

    // RLS limits this lookup to the student who owns the session and the course owner
    const { data: s } = await user.from('lab_sessions').select('id,user_id,status,expires_at').eq('id', session_id).eq('status', 'active').maybeSingle();
    if (!s || new Date(s.expires_at) < new Date()) return reply({ error: 'No active lab' }, 404);

    if (action === 'open') {
      if (s.user_id !== auth.user.id) return reply({ error: 'Not your lab' }, 403);
      const exp = Math.floor(Date.now() / 1000) + 60;
      return reply({ url: `${env('LAB_TERMINAL_URL')}/s/${s.id}?exp=${exp}&sig=${await sign(s.id + '.' + exp)}` });
    }
    if (action === 'reset') await host('/sessions/' + s.id + '/reset', 'POST');
    else if (action === 'end') {
      await host('/sessions/' + s.id, 'DELETE');
      await admin.from('lab_sessions').update({ status: 'ended' }).eq('id', s.id);
    } else return reply({ error: 'Unknown action' }, 400);
    return reply({ ok: true });
  } catch (e) {
    console.error(e);
    return reply({ error: 'The lab request failed. Try again.' }, 502);
  }
});
