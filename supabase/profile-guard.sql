-- Stops a signed-in user editing the parts of their own profile that decide
-- what they are allowed to do.
--
-- The hole: `profiles_self_update` lets a user update their own row, and RLS
-- is row-level, not column-level, so "their own row" meant every column of it.
-- With the anon key that ships in the browser and their own session, anyone
-- could send
--     PATCH /rest/v1/profiles?id=eq.<their id>   { "role": "admin" }
-- or { "subscription_tier": "resident" } and hold admin, or the top tier, for
-- nothing. Admin then opens every user's email, every profile and every
-- record (`records_update` allows is_admin()), and the feature gates.
--
-- The app's own writes to `profiles` are username, bio, is_public,
-- avatar_url, display_name and preferences. Everything else is written by
-- `/api/*` with the service role (Stripe webhook, scan counter) or by an
-- admin from the admin panel.
--
-- A trigger rather than column grants: a column grant applies to the whole
-- `authenticated` role, which is also what the admin panel signs in as, so it
-- would have taken tier changes away from the admin along with everybody
-- else. The trigger lets admins and the service role through and refuses
-- everyone else.
--
-- SECURITY INVOKER on purpose: inside a definer function current_user is the
-- function's owner, and the service-role check below would always pass.

create or replace function public.guard_profile_columns()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  -- The server (service role) and direct database sessions are trusted.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if public.is_admin() then
    return new;
  end if;
  if new.id                        is distinct from old.id
  or new.email                     is distinct from old.email
  or new.role                      is distinct from old.role
  or new.created_at                is distinct from old.created_at
  or new.subscription_tier         is distinct from old.subscription_tier
  or new.subscription_status       is distinct from old.subscription_status
  or new.stripe_customer_id        is distinct from old.stripe_customer_id
  or new.stripe_subscription_id    is distinct from old.stripe_subscription_id
  or new.subscription_amount_pence is distinct from old.subscription_amount_pence
  or new.subscription_currency     is distinct from old.subscription_currency
  or new.subscription_interval     is distinct from old.subscription_interval
  or new.subscription_started_at   is distinct from old.subscription_started_at
  or new.current_period_end        is distinct from old.current_period_end
  or new.cancel_at_period_end      is distinct from old.cancel_at_period_end
  or new.scans_this_period         is distinct from old.scans_this_period
  or new.scans_period_end          is distinct from old.scans_period_end
  then
    raise exception 'profile column is not editable' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_profile_columns on public.profiles;
create trigger guard_profile_columns
  before update on public.profiles
  for each row execute function public.guard_profile_columns();

-- Same shape of hole, smaller: `messages_update` lets the RECIPIENT update a
-- message so they can mark it read, and nothing stopped them rewriting its
-- text or its sender. Only read_at may change.
create or replace function public.guard_message_columns()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if (to_jsonb(new) - 'read_at') is distinct from (to_jsonb(old) - 'read_at') then
    raise exception 'only read_at is editable on a message' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_message_columns on public.messages;
create trigger guard_message_columns
  before update on public.messages
  for each row execute function public.guard_message_columns();

-- Linter: pin the search_path on the two trigger helpers that lacked it.
alter function public.set_updated_at() set search_path = public;
alter function public.touch_wishlist_item() set search_path = public;
