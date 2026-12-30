-- Bug reports and ideas sent from the app ("Erros e sugestões").
-- Read them in Table Editor, schema mural_private, table feedback.
-- Safe to run again.
begin;

create table if not exists mural_private.feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('erro', 'sugestao')),
  message text not null check (length(message) between 1 and 2000),
  -- Copied from the account, to answer the person.
  email text not null,
  app_version text not null check (length(app_version) <= 40),
  device text not null check (length(device) <= 400),
  -- For whoever reads: tick when it is dealt with.
  resolved boolean not null default false,
  user_id uuid not null references auth.users(id) on delete cascade
);
create index if not exists feedback_user_created
  on mural_private.feedback (user_id, created_at);
alter table mural_private.feedback enable row level security;
revoke all on mural_private.feedback from public, anon, authenticated;

-- Saves one message from the signed-in person, up to 10 in 24 hours.
create or replace function public.mural_feedback_send(
  p_kind text,
  p_message text,
  p_app_version text,
  p_device text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null or not exists (
    select 1 from mural_private.manual_access
    where user_id = caller and valid_until > now()
  ) then
    raise exception 'denied' using errcode = '42501';
  end if;
  if (
    select count(*) from mural_private.feedback
    where user_id = caller and created_at > now() - interval '24 hours'
  ) >= 10 then
    return 'limited';
  end if;
  insert into mural_private.feedback
    (user_id, email, kind, message, app_version, device)
  values (
    caller,
    coalesce((select users.email from auth.users as users where users.id = caller), ''),
    p_kind,
    btrim(p_message),
    left(coalesce(p_app_version, ''), 40),
    left(coalesce(p_device, ''), 400)
  );
  return 'saved';
end;
$$;

revoke all on function public.mural_feedback_send(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.mural_feedback_send(text, text, text, text)
  to authenticated;

commit;
