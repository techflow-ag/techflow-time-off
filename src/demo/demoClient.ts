// Faux client Supabase pour le mode démo (développement uniquement).
//
// Activé par `VITE_DEMO=1 npm run dev` : vite.config.ts remplace alors
// `@/integrations/supabase/client` par ce fichier. Jamais utilisé par
// `npm run build` (l'alias n'existe qu'en `vite serve`). Aucune requête
// réseau, aucune donnée réelle : tout est fictif et vit en mémoire.
//
// Choix du rôle par l'URL : `?demo=admin` (par défaut), `?demo=employee`,
// `?demo=none` (écran de connexion). Le choix est gardé en sessionStorage.
// Écran « définir le mot de passe » : `/#type=recovery`.
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Database, Tables } from '@/integrations/supabase/types';

type Role = 'admin' | 'employee' | 'none';
type TableName = keyof Database['public']['Tables'];

const ADMIN_ID = 'demo-admin';
const EMPLOYEE_ID = 'demo-employee';

function readRole(): Role {
  const fromUrl = new URLSearchParams(window.location.search).get('demo');
  if (fromUrl === 'admin' || fromUrl === 'employee' || fromUrl === 'none') {
    sessionStorage.setItem('demo-role', fromUrl);
    return fromUrl;
  }
  const stored = sessionStorage.getItem('demo-role');
  return stored === 'employee' || stored === 'none' ? stored : 'admin';
}

let role: Role = readRole();

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const stamp = (offset: number) => `${day(offset)}T09:30:00.000Z`;

const person = (
  id: string,
  first_name: string,
  last_name: string,
  hire_date: string | null,
  extra: Partial<Tables<'profiles'>> = {},
): Tables<'profiles'> => ({
  id,
  first_name,
  last_name,
  email: `${first_name}.${last_name}`.toLowerCase().replace(/[^a-z.]/g, '') + '@exemple.test',
  hire_date,
  departure_date: null,
  avatar_url: null,
  is_active: true,
  leave_balance: 0,
  monthly_accrual: 1.5,
  monthly_holiday_accrual: 1.08,
  created_at: stamp(-300),
  ...extra,
});

const db: { [K in TableName]: Tables<K>[] } = {
  profiles: [
    person(ADMIN_ID, 'Alex', 'Demo', '2023-01-02'),
    person(EMPLOYEE_ID, 'Camille', 'Exemple', '2024-03-04'),
    person('demo-3', 'Jean-Baptiste', 'De La Fontaine-Rochefoucauld', '2025-02-10'),
    person('demo-4', 'Sophie', 'Martin', '2025-09-01'),
    person('demo-5', 'Lucas', 'Bernard', '2026-06-15'),
    person('demo-6', 'Chloé', 'Dubois', '2024-11-20'),
    person('demo-7', 'Hugo', 'Leroy', '2023-05-05', {
      is_active: false,
      departure_date: '2026-10-31',
    }),
  ],
  user_roles: [
    { id: 'r1', user_id: ADMIN_ID, role: 'admin' },
    { id: 'r2', user_id: EMPLOYEE_ID, role: 'employee' },
  ],
  leave_requests: [],
  notifications: [
    { id: 'n1', user_id: ADMIN_ID, title: 'Nouvelle demande de congé', message: 'Camille Exemple a demandé 3 jours de congés payés.', is_read: false, link: null, created_at: stamp(0) },
    { id: 'n2', user_id: ADMIN_ID, title: 'Nouvelle demande de congé', message: 'Jean-Baptiste De La Fontaine-Rochefoucauld a demandé une demi-journée (jour férié) pour un rendez-vous administratif à la préfecture.', is_read: false, link: null, created_at: stamp(-1) },
    { id: 'n3', user_id: ADMIN_ID, title: 'Demande annulée', message: 'Sophie Martin a annulé sa demande.', is_read: true, link: null, created_at: stamp(-4) },
    { id: 'n4', user_id: EMPLOYEE_ID, title: 'Congé approuvé', message: 'Votre demande du 05/01 au 09/01 a été approuvée.', is_read: false, link: null, created_at: stamp(-2) },
  ],
};

let seq = 0;
const leave = (
  employee_id: string,
  start: number,
  end: number,
  number_of_days: number,
  type: Tables<'leave_requests'>['type'],
  status: Tables<'leave_requests'>['status'],
  extra: Partial<Tables<'leave_requests'>> = {},
) => {
  seq += 1;
  db.leave_requests.push({
    id: `l${seq}`,
    employee_id,
    start_date: day(start),
    end_date: day(end),
    number_of_days,
    type,
    status,
    reason: null,
    admin_comment: null,
    reviewed_at: null,
    reviewed_by: null,
    created_at: stamp(start - 10 - seq),
    ...extra,
  });
};

leave(EMPLOYEE_ID, 7, 9, 3, 'paid_leave', 'pending', { reason: 'Vacances en famille', created_at: stamp(0) });
leave('demo-3', 2, 2, 0.5, 'public_holiday', 'pending', { reason: 'Rendez-vous administratif à la préfecture, prévu de longue date, impossible à déplacer.', created_at: stamp(-1) });
leave('demo-4', 0, 4, 5, 'paid_leave', 'approved', { admin_comment: 'Bonnes vacances !' });
leave('demo-6', -1, 1, 3, 'sick_leave', 'approved');
leave('demo-5', 0, 0, 1, 'other', 'approved', { admin_comment: 'Formation interne validée par le responsable produit.' });
leave(EMPLOYEE_ID, 15, 19, 5, 'paid_leave', 'approved', { admin_comment: 'OK' });
leave(EMPLOYEE_ID, -40, -38, 3, 'paid_leave', 'approved');
leave(EMPLOYEE_ID, -20, -20, 1, 'unpaid_leave', 'rejected', { admin_comment: "Période de clôture, merci de proposer une autre date." });
leave(EMPLOYEE_ID, -60, -59, 2, 'public_holiday', 'cancelled');
leave('demo-3', -30, -26, 5, 'paid_leave', 'approved');
leave('demo-4', 20, 30, 9, 'paid_leave', 'rejected', { admin_comment: 'Trop de monde absent sur cette période.' });
leave('demo-6', 10, 11, 2, 'public_holiday', 'approved');
leave('demo-7', -90, -85, 4, 'paid_leave', 'approved');

const currentUserId = () => (role === 'admin' ? ADMIN_ID : role === 'employee' ? EMPLOYEE_ID : null);

function session() {
  const id = currentUserId();
  if (!id) return null;
  const p = db.profiles.find((x) => x.id === id)!;
  return {
    access_token: 'demo',
    refresh_token: 'demo',
    token_type: 'bearer',
    expires_in: 3600,
    user: { id, email: p.email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: p.created_at },
  };
}

type Listener = (event: string, s: ReturnType<typeof session>) => void;
const listeners = new Set<Listener>();
const emit = (event: string) => listeners.forEach((l) => l(event, session()));

type Filter = (row: any) => boolean;

class Query implements PromiseLike<{ data: any; error: null; count?: number }> {
  private filters: Filter[] = [];
  private sorts: { col: string; asc: boolean }[] = [];
  private max: number | null = null;
  private one: 'single' | 'maybe' | null = null;
  private joinProfiles = false;
  private op: 'select' | 'update' | 'insert' | 'delete' = 'select';
  private payload: any = null;

  constructor(private table: TableName) {}

  select(columns = '*') {
    if (this.op === 'select' && columns.includes('profiles!')) this.joinProfiles = true;
    return this;
  }
  update(values: any) { this.op = 'update'; this.payload = values; return this; }
  insert(values: any) { this.op = 'insert'; this.payload = values; return this; }
  delete() { this.op = 'delete'; return this; }
  eq(col: string, v: any) { this.filters.push((r) => r[col] === v); return this; }
  neq(col: string, v: any) { this.filters.push((r) => r[col] !== v); return this; }
  in(col: string, vs: any[]) { this.filters.push((r) => vs.includes(r[col])); return this; }
  gte(col: string, v: any) { this.filters.push((r) => r[col] >= v); return this; }
  lte(col: string, v: any) { this.filters.push((r) => r[col] <= v); return this; }
  order(col: string, opts?: { ascending?: boolean }) { this.sorts.push({ col, asc: opts?.ascending !== false }); return this; }
  limit(n: number) { this.max = n; return this; }
  single() { this.one = 'single'; return this; }
  maybeSingle() { this.one = 'maybe'; return this; }

  private run() {
    const rows = db[this.table] as any[];
    if (this.op === 'insert') {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload];
      list.forEach((v: any) => rows.push({ id: `new-${Date.now()}`, created_at: new Date().toISOString(), status: 'pending', admin_comment: null, reviewed_at: null, reviewed_by: null, reason: null, ...v }));
      return { data: null, error: null };
    }
    let matched = rows.filter((r) => this.filters.every((f) => f(r)));
    if (this.op === 'update') {
      matched.forEach((r) => Object.assign(r, this.payload));
      return { data: null, error: null };
    }
    if (this.op === 'delete') {
      db[this.table] = rows.filter((r) => !matched.includes(r)) as any;
      return { data: null, error: null };
    }
    matched = [...matched];
    for (const s of [...this.sorts].reverse()) {
      matched.sort((a, b) => (a[s.col] === b[s.col] ? 0 : (a[s.col] > b[s.col] ? 1 : -1) * (s.asc ? 1 : -1)));
    }
    if (this.max !== null) matched = matched.slice(0, this.max);
    let data: any = matched.map((r) => (this.joinProfiles ? { ...r, profiles: db.profiles.find((p) => p.id === r.employee_id) ?? null } : { ...r }));
    if (this.one) data = data[0] ?? null;
    return { data, error: null };
  }

  then<A = any, B = never>(ok?: ((v: any) => A | PromiseLike<A>) | null, ko?: ((e: any) => B | PromiseLike<B>) | null) {
    return new Promise((resolve) => setTimeout(() => resolve(this.run()), 30)).then(ok, ko);
  }
}

const channel = {
  on() { return channel; },
  subscribe() { return channel; },
  unsubscribe() { return Promise.resolve('ok'); },
};

export const supabase: any = {
  from: (table: TableName) => new Query(table),
  channel: () => channel,
  removeChannel: () => Promise.resolve('ok'),
  auth: {
    getSession: async () => ({ data: { session: session() }, error: null }),
    onAuthStateChange: (cb: Listener) => {
      listeners.add(cb);
      setTimeout(() => cb('INITIAL_SESSION', session()), 0);
      return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } };
    },
    signInWithPassword: async () => {
      role = 'admin';
      sessionStorage.setItem('demo-role', role);
      emit('SIGNED_IN');
      return { data: { session: session() }, error: null };
    },
    signOut: async () => {
      role = 'none';
      sessionStorage.setItem('demo-role', role);
      emit('SIGNED_OUT');
      return { error: null };
    },
    signUp: async () => ({ data: {}, error: null }),
    resetPasswordForEmail: async () => ({ data: {}, error: null }),
    updateUser: async () => ({ data: {}, error: null }),
  },
  functions: {
    invoke: async (_name: string, opts?: { body?: any }) =>
      opts?.body?.action === 'resetPassword'
        ? { data: { tempPassword: 'Demo-Temp-2026!' }, error: null }
        : { data: {}, error: null },
  },
  storage: {
    from: () => ({
      upload: async () => ({ data: {}, error: null }),
      getPublicUrl: () => ({ data: { publicUrl: '' } }),
    }),
  },
};
