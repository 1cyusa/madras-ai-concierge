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
      .select('id, is_active')
      .eq('user_id', auth.user.id)
      .maybeSingle();
    if (!employee?.is_active) return json({ error: 'Active employee required.' }, 403);

    const body = await req.json();
    const conversationId = String(body.conversationId || '');
    const content = String(body.content || '').trim();
    if (!conversationId || !content) return json({ error: 'Conversation and message are required.' }, 400);

    const { data: conversation, error: conversationError } = await admin
      .from('conversations')
      .select('*')
      .eq('id', conversationId)
      .maybeSingle();
    if (conversationError) throw conversationError;
    if (!conversation) return json({ error: 'Conversation not found.' }, 404);

    const channel = String(conversation.channel || '').toLowerCase();
    if (!['whatsapp', 'instagram', 'messenger'].includes(channel)) {
      return json({ error: 'This conversation is not connected to a Meta channel.' }, 400);
    }
    if (conversation.handling_state === 'staff_handled' && conversation.staff_taken_over_by !== employee.id) {
      // Any active employee may send while staff-handled; assignment is not a security boundary.
    }

    const { data: integration } = await admin
      .from('meta_integrations')
      .select('*')
      .eq('channel', channel)
      .eq('connection_status', 'connected')
      .maybeSingle();
    if (!integration) return json({ error: 'The Meta channel is not connected.' }, 409);

    const { data: credential } = await admin
      .from('meta_credentials')
      .select('access_token')
      .eq('integration_id', integration.id)
      .maybeSingle();
    if (!credential?.access_token) return json({ error: 'Meta authorization is missing. Reconnect the channel.' }, 409);

    const recipient = conversation.external_sender_id;
    if (!recipient) return json({ error: 'The platform recipient identifier is missing.' }, 422);

    const graphVersion = Deno.env.get('META_GRAPH_VERSION') || 'v24.0';
    let endpoint = '';
    let payload: Record<string, unknown> = {};

    if (channel === 'whatsapp') {
      if (!integration.phone_number_id) return json({ error: 'WhatsApp phone number is not configured.' }, 422);
      endpoint = `https://graph.facebook.com/${graphVersion}/${integration.phone_number_id}/messages`;
      payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipient,
        type: 'text',
        text: { body: content, preview_url: false }
      };
    } else {
      const recipientId = channel === 'messenger'
        ? integration.page_id
        : integration.instagram_account_id;
      if (!recipientId) return json({ error: `${channel} account is not configured.` }, 422);
      endpoint = `https://graph.facebook.com/${graphVersion}/${recipientId}/messages`;
      payload = {
        recipient: { id: recipient },
        message: { text: content }
      };
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${credential.access_token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    const responseBody = await response.json();
    if (!response.ok) {
      const errorCode = responseBody.error?.code ? ` (code ${responseBody.error.code})` : '';
      await admin.from('meta_integrations').update({
        connection_status: response.status === 401 ? 'authorization_expired' : 'connection_error',
        last_error: (responseBody.error?.message || 'Meta rejected the outgoing message.') + errorCode,
        updated_at: new Date().toISOString()
      }).eq('id', integration.id);
      return json({ error: 'Meta rejected the outgoing message.' }, 422);
    }

    const externalMessageId = responseBody.messages?.[0]?.id || responseBody.message_id || null;
    if (!externalMessageId) {
      return json({ error: 'Meta accepted the request but did not return a message identifier.' }, 502);
    }

    const { data: message, error: messageError } = await admin
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_type: 'employee',
        employee_id: employee.id,
        content,
        language: 'en',
        external_message_id: externalMessageId,
        message_type: 'text',
        delivery_status: 'sent'
      })
      .select()
      .single();
    if (messageError) throw messageError;

    await admin.from('conversations').update({
      last_message_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }).eq('id', conversationId);
    await admin.from('meta_integrations').update({
      last_outgoing_at: new Date().toISOString(),
      last_error: null,
      connection_status: 'connected',
      updated_at: new Date().toISOString()
    }).eq('id', integration.id);

    return json({ success: true, message });
  } catch (error) {
    return json({ error: safeError(error) }, 500);
  }
});
