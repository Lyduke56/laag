// A real Postgres inside the test process, with the parts of Supabase the migration relies on.
import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { TripGone, type Backend } from '@/lib/store/shared';

export const SUPABASE = `
  create role anon nologin; create role authenticated nologin;
  create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  -- Supabase opens everything new to both roles, so the migration has to close it.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create publication supabase_realtime;`;

export const migrations = () => readdirSync('supabase/migrations').sort().map(f => readFileSync(`supabase/migrations/${f}`, 'utf8'));
/** `friend` is the login the group shares, made before the migration runs, as its first lines ask. */
export async function openDb() {
  const pg = new PGlite(); await pg.exec(SUPABASE);
  const user = async () => (await pg.query<{ id: string }>('insert into auth.users values (gen_random_uuid()) returning id')).rows[0].id, friend = await user();
  for (const sql of migrations()) await pg.exec(sql);
  const watchers = new Set<{ id: string; tell: (rev?: number) => void }>();
  /** Runs SQL the way the API does: as the visitor's role, with their id. */
  const as = <T>(user: string | null, sql: string, params: unknown[] = []) => pg.transaction(async tx => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user ?? '']);
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    return (await tx.query<T>(sql, params)).rows;
  });
  return {
    pg, as, user, friend,
    /** What lib/store/supabase.ts does over the network, for one visitor. */
    backend(user: string | null): Backend {
      return {
        async call(fn, args) {
          const keys = Object.keys(args), values = Object.values(args).map(v => v && typeof v === 'object' ? JSON.stringify(v) : v);
          try {
            const [{ out }] = await as<{ out: unknown }>(user, `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as out`, values);
            const s = out as { id?: string; rev?: number } | null;
            if (s?.id && /^(save_trip|vote)$/.test(fn)) for (const w of watchers) if (w.id === s.id) w.tell(s.rev);
            return out;
          } catch (e) { throw (e as { code?: string }).code === 'LG404' ? new TripGone() : e; }
        },
        watch(id, tell) { const w = { id, tell }; watchers.add(w); return () => watchers.delete(w); },
      };
    },
  };
}
