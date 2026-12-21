-- Tracklist backfill for records the Discogs collection import saved without
-- a tracklist (api/lib/tracklistBackfill.js).
--
-- Called only by /api/import-worker with the service role, so both functions
-- are revoked from every client role: a security definer function in public is
-- callable by anyone holding the anon key until it is (see CLAUDE.md).
-- Safe to run more than once.

-- A batch of imported records with a Discogs id, no tracklist and no previous
-- check. People who signed in most recently come first, since they are the
-- ones about to open the Tracks view; random within that, so a record that
-- keeps failing cannot sit at the head of every batch.
create or replace function public.tracklist_backfill_batch(p_limit int default 40)
returns table (id uuid, discogs_id text, artist text)
language sql volatile security definer set search_path = public, auth as $$
  select r.id, r.data->>'discogsId', r.data->>'artist'
    from public.records r
    left join auth.users u on u.id = r.user_id
   where r.data->>'source' = 'discogs_import'
     and coalesce(r.data->>'discogsId', '') <> ''
     and coalesce(jsonb_array_length(case when jsonb_typeof(r.data->'tracklist') = 'array' then r.data->'tracklist' end), 0) = 0
     and not (r.data ? 'tracksCheckedAt')
   order by u.last_sign_in_at desc nulls last, random()
   limit greatest(1, least(p_limit, 100));
$$;

-- Writes a tracklist onto one record, but ONLY while it still has none: a
-- tracklist the user's own device fetched since the batch was drawn wins.
-- Country, cover and images are filled only where the record has none, and
-- `source` becomes 'discogs' only when a tracklist actually arrived (the
-- record detail keys its own lazy fetch on 'discogs_import'). Stamps
-- tracksCheckedAt (ms, like savedAt) either way. Returns whether a row changed.
create or replace function public.tracklist_backfill_apply(p_id uuid, p_patch jsonb)
returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare n int;
declare has_tracks boolean := coalesce(jsonb_array_length(case when jsonb_typeof(p_patch->'tracklist') = 'array' then p_patch->'tracklist' end), 0) > 0;
begin
  update public.records r
     set data = r.data || jsonb_strip_nulls(jsonb_build_object(
           'tracklist', case when has_tracks then p_patch->'tracklist' end,
           'source', case when has_tracks then to_jsonb('discogs'::text) end,
           'country', case when coalesce(r.data->>'country', '') = '' then nullif(p_patch->'country', 'null'::jsonb) end,
           'coverUrl', case when coalesce(r.data->>'coverUrl', '') = '' then nullif(p_patch->'coverUrl', 'null'::jsonb) end,
           'images', case when coalesce(jsonb_array_length(case when jsonb_typeof(r.data->'images') = 'array' then r.data->'images' end), 0) = 0
                            and coalesce(jsonb_array_length(case when jsonb_typeof(p_patch->'images') = 'array' then p_patch->'images' end), 0) > 0
                          then p_patch->'images' end,
           'tracksCheckedAt', (extract(epoch from now()) * 1000)::bigint
         )),
         updated_at = now()
   where r.id = p_id
     and coalesce(jsonb_array_length(case when jsonb_typeof(r.data->'tracklist') = 'array' then r.data->'tracklist' end), 0) = 0;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

revoke execute on function public.tracklist_backfill_batch(int) from public, anon, authenticated;
revoke execute on function public.tracklist_backfill_apply(uuid, jsonb) from public, anon, authenticated;
