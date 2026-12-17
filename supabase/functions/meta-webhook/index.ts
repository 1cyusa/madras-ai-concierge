import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, json, safeError } from '../_shared/meta.ts';

async function verifySignature(rawBody: string, signature: string | null, appSecret: string) {
  if (!signature?.startsWith('sha256=')) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(appSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signatureBytes = await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody));
  const expected = `sha256=${Array.from(new Uint8Array(signatureBytes)).map(byte =>
    byte.toString(16).padStart(2, '0')
  ).join('')}`;
  return expected === signature;
}

function eventPlaceholder(change: Record<string, unknown>) {
  const type = String(change.field || 'unsupported');
  return `[Unsupported ${type} message]`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders() });
  const url = new URL(req.url);

  if (req.method === 'GET') {
    const mode = url.searchParams.get('hub.mode');
    const token = url.searchParams.get('hub.verify_token');
    const challenge = url.searchParams.get('hub.challenge');
    if (mode === 'subscribe' && token && token === Deno.env.get('META_WEBHOOK_VERIFY_TOKEN')) {
      return new Response(challenge || '', { status: 200 });
    }
    return json({ error: 'Webhook verification failed.' }, 403);
  }
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const rawBody = await req.text();
  const appSecret = Deno.env.get('META_APP_SECRET');
  if (!appSecret) return json({ error: 'Webhook is not configured.' }, 503);
  if (!(await verifySignature(rawBody, req.headers.get('x-hub-signature-256'), appSecret))) {
    return json({ error: 'Invalid webhook signature.' }, 403);
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return json({ error: 'Invalid JSON payload.' }, 400);
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );
  const channelHint = url.searchParams.get('channel');
  const entries = Array.isArray(payload.entry) ? payload.entry as Record<string, unknown>[] : [];

  for (const entry of entries) {
    const entryId = String(entry.id || '');
    const changes = Array.isArray(entry.changes) ? entry.changes as Record<string, unknown>[] : [];
    const messaging = Array.isArray(entry.messaging) ? entry.messaging as Record<string, unknown>[] : [];
    const isInstagramOrMessenger = changes.length > 0 || messaging.length > 0;
    const channel = channelHint || (entry.messaging?.length ? 'messenger' : 'whatsapp');

    if (isInstagramOrMessenger) {
      for (const item of [...changes, ...messaging]) {
        const value = item.value || item;
        await processSocialEvent(admin, channel, entryId, value as Record<string, unknown>);
      }
    } else {
      await processWhatsAppEntry(admin, entry);
    }
  }

  return json({ success: true });
});

async function processSocialEvent(admin: any, channelHint: string, entryId: string, value: Record<string, unknown>) {
  const messages = Array.isArray(value.messages) ? value.messages as Record<string, unknown>[] : [];
  const senderId = value.sender?.id || value.from?.id;
  const recipientId = value.recipient?.id;
  const channel = channelHint === 'instagram' || value.messaging_product === 'instagram'
    ? 'instagram'
    : 'messenger';

  for (const message of messages) {
    const externalId = String(message.mid || message.id || '');
    if (!externalId) continue;
    await insertDeduplicatedEvent(admin, channel, externalId, async () => {
      const guestExternalId = String(senderId || '');
      const guestColumn = channel === 'instagram' ? 'instagram_id' : 'messenger_id';
      const { data: guest } = await findOrCreateGuest(admin, guestExternalId, guestColumn);
      const conversation = await findOrCreateConversation(admin, channel, guest.id, guestExternalId, recipientId ? String(recipientId) : null);
      await saveIncomingMessage(admin, conversation, message, channel);
    });
  }
}

async function processWhatsAppEntry(admin: any, entry: Record<string, unknown>) {
  const changes = Array.isArray(entry.changes) ? entry.changes as Record<string, unknown>[] : [];
  for (const change of changes) {
    const value = (change.value || {}) as Record<string, unknown>;
    const phoneNumberId = value.metadata && typeof value.metadata === 'object'
      ? String((value.metadata as Record<string, unknown>).phone_number_id || '')
      : '';
    const incoming = Array.isArray(value.messages) ? value.messages as Record<string, unknown>[] : [];
    for (const message of incoming) {
      const externalId = String(message.id || '');
      if (!externalId) continue;
      await insertDeduplicatedEvent(admin, 'whatsapp', externalId, async () => {
        const whatsappId = String((message.from as string) || '');
        const { data: guest } = await findOrCreateGuest(admin, whatsappId, 'whatsapp_id');
        const conversation = await findOrCreateConversation(admin, 'whatsapp', guest.id, whatsappId, phoneNumberId);
        await saveIncomingMessage(admin, conversation, message, 'whatsapp');
      });
    }
  }
}

async function insertDeduplicatedEvent(admin: any, channel: string, eventId: string, processor: () => Promise<void>) {
  const { data: existing } = await admin
    .from('meta_webhook_events')
    .select('id, processed_at')
    .eq('channel', channel)
    .eq('event_id', eventId)
    .maybeSingle();
  if (existing?.processed_at) return;

  await admin.from('meta_webhook_events').upsert({
    channel,
    event_id: eventId,
    received_at: new Date().toISOString()
  }, { onConflict: 'channel,event_id' });

  try {
    await processor();
    await admin.from('meta_webhook_events')
      .update({ processed_at: new Date().toISOString(), error: null })
      .eq('channel', channel)
      .eq('event_id', eventId);
  } catch (error) {
    await admin.from('meta_webhook_events')
      .update({ error: safeError(error) })
      .eq('channel', channel)
      .eq('event_id', eventId);
  }
}

async function findOrCreateGuest(admin: any, externalId: string, column: string) {
  if (!externalId) throw new Error('External sender identifier is missing.');
  let { data: guest } = await admin
    .from('guests')
    .select('*')
    .eq(column, externalId)
    .maybeSingle();
  if (!guest) {
    const insert: Record<string, unknown> = {
      full_name: 'Meta guest',
      preferred_language: 'en',
      [column]: externalId
    };
    const { data, error } = await admin
      .from('guests')
      .insert(insert)
      .select()
      .single();
    if (error) throw error;
    guest = data;
  }
  return { data: guest };
}

async function findOrCreateConversation(
  admin: any,
  channel: string,
  guestId: string,
  externalSenderId: string,
  externalRecipientId: string | null
) {
  let { data: conversation } = await admin
    .from('conversations')
    .select('*')
    .eq('channel', channel)
    .eq('external_sender_id', externalSenderId)
    .maybeSingle();
  if (!conversation) {
    const { data, error } = await admin
      .from('conversations')
      .insert({
        guest_id: guestId,
        channel,
        status: 'open',
        handling_state: 'ai_handled',
        ai_enabled: false,
        staff_takeover: false,
        unread_count: 1,
        external_sender_id: externalSenderId,
        external_recipient_id: externalRecipientId,
        last_message_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select()
      .single();
    if (error) throw error;
    conversation = data;
  }
  return conversation;
}

async function saveIncomingMessage(
  admin: any,
  conversation: Record<string, unknown>,
  message: Record<string, unknown>,
  channel: string
) {
  const externalId = String(message.mid || message.id || '');
  if (!externalId) return;

  const messageType = String(message.type || (message.text ? 'text' : 'unsupported'));
  let content = '';
  let attachmentMetadata: Record<string, unknown> | null = null;

  if (messageType === 'text' && message.text) {
    content = typeof message.text === 'string'
      ? message.text
      : String((message.text as Record<string, unknown>).body || '');
  } else if (['image', 'document'].includes(messageType)) {
    const media = (message as Record<string, unknown>)[messageType];
    attachmentMetadata = typeof media === 'object' && media
      ? media as Record<string, unknown>
      : { type: messageType };
    content = `[${messageType === 'document' ? 'Document attachment' : 'Image attachment'}]`;
  } else if (messageType === 'unsupported') {
    content = `[Unsupported ${channel} message]`;
  } else {
    content = `[Unsupported ${messageType} message]`;
  }

  const timestampValue = message.timestamp;
  const timestamp = typeof timestampValue === 'string' && /^\d+$/.test(timestampValue)
    ? new Date(Number(timestampValue) * (timestampValue.length === 13 ? 1 : 1000)).toISOString()
    : new Date().toISOString();

  const { error } = await admin
    .from('messages')
    .insert({
      conversation_id: conversation.id,
      sender_type: 'guest',
      content,
      language: 'en',
      external_message_id: externalId,
      message_type: messageType,
      attachment_metadata: attachmentMetadata,
      delivery_status: 'delivered',
      created_at: timestamp
    });
  if (error) throw error;

  await admin
    .from('conversations')
    .update({
      last_message_at: timestamp,
      unread_count: (Number(conversation.unread_count) || 0) + 1,
      updated_at: new Date().toISOString()
    })
    .eq('id', conversation.id);
}
