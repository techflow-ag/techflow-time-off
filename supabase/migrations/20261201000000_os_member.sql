-- TechFlow OS et le wiki lisent l'équipe ici (01/12/2026, décision de Max : Leave Management = seule table des comptes).
-- L'OS n'a que la clé publique (anon) : cette fonction ne répond que s'il fournit le secret partagé, dont seul le
-- condensé SHA-256 est stocké (schéma « private », jamais exposé par l'API). Elle ne renvoie que actif / admin / nom.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.os_link (secret_hash text primary key, created_at timestamptz not null default now());
revoke all on private.os_link from public, anon, authenticated;

create or replace function public.os_member(p_email text, p_secret text)
returns table (active boolean, is_admin boolean, name text)
language sql
security definer
set search_path = public, private, extensions
as $$
  select p.is_active,
         exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'admin'),
         trim(p.first_name || ' ' || p.last_name)
  from public.profiles p
  where lower(p.email) = lower(trim(p_email))
    and exists (select 1 from private.os_link l where l.secret_hash = encode(extensions.digest(p_secret, 'sha256'), 'hex'))
  limit 1
$$;
revoke all on function public.os_member(text, text) from public;
grant execute on function public.os_member(text, text) to anon;
-- le condensé du secret est inséré à part (jamais dans le dépôt)
