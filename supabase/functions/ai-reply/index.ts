import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed.' }), { status: 405 });
  }

  const provider = Deno.env.get('AI_PROVIDER');
  const apiKey = Deno.env.get('AI_API_KEY');
  if (!provider || !apiKey) {
    return new Response(JSON.stringify({
      success: false,
      error: 'AI provider is not configured.',
      ai_enabled: false
    }), { status: 503, headers: { 'Content-Type': 'application/json' } });
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } }
  );
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    return new Response(JSON.stringify({ error: 'Authentication required.' }), { status: 401 });
  }

  return new Response(JSON.stringify({
    success: false,
    error: 'Provider-specific AI endpoint not configured.',
    ai_enabled: false
  }), { status: 501, headers: { 'Content-Type': 'application/json' } });
});
