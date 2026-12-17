import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, json, safeError } from '../_shared/meta.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders() });

  try {
    const url = new URL(req.url);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const metaError = url.searchParams.get('error');
    const dashboardUrl = Deno.env.get('META_DASHBOARD_URL') || '/';

    if (metaError || !code || !state) {
      return Response.redirect(`${dashboardUrl}?integration_error=${encodeURIComponent(metaError || 'missing_authorization')}`, 302);
    }

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );
    const { data: oauthState, error: stateError } = await admin
      .from('meta_oauth_states')
      .select('*')
      .eq('state', state)
      .is('consumed_at', null)
      .maybeSingle();
    if (stateError) throw stateError;
    if (!oauthState || new Date(oauthState.expires_at).getTime() < Date.now()) {
      return Response.redirect(`${dashboardUrl}?integration_error=invalid_or_expired_state`, 302);
    }

    await admin
      .from('meta_oauth_states')
      .update({ consumed_at: new Date().toISOString() })
      .eq('state', state);

    const appId = Deno.env.get('META_APP_ID');
    const appSecret = Deno.env.get('META_APP_SECRET');
    const redirectUri = oauthState.redirect_uri;
    if (!appId || !appSecret) throw new Error('Meta app credentials are not configured.');

    const graphVersion = Deno.env.get('META_GRAPH_VERSION') || 'v24.0';
    const exchangeParams = new URLSearchParams({
      client_id: appId,
      client_secret: appSecret,
      redirect_uri: redirectUri,
      code
    });
    const exchangeResponse = await fetch(
      `https://graph.facebook.com/${graphVersion}/oauth/access_token?${exchangeParams}`
    );
    const exchange = await exchangeResponse.json();
    if (!exchangeResponse.ok || !exchange.access_token) {
      throw new Error(exchange.error?.message || 'Meta rejected the authorization code.');
    }

    const meResponse = await fetch(
      `https://graph.facebook.com/${graphVersion}/me?fields=id,name&access_token=${encodeURIComponent(exchange.access_token)}`
    );
    const me = meResponse.ok ? await meResponse.json() : {};
    const accountsResponse = await fetch(
      `https://graph.facebook.com/${graphVersion}/me/accounts?fields=id,name,instagram_business_account{id,name}&access_token=${encodeURIComponent(exchange.access_token)}`
    );
    const accounts = accountsResponse.ok ? await accountsResponse.json() : { data: [] };
    const selectedPage = Array.isArray(accounts.data) ? accounts.data[0] : null;

    let phoneNumberId: string | null = null;
    let wabaId: string | null = null;
    let instagramAccountId: string | null = null;
    if (oauthState.channel === 'instagram') {
      instagramAccountId = selectedPage?.instagram_business_account?.id || null;
    }
    if (oauthState.channel === 'messenger') {
      // Page ID is retrieved from the authorized Page list below.
    }
    if (oauthState.channel === 'whatsapp') {
      const wabaResponse = await fetch(
        `https://graph.facebook.com/${graphVersion}/me/businesses?fields=id,name,owned_whatsapp_business_accounts{id,name}&access_token=${encodeURIComponent(exchange.access_token)}`
      );
      if (wabaResponse.ok) {
        const businesses = await wabaResponse.json();
        const business = Array.isArray(businesses.data) ? businesses.data[0] : null;
        wabaId = business?.owned_whatsapp_business_accounts?.data?.[0]?.id || null;
        if (wabaId) {
          const phoneResponse = await fetch(
            `https://graph.facebook.com/${graphVersion}/${wabaId}/phone_numbers?fields=id,display_phone_number&access_token=${encodeURIComponent(exchange.access_token)}`
          );
          if (phoneResponse.ok) {
            const phones = await phoneResponse.json();
            phoneNumberId = Array.isArray(phones.data) ? phones.data[0]?.id || null : null;
          }
        }
      }
    }

    const integrationUpsert: Record<string, unknown> = {
      channel: oauthState.channel,
      connection_status: 'connected',
      connected_by: oauthState.employee_id,
      account_name: oauthState.channel === 'instagram'
        ? selectedPage?.instagram_business_account?.name || me.name || 'Authorized Instagram account'
        : selectedPage?.name || me.name || 'Authorized Meta account',
      account_id: me.id || null,
      page_id: oauthState.channel === 'messenger' ? selectedPage?.id || null : null,
      instagram_account_id: instagramAccountId,
      phone_number_id: phoneNumberId,
      waba_id: wabaId,
      updated_at: new Date().toISOString(),
      last_error: null
    };

    const { data: integration, error: integrationError } = await admin
      .from('meta_integrations')
      .upsert(integrationUpsert, { onConflict: 'channel' })
      .select()
      .single();
    if (integrationError) throw integrationError;

    await admin
      .from('meta_credentials')
      .upsert({
        integration_id: integration.id,
        access_token: exchange.access_token,
        updated_at: new Date().toISOString()
      });

    return Response.redirect(`${dashboardUrl}?integration=${oauthState.channel}&status=connected`, 302);
  } catch (error) {
    const dashboardUrl = Deno.env.get('META_DASHBOARD_URL') || '/';
    return Response.redirect(`${dashboardUrl}?integration_error=${encodeURIComponent(safeError(error))}`, 302);
  }
});
