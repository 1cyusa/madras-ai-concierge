import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, json, safeError } from '../_shared/meta.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders() });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } }
    });
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return json({ error: 'Authentication required.' }, 401);
    const { data: employee } = await admin
      .from('employees')
      .select('id, role, is_active')
      .eq('user_id', auth.user.id)
      .maybeSingle();
    if (!employee?.is_active || employee.role !== 'manager') {
      return json({ error: 'Only an active manager may disconnect Meta accounts.' }, 403);
    }

    const { channel } = await req.json();
    if (!['whatsapp', 'instagram', 'messenger'].includes(channel)) {
      return json({ error: 'Invalid channel.' }, 400);
    }

    const { data: integration } = await admin
      .from('meta_integrations')
      .select('id')
      .eq('channel', channel)
      .maybeSingle();
    if (integration) {
      await admin.from('meta_credentials').delete().eq('integration_id', integration.id);
      await admin.from('meta_integrations')
        .update({
          connection_status: 'disconnected',
          account_name: null,
          account_id: null,
          phone_number_id: null,
          waba_id: null,
          instagram_account_id: null,
          page_id: null,
          updated_at: new Date().toISOString()
        })
        .eq('id', integration.id);
      await admin.from('activity_logs').insert({
        employee_id: employee.id,
        action: 'meta_disconnected',
        details: { channel }
      }).maybeSingle();
    }
    return json({ success: true, channel, connection_status: 'disconnected' });
  } catch (error) {
    return json({ error: safeError(error) }, 500);
  }
});
