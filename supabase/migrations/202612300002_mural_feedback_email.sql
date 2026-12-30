-- E-mails the owner each new message from "Erros e sugestões", through
-- Resend. Needs three secrets in the Vault (docs/SUPABASE.md):
--   mural_resend_key     a Resend API key, with "Sending access"
--   mural_feedback_from  an address of the domain verified in Resend
--   mural_feedback_to    where the notices arrive
-- Without them, messages are still saved and no e-mail is sent.
-- Safe to run again.
begin;

create extension if not exists pg_net;

create or replace function mural_private.feedback_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  api_key text;
  sender text;
  recipient text;
  label text := case new.kind when 'erro' then 'Erro' else 'Sugestão' end;
begin
  select btrim(decrypted_secret) into api_key
  from vault.decrypted_secrets where name = 'mural_resend_key';
  select btrim(decrypted_secret) into sender
  from vault.decrypted_secrets where name = 'mural_feedback_from';
  select btrim(decrypted_secret) into recipient
  from vault.decrypted_secrets where name = 'mural_feedback_to';
  if coalesce(api_key, '') = '' or coalesce(sender, '') = ''
    or coalesce(recipient, '') = '' then
    return new;
  end if;
  -- Queued: it leaves after the message is saved, without making the person wait.
  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || api_key
    ),
    body := jsonb_strip_nulls(jsonb_build_object(
      'from', 'Mural dos Sonhos <' || sender || '>',
      'to', jsonb_build_array(recipient),
      -- "Responder" in the e-mail writes to the person.
      'reply_to', nullif(new.email, ''),
      'subject', label || ': '
        || left(btrim(regexp_replace(new.message, '\s+', ' ', 'g')), 60),
      'text', new.message
        || E'\n\n---\nDe: ' || new.email
        || E'\nVersão do app: ' || new.app_version
        || E'\nAparelho: ' || new.device
        || E'\nMensagem nº ' || new.id
    )),
    timeout_milliseconds := 30000
  );
  return new;
exception when others then
  -- A failed notice never loses the message.
  raise warning 'feedback e-mail: %', sqlerrm;
  return new;
end;
$$;
revoke all on function mural_private.feedback_email()
  from public, anon, authenticated;

drop trigger if exists feedback_email on mural_private.feedback;
create trigger feedback_email
  after insert on mural_private.feedback
  for each row execute function mural_private.feedback_email();

commit;
