-- Tracklist backfill for records the Discogs collection import saved without
-- a tracklist (api/lib/tracklistBackfill.js).
--
-- Called only by /api/import-worker with the service role, so both functions
-- are revoked from every client role: a security definer function in public is
-- callable by anyone holding the anon key until it is (see CLAUDE.md).
-- Safe to run more than once.
--
-- NOTE: on the live database both batch functions are currently narrowed to
-- one account (the owner asked for that account only, to keep the run short).
-- Running this file again restores these general versions and resumes the
-- other accounts' imports, about 3,200 records when it was paused.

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

-- The iTunes preview pass (backfillPreviews in api/lib/tracklistBackfill.js).
-- Records the tracklist pass filled that still have a track with no preview
-- and have not been checked against iTunes. Most recently signed in first.
create or replace function public.itunes_backfill_batch(p_limit int default 12)
returns table (id uuid, artist text, title text, year text, tracklist jsonb)
language sql volatile security definer set search_path = public, auth as $$
  select r.id, r.data->>'artist', r.data->>'title', r.data->>'year', r.data->'tracklist'
    from public.records r
    left join auth.users u on u.id = r.user_id
   where r.data ? 'tracksCheckedAt'
     and not (r.data ? 'itunesCheckedAt')
     and jsonb_typeof(r.data->'tracklist') = 'array'
     and exists (select 1 from jsonb_array_elements(r.data->'tracklist') t where coalesce(t->>'previewUrl', '') = '')
   order by u.last_sign_in_at desc nulls last, random()
   limit greatest(1, least(p_limit, 50));
$$;

-- Writes the tracklist with its new previews, but ONLY if the tracklist is
-- still exactly what the pass read (a BPM, a hot flag or a preview the user's
-- device added since wins). Stamps itunesCheckedAt either way, so a record
-- iTunes has nothing for is not asked about again. Returns whether a
-- tracklist was written.
create or replace function public.itunes_backfill_apply(p_id uuid, p_expected jsonb, p_tracklist jsonb)
returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  update public.records r
     set data = r.data || jsonb_build_object('tracklist', p_tracklist),
         updated_at = now()
   where r.id = p_id and p_tracklist is not null and r.data->'tracklist' = p_expected;
  get diagnostics n = row_count;
  update public.records r
     set data = r.data || jsonb_build_object('itunesCheckedAt', (extract(epoch from now()) * 1000)::bigint)
   where r.id = p_id;
  return n > 0;
end;
$$;

revoke execute on function public.itunes_backfill_batch(int) from public, anon, authenticated;
revoke execute on function public.itunes_backfill_apply(uuid, jsonb, jsonb) from public, anon, authenticated;

-- The version pass (backfillVersions in api/lib/tracklistBackfill.js).
-- Records both earlier passes have been through that still have a track with
-- neither a preview nor a BPM. Most recently signed in first.
create or replace function public.version_backfill_batch(p_limit int default 10)
returns table (id uuid, artist text, tracklist jsonb)
language sql volatile security definer set search_path = public, auth as $$
  select r.id, r.data->>'artist', r.data->'tracklist'
    from public.records r
    left join auth.users u on u.id = r.user_id
   where r.data ? 'tracksCheckedAt'
     and r.data ? 'itunesCheckedAt'
     and not (r.data ? 'versionsCheckedAt')
     and jsonb_typeof(r.data->'tracklist') = 'array'
     and exists (select 1 from jsonb_array_elements(r.data->'tracklist') t
                  where coalesce(t->>'previewUrl', '') = '' and t->>'bpm' is null)
   order by u.last_sign_in_at desc nulls last, random()
   limit greatest(1, least(p_limit, 50));
$$;

-- Same guard as itunes_backfill_apply: the tracklist is written only if it is
-- still exactly what the pass read. Stamps versionsCheckedAt either way.
create or replace function public.version_backfill_apply(p_id uuid, p_expected jsonb, p_tracklist jsonb)
returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  update public.records r
     set data = r.data || jsonb_build_object('tracklist', p_tracklist),
         updated_at = now()
   where r.id = p_id and p_tracklist is not null and r.data->'tracklist' = p_expected;
  get diagnostics n = row_count;
  update public.records r
     set data = r.data || jsonb_build_object('versionsCheckedAt', (extract(epoch from now()) * 1000)::bigint)
   where r.id = p_id;
  return n > 0;
end;
$$;

revoke execute on function public.version_backfill_batch(int) from public, anon, authenticated;
revoke execute on function public.version_backfill_apply(uuid, jsonb, jsonb) from public, anon, authenticated;
