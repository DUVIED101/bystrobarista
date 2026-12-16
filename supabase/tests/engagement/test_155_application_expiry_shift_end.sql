-- Tests for 155_application_expiry_shift_end.sql. Run through run.sh
-- (fixtures + migrations are applied first). One transaction, rolled back.
--
-- Bug: process_response_reminders (150) judged "job no longer live" by
-- shift_start_or_null (first occurrence), so a still-open job with a
-- multi-day schedule (endDate set, e.g. a recurring "2/2" pattern) expired
-- brand-new applications the moment its first startDate fell in the past,
-- even though the job kept accepting applicants through endDate. 155 swaps
-- in shift_end_or_null (endDate when set, else startDate), mirroring the
-- rule search_jobs already uses (113).
BEGIN;

UPDATE public.feature_flags SET value = '"on"' WHERE key = 'engagement_push_mode';
UPDATE public.feature_flags SET value = to_jsonb('2026-11-20 09:00:00+03'::text) WHERE key = 'reminders_started_at';

CREATE FUNCTION pg_temp.tick(p_now TIMESTAMPTZ) RETURNS INT[] LANGUAGE sql VOLATILE
AS $$
  SELECT ARRAY[r.application_reminders, r.application_expired, r.offer_reminders, r.offer_expired]
  FROM app_internal.process_response_reminders(p_now) r
$$;

CREATE FUNCTION pg_temp.make_job(
  p_owner UUID, p_title TEXT, p_status TEXT DEFAULT 'open',
  p_shift JSONB DEFAULT '{"startDate": "2026-12-30", "startTime": "09:00"}'::jsonb,
  p_city TEXT DEFAULT 'spb'
) RETURNS UUID LANGUAGE plpgsql VOLATILE
AS $$
DECLARE
  v_business UUID;
  v_branch UUID;
  v_job UUID;
BEGIN
  SELECT id INTO v_business FROM public.businesses WHERE owner_id = p_owner;
  INSERT INTO public.branches (business_id, city) VALUES (v_business, p_city) RETURNING id INTO v_branch;
  INSERT INTO public.jobs (business_id, business_owner_id, branch_id, title, status, shift_details)
  VALUES (v_business, p_owner, v_branch, p_title, p_status, p_shift)
  RETURNING id INTO v_job;
  RETURN v_job;
END $$;

CREATE FUNCTION pg_temp.make_app(p_job UUID, p_barista UUID, p_created TIMESTAMPTZ, p_via_offer BOOLEAN DEFAULT false)
RETURNS UUID LANGUAGE sql VOLATILE
AS $$
  INSERT INTO public.applications (job_id, barista_id, status, created_via_offer, created_at, updated_at)
  VALUES (p_job, p_barista, 'pending', p_via_offer, p_created, p_created)
  RETURNING id
$$;

CREATE FUNCTION pg_temp.app_state(p_id UUID) RETURNS JSONB LANGUAGE sql STABLE
AS $$
  SELECT jsonb_build_object('status', a.status, 'expired_at', a.expired_at)
  FROM public.applications a WHERE a.id = p_id
$$;

-- ---------------------------------------------------------------------------
-- 1. compute_shift_end / shift_end_or_null
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  ASSERT (
    SELECT ARRAY[
      app_internal.shift_end_or_null('{"startDate": "2026-12-07", "startTime": "11:00", "endDate": "2027-12-31", "endTime": "23:00"}'),
      app_internal.shift_end_or_null('{"startDate": "2026-12-07", "startTime": "11:00"}'),
      app_internal.shift_end_or_null('{"startDate": "2026-12-07", "startTime": "11:00", "endDate": ""}'),
      app_internal.shift_end_or_null('{"startDate": "2026-12-07T16:18:00.000Z", "startTime": "11:00", "endDate": "2027-12-31T16:18:00.000Z"}'),
      app_internal.shift_end_or_null('{"startDate": "garbage", "startTime": "11:00"}'),
      app_internal.shift_end_or_null('{"startDate": "2026-12-07"}'),
      app_internal.shift_end_or_null(NULL)
    ]
  ) = ARRAY[
      '2027-12-31 23:00+03'::timestamptz,  -- endDate + endTime
      '2026-12-07 11:00+03',               -- no endDate: falls back to startDate + startTime
      '2026-12-07 11:00+03',               -- blank endDate treated as absent
      '2027-12-31 11:00+03',               -- endDate present but no endTime: falls back to startTime
      NULL,                                 -- malformed startDate
      NULL,                                 -- missing startTime
      NULL                                  -- NULL shift
    ],
    'shift_end_or_null: endDate + endTime when set, else startDate + startTime, NULL on malformed/missing input';

  RAISE NOTICE 'ok: compute_shift_end / shift_end_or_null';
END $$;

-- ---------------------------------------------------------------------------
-- 2. Multi-day schedule (endDate far in the future): a brand-new application
-- is NOT expired just because startDate has already passed (the reported bug).
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_biz UUID := test.make_user('t155-biz@test.local', 'business');
  v_bar UUID := test.make_user('t155-bar@test.local', 'barista');
  -- Mirrors job fbb5d298-...: job_type temporary, isRecurring false,
  -- customSchedulePatterns ["2/2"], startDate in the past, endDate far out.
  v_job UUID := pg_temp.make_job(v_biz, 'Смена 2/2', 'open',
    '{"kind": "temporary", "startDate": "2026-12-07", "startTime": "11:00", "endDate": "2027-12-31", "endTime": "23:00", "isRecurring": false, "customSchedulePatterns": ["2/2"]}'::jsonb);
  -- Applied for well after startDate (12-07), same shape as the 12-08/12-13
  -- applications from the bug report.
  v_app UUID := pg_temp.make_app(v_job, v_bar, '2026-12-13 10:00+03');
  v_t TIMESTAMPTZ := '2026-12-13 11:00+03';
BEGIN
  ASSERT pg_temp.tick(v_t) = ARRAY[0, 0, 0, 0],
    'multi-day schedule: a new application is not expired merely because startDate is in the past';
  ASSERT pg_temp.app_state(v_app) = jsonb_build_object('status', 'pending', 'expired_at', NULL),
    'multi-day schedule: application stays pending while the job is open and before endDate';

  -- Once endDate (2027-12-31 23:00 MSK) has passed, the application expires
  -- as "job no longer live", same as the old shift-started path.
  ASSERT pg_temp.tick('2028-01-01 00:00+03') = ARRAY[0, 1, 0, 0],
    'multi-day schedule: expires once endDate has actually passed';
  ASSERT pg_temp.app_state(v_app) = jsonb_build_object('status', 'expired', 'expired_at', '2028-01-01 00:00+03'::timestamptz),
    'multi-day schedule: expired_at stamped once the whole schedule is over';

  DELETE FROM public.jobs WHERE id = v_job;
  RAISE NOTICE 'ok: multi-day schedule not expired early';
END $$;

-- ---------------------------------------------------------------------------
-- 3. Single-occurrence shift (no endDate): unchanged behaviour — still
-- expires as soon as the one shift starts.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_biz UUID := test.make_user('t155b-biz@test.local', 'business');
  v_bar UUID := test.make_user('t155b-bar@test.local', 'barista');
  v_job UUID := pg_temp.make_job(v_biz, 'Разовая смена', 'open',
    '{"startDate": "2026-12-07", "startTime": "11:00"}'::jsonb);
  -- Created less than 24h before the shift starts, so no reminder tick fires
  -- in between and only the expiry count needs asserting.
  v_app UUID := pg_temp.make_app(v_job, v_bar, '2026-12-07 09:00+03');
BEGIN
  ASSERT pg_temp.tick('2026-12-07 10:59+03') = ARRAY[0, 0, 0, 0],
    'single shift: nothing before the shift starts';
  ASSERT pg_temp.tick('2026-12-07 11:01+03') = ARRAY[0, 1, 0, 0],
    'single shift: expires once the (only) shift has started, same as before 155';
  ASSERT pg_temp.app_state(v_app) = jsonb_build_object('status', 'expired', 'expired_at', '2026-12-07 11:01+03'::timestamptz),
    'single shift: expired_at stamped at shift start';

  DELETE FROM public.jobs WHERE id = v_job;
  RAISE NOTICE 'ok: single-occurrence shift still expires at its own start';
END $$;

-- ---------------------------------------------------------------------------
-- 4. Grants
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  ASSERT (
    SELECT ARRAY[
      has_function_privilege('anon', 'app_internal.shift_end_or_null(jsonb)', 'EXECUTE'),
      has_function_privilege('authenticated', 'app_internal.shift_end_or_null(jsonb)', 'EXECUTE'),
      has_function_privilege('service_role', 'app_internal.shift_end_or_null(jsonb)', 'EXECUTE')
    ]
  ) = ARRAY[false, false, true],
    'grants: shift_end_or_null for service_role only';

  RAISE NOTICE 'ok: grants';
END $$;

ROLLBACK;
