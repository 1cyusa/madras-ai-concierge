create table if not exists public.meta_integrations (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('whatsapp', 'instagram', 'messenger')),
  account_name text,
  account_id text,
  business_id text,
  page_id text,
  phone_number_id text,
  waba_id text,
  instagram_account_id text,
  connection_status text not null default 'disconnected',
  token_expires_at timestamptz,
  last_webhook_at timestamptz,
  last_outgoing_at timestamptz,
  last_error text,
  connected_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.meta_credentials (
  integration_id uuid primary key references public.meta_integrations(id) on delete cascade,
  access_token text not null,
  refresh_token text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.meta_oauth_states (
  state text primary key,
  channel text not null,
  employee_id uuid,
  redirect_uri text,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.meta_webhook_events (
  id bigserial primary key,
  channel text not null,
  event_id text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text,
  unique(channel, event_id)
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid,
  action text not null,
  details jsonb,
  created_at timestamptz not null default now()
);

alter table public.conversations
  add column if not exists handling_state text,
  add column if not exists staff_takeover_at timestamptz,
  add column if not exists staff_taken_over_by uuid,
  add column if not exists unread_count integer not null default 0,
  add column if not exists external_sender_id text,
  add column if not exists external_recipient_id text,
  add column if not exists meta_page_id text,
  add column if not exists meta_integration_id uuid;

alter table public.messages
  add column if not exists external_message_id text,
  add column if not exists message_type text,
  add column if not exists attachment_metadata jsonb,
  add column if not exists delivery_status text,
  add column if not exists retry_count integer not null default 0;

alter table public.guests
  add column if not exists whatsapp_id text,
  add column if not exists instagram_id text,
  add column if not exists messenger_id text;

alter table public.bookings
  add column if not exists conversation_id uuid,
  add column if not exists assistance_type text;

create unique index if not exists meta_integrations_channel_key
  on public.meta_integrations(channel);
create unique index if not exists messages_external_message_id_key
  on public.messages(external_message_id)
  where external_message_id is not null;
create index if not exists conversations_external_sender_idx
  on public.conversations(channel, external_sender_id);
create index if not exists guests_whatsapp_id_idx on public.guests(whatsapp_id);
create index if not exists guests_instagram_id_idx on public.guests(instagram_id);
create index if not exists guests_messenger_id_idx on public.guests(messenger_id);

alter table public.meta_integrations enable row level security;
alter table public.meta_credentials enable row level security;
alter table public.meta_oauth_states enable row level security;
alter table public.meta_webhook_events enable row level security;

drop policy if exists "active employees read meta integrations" on public.meta_integrations;
create policy "active employees read meta integrations"
  on public.meta_integrations for select
  to authenticated
  using (
    exists (
      select 1 from public.employees e
      where e.user_id = auth.uid() and e.is_active = true
    )
  );

drop policy if exists "managers read webhook event health" on public.meta_webhook_events;
create policy "managers read webhook event health"
  on public.meta_webhook_events for select
  to authenticated
  using (
    exists (
      select 1 from public.employees e
      where e.user_id = auth.uid()
        and e.is_active = true
        and e.role = 'manager'
    )
  );

revoke all on public.meta_credentials from anon, authenticated;
revoke all on public.meta_oauth_states from anon, authenticated;
