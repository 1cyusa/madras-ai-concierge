-- Production repair migration for project fofmwoaylrgwfsqymxjc.
-- Idempotent additions only. No existing table or row is dropped.

alter table public.bookings
  add column if not exists hold_expires_at timestamptz,
  add column if not exists requires_payment boolean not null default false,
  add column if not exists hold_created_at timestamptz,
  add column if not exists source text,
  add column if not exists requested_room_type text,
  add column if not exists room_id uuid,
  add column if not exists assistance_type text,
  add column if not exists conversation_id uuid,
  add column if not exists staff_id uuid,
  add column if not exists notes text,
  add column if not exists updated_at timestamptz default now();

alter table public.conversations
  add column if not exists handling_state text,
  add column if not exists staff_taken_over_by uuid,
  add column if not exists unread_count integer not null default 0,
  add column if not exists external_sender_id text,
  add column if not exists channel text,
  add column if not exists ai_enabled boolean not null default false,
  add column if not exists staff_takeover boolean not null default false,
  add column if not exists updated_at timestamptz default now();

alter table public.messages
  add column if not exists external_message_id text,
  add column if not exists message_type text,
  add column if not exists attachment_metadata jsonb,
  add column if not exists delivery_status text,
  add column if not exists employee_id uuid;

alter table public.guests
  add column if not exists whatsapp_id text,
  add column if not exists instagram_id text,
  add column if not exists messenger_id text,
  add column if not exists preferred_language text default 'en';

alter table public.payments
  add column if not exists booking_id uuid,
  add column if not exists receipt_path text,
  add column if not exists receipt_url text,
  add column if not exists verified_by uuid,
  add column if not exists verified_at timestamptz,
  add column if not exists rejection_reason text,
  add column if not exists transaction_reference text,
  add column if not exists updated_at timestamptz default now();

alter table public.payment_methods
  add column if not exists instructions text,
  add column if not exists required_guest_information jsonb,
  add column if not exists currency text,
  add column if not exists is_active boolean not null default true,
  add column if not exists updated_at timestamptz default now();

alter table public.rooms
  add column if not exists room_number text,
  add column if not exists room_type text,
  add column if not exists description text,
  add column if not exists price_per_night numeric,
  add column if not exists currency text default 'RWF',
  add column if not exists max_occupancy integer,
  add column if not exists amenities jsonb,
  add column if not exists is_active boolean not null default true;

alter table public.knowledge_base
  add column if not exists category text,
  add column if not exists content text,
  add column if not exists is_published boolean not null default false,
  add column if not exists updated_at timestamptz default now();

alter table public.knowledge_base_submissions
  add column if not exists title text,
  add column if not exists category text,
  add column if not exists content text,
  add column if not exists status text not null default 'pending',
  add column if not exists submitted_by uuid,
  add column if not exists reviewer_id uuid,
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_notes text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

create index if not exists bookings_hold_expiry_idx
  on public.bookings(hold_expires_at) where hold_expires_at is not null;
create index if not exists bookings_room_dates_idx
  on public.bookings(room_id, check_in, check_out);
create unique index if not exists messages_external_message_unique_idx
  on public.messages(external_message_id) where external_message_id is not null;
create index if not exists guests_whatsapp_idx on public.guests(whatsapp_id);
create index if not exists guests_instagram_idx on public.guests(instagram_id);
create index if not exists guests_messenger_idx on public.guests(messenger_id);

insert into storage.buckets (id, name, public)
values ('payment-receipts', 'payment-receipts', false)
on conflict (id) do update set public = false;

create or replace function public.expire_booking_holds()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  changed_count integer;
begin
  update public.bookings
  set status = 'cancelled',
      hold_expires_at = null,
      updated_at = now()
  where status = 'held'
    and hold_expires_at is not null
    and hold_expires_at <= now();
  get diagnostics changed_count = row_count;
  return changed_count;
end;
$$;

revoke all on function public.expire_booking_holds() from public, anon;
grant execute on function public.expire_booking_holds() to authenticated;

create or replace function public.confirm_booking_after_payment(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.employees e
    where e.user_id = auth.uid()
      and e.is_active = true
  ) then
    raise exception 'Authenticated active employee required';
  end if;

  if exists (
    select 1 from public.bookings b
    where b.id = p_booking_id
      and coalesce(b.requires_payment, false) = true
  ) then
    if not exists (
      select 1 from public.payments p
      where p.booking_id = p_booking_id
        and p.status = 'verified'
    ) then
      raise exception 'Verified payment required';
    end if;
  end if;

  update public.bookings
  set status = 'confirmed',
      hold_expires_at = null,
      updated_at = now()
  where id = p_booking_id
    and status in ('held', 'pending');
end;
$$;

revoke all on function public.confirm_booking_after_payment(uuid) from public, anon;
grant execute on function public.confirm_booking_after_payment(uuid) to authenticated;
