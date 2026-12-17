import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, json, safeError } from '../_shared/meta.ts';

const allowedChannels = new Set(['whatsapp', 'instagram', 'messenger']);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders() });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return json({ error: 'Authentication required.' }, 401);

    const { data: employee, error: employeeError } = await admin
      .from('employees')
      .select('id, role, is_active')
      .eq('user_id', auth.user.id)
      .maybeSingle();
    if (employeeError) throw employeeError;
    if (!employee?.is_active || employee.role !== 'manager') {
      return json({ error: 'Only an active manager may connect Meta accounts.' }, 403);
    }

    const body = await req.json();
    const channel = String(body.channel || '');
    if (!allowedChannels.has(channel)) return json({ error: 'Invalid channel.' }, 400);

    const appId = Deno.env.get('META_APP_ID');
    const redirectUri = Deno.env.get('META_OAUTH_REDIRECT_URI');
    if (!appId || !redirectUri) {
      return json({ error: 'Meta OAuth is not configured on the server.' }, 503);
    }

    const stateBytes = crypto.getRandomValues(new Uint8Array(32));
    const state = Array.from(stateBytes).map(byte => byte.toString(16).padStart(2, '0')).join('');
    await admin.from('meta_oauth_states').insert({
      state,
      channel,
      employee_id: employee.id,
      redirect_uri: redirectUri,
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString()
    });

    const graphVersion = Deno.env.get('META_GRAPH_VERSION') || 'v24.0';
    const permissions = channel === 'whatsapp'
      ? 'whatsapp_business_management,whatsapp_business_messaging'
      : channel === 'instagram'
        ? 'instagram_basic,instagram_manage_messages,pages_manage_metadata,pages_read_engagement,pages_show_list'
        : 'pages_messaging,pages_manage_metadata,pages_read_engagement,pages_show_list';

    const params = new URLSearchParams({
      client_id: appId,
      redirect_uri: redirectUri,
      response_type: 'code',
      state,
      scope: permissions
    });

    return json({
      authorizationUrl: `https://www.facebook.com/${graphVersion}/dialog/oauth?${params.toString()}`
    });
  } catch (error) {
    return json({ error: safeError(error) }, 500);
  }
});
