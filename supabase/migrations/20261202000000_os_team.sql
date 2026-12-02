-- Liste de l'équipe active pour TechFlow OS et le wiki (02/12/2026) : droits par pôle et invitations.
-- Même protection que os_member : secret partagé, dont seul le condensé est stocké.
create or replace function public.os_team(p_secret text)
returns table (email text, name text, is_admin boolean)
language sql
security definer
set search_path = public, private, extensions
as $$
  select lower(p.email), trim(p.first_name || ' ' || p.last_name),
         exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'admin')
  from public.profiles p
  where p.is_active and p.email <> ''
    and exists (select 1 from private.os_link l where l.secret_hash = encode(extensions.digest(p_secret, 'sha256'), 'hex'))
  order by 2
$$;
revoke all on function public.os_team(text) from public;
grant execute on function public.os_team(text) to anon;
