-- Tests for 154_admin_investigations.sql. Run through run.sh (fixtures +
-- migrations are applied first). One transaction, rolled back at the end.
--
-- World (hand-built, every expectation below is derived from it):
--   baristas  b1 (Иван Петров), b2 (Анна Смирнова)
--   owners    o1 → business «Кофейня Север», branches br1 «Невский», br2 «Садовая»
--             o2 → business «Кофейня Юг»,   branch   br3 «Лиговский»
--   jobs      j1 @ br1, j2 @ br2, j3 @ br3
--   apps      a1 (j1, b1), a2 (j2, b2), a3 (j3, b1)
--   chats     c1 (a1: b1↔o1, 3 msgs, -1h), c2 (a2: b2↔o1, 1 msg, -2h),
--             c3 (a3: b1↔o2, 2 msgs, -30m), cm (manual: b2↔o2, 0 msgs, never)
-- Scope per target:
--   user b1 {c1,c3}  user o1 {c1,c2}  user b2 {c2,cm}  user o2 {c3,cm}
--   job j1 {c1}  job j3 {c3}  business o1 {c1,c2}  business o2 {c3,cm}
--   branch br1 {c1}  branch br3 {c3}  conversation cm {cm}
BEGIN;

CREATE TEMP TABLE test_ids (k TEXT PRIMARY KEY, id UUID NOT NULL) ON COMMIT DROP;

CREATE FUNCTION pg_temp.tid(p_key TEXT) RETURNS UUID LANGUAGE sql STABLE
AS $$ SELECT id FROM test_ids WHERE k = p_key $$;

CREATE FUNCTION pg_temp.sqlstate_of(p_sql TEXT) RETURNS TEXT LANGUAGE plpgsql
AS $$
BEGIN
  EXECUTE p_sql;
  RETURN 'ok';
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE;
END $$;

CREATE FUNCTION pg_temp.read_state(p_conv TEXT) RETURNS TEXT LANGUAGE sql
AS $$ SELECT pg_temp.sqlstate_of(format(
  'SELECT public.admin_log_message_read(%L, %L)', pg_temp.tid(p_conv), 'checking reported chat')) $$;

CREATE FUNCTION pg_temp.open_inv(p_type TEXT, p_target TEXT, p_days INT DEFAULT 30) RETURNS UUID LANGUAGE sql
AS $$ SELECT public.admin_investigation_open(p_type, pg_temp.tid(p_target),
  'Suspicious vacancies, possible illegal activity', p_days) $$;

DO $$
DECLARE
  v_super UUID := test.make_user('super@test', 'barista', true);
  v_mod UUID := test.make_user('mod@test', 'barista', true);
  v_reg UUID := test.make_user('reg@test', 'barista');
  v_b1 UUID := test.make_user('b1@test', 'barista');
  v_b2 UUID := test.make_user('b2@test', 'barista');
  v_o1 UUID := test.make_user('o1@test', 'business');
  v_o2 UUID := test.make_user('o2@test', 'business');
  v_biz1 UUID; v_biz2 UUID; v_br1 UUID; v_br2 UUID; v_br3 UUID;
  v_j1 UUID; v_j2 UUID; v_j3 UUID; v_a1 UUID; v_a2 UUID; v_a3 UUID;
  v_c1 UUID; v_c2 UUID; v_c3 UUID; v_cm UUID;
BEGIN
  UPDATE public.users SET admin_role = 'moderator' WHERE id = v_mod;
  UPDATE public.barista_profiles SET first_name = 'Иван', last_name = 'Петров' WHERE user_id = v_b1;
  UPDATE public.barista_profiles SET first_name = 'Анна', last_name = 'Смирнова' WHERE user_id = v_b2;
  UPDATE public.businesses SET name = 'Кофейня Север' WHERE owner_id = v_o1 RETURNING id INTO v_biz1;
  UPDATE public.businesses SET name = 'Кофейня Юг' WHERE owner_id = v_o2 RETURNING id INTO v_biz2;
  INSERT INTO public.branches (business_id, name) VALUES (v_biz1, 'Невский') RETURNING id INTO v_br1;
  INSERT INTO public.branches (business_id, name) VALUES (v_biz1, 'Садовая') RETURNING id INTO v_br2;
  INSERT INTO public.branches (business_id, name) VALUES (v_biz2, 'Лиговский') RETURNING id INTO v_br3;
  INSERT INTO public.jobs (business_id, business_owner_id, branch_id, title)
    VALUES (v_biz1, v_o1, v_br1, 'Бариста утро') RETURNING id INTO v_j1;
  INSERT INTO public.jobs (business_id, business_owner_id, branch_id, title)
    VALUES (v_biz1, v_o1, v_br2, 'Бариста вечер') RETURNING id INTO v_j2;
  INSERT INTO public.jobs (business_id, business_owner_id, branch_id, title)
    VALUES (v_biz2, v_o2, v_br3, 'Бариста ночь') RETURNING id INTO v_j3;
  INSERT INTO public.applications (job_id, barista_id) VALUES (v_j1, v_b1) RETURNING id INTO v_a1;
  INSERT INTO public.applications (job_id, barista_id) VALUES (v_j2, v_b2) RETURNING id INTO v_a2;
  INSERT INTO public.applications (job_id, barista_id) VALUES (v_j3, v_b1) RETURNING id INTO v_a3;
  INSERT INTO public.conversations (application_id, barista_id, business_id, last_message_at)
    VALUES (v_a1, v_b1, v_o1, now() - interval '1 hour') RETURNING id INTO v_c1;
  INSERT INTO public.conversations (application_id, barista_id, business_id, last_message_at)
    VALUES (v_a2, v_b2, v_o1, now() - interval '2 hours') RETURNING id INTO v_c2;
  INSERT INTO public.conversations (application_id, barista_id, business_id, last_message_at)
    VALUES (v_a3, v_b1, v_o2, now() - interval '30 minutes') RETURNING id INTO v_c3;
  INSERT INTO public.conversations (application_id, barista_id, business_id, last_message_at)
    VALUES (NULL, v_b2, v_o2, NULL) RETURNING id INTO v_cm;
  INSERT INTO public.messages (conversation_id, sender_id, message_text) VALUES
    (v_c1, v_b1, 'привет'), (v_c1, v_o1, 'здравствуйте'), (v_c1, v_b1, 'когда выходить?'),
    (v_c2, v_b2, 'добрый день'),
    (v_c3, v_b1, 'hi'), (v_c3, v_o2, 'hello');

  INSERT INTO test_ids VALUES
    ('super', v_super), ('mod', v_mod), ('reg', v_reg), ('b1', v_b1), ('b2', v_b2),
    ('o1', v_o1), ('o2', v_o2), ('biz1', v_biz1), ('biz2', v_biz2),
    ('br1', v_br1), ('br2', v_br2), ('br3', v_br3), ('j1', v_j1), ('j2', v_j2), ('j3', v_j3),
    ('a1', v_a1), ('a2', v_a2), ('a3', v_a3),
    ('c1', v_c1), ('c2', v_c2), ('c3', v_c3), ('cm', v_cm);
END $$;

-- ---------------------------------------------------------------------------
-- open / close: authorization and validation
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_open_sql TEXT := format('SELECT public.admin_investigation_open(%L, %L, %L)',
    'job', pg_temp.tid('j1'), 'Suspicious vacancies, possible illegal activity');
BEGIN
  PERFORM test.act_as(pg_temp.tid('mod'));
  ASSERT pg_temp.sqlstate_of(v_open_sql) = '42501', 'moderator must not open';
  PERFORM test.act_as(pg_temp.tid('reg'));
  ASSERT pg_temp.sqlstate_of(v_open_sql) = '42501', 'regular user must not open';
  PERFORM test.act_as(NULL);
  ASSERT pg_temp.sqlstate_of(v_open_sql) = '42501', 'anonymous caller must not open';
  ASSERT (SELECT count(*) FROM public.admin_investigations) = 0, 'nothing opened by denied callers';
  RAISE NOTICE 'ok: only a super admin can open an investigation';

  PERFORM test.act_as(pg_temp.tid('super'));
  ASSERT pg_temp.sqlstate_of(format('SELECT public.admin_investigation_open(%L, %L, %L)',
    'job', pg_temp.tid('j1'), 'too short reason')) = '22023', 'reason < 20 chars';
  ASSERT pg_temp.sqlstate_of(format('SELECT public.admin_investigation_open(%L, %L, %L)',
    'job', pg_temp.tid('j1'), repeat('x', 2001))) = '22023', 'reason > 2000 chars';
  ASSERT pg_temp.sqlstate_of(format('SELECT public.admin_investigation_open(%L, %L, %L)',
    'review', pg_temp.tid('j1'), 'Suspicious vacancies, possible illegal activity')) = '22023', 'unsupported target type';
  ASSERT pg_temp.sqlstate_of(format('SELECT public.admin_investigation_open(%L, %L, %L)',
    'job', uuid_generate_v4(), 'Suspicious vacancies, possible illegal activity')) = '02000', 'unknown job';
  ASSERT pg_temp.sqlstate_of(format('SELECT public.admin_investigation_open(%L, %L, %L)',
    'user', pg_temp.tid('j1'), 'Suspicious vacancies, possible illegal activity')) = '02000', 'job id is not a user';
  RAISE NOTICE 'ok: open validates reason length (22023), target type (22023) and target existence (02000)';
END $$;

-- ---------------------------------------------------------------------------
-- open per target type, audit, extend instead of duplicate, days clamp
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_ids UUID[] := '{}';
  v_t RECORD;
  v_id UUID;
  v_again UUID;
  v_exp TIMESTAMPTZ;
BEGIN
  PERFORM test.act_as(pg_temp.tid('super'));
  FOR v_t IN SELECT * FROM (VALUES ('user', 'b1'), ('job', 'j1'), ('business', 'biz1'),
                                   ('branch', 'br1'), ('conversation', 'cm')) AS t (tt, k) LOOP
    v_id := pg_temp.open_inv(v_t.tt, v_t.k, 7);
    ASSERT (SELECT row(i.target_type, i.target_id, i.status, i.opened_by, i.expires_at, i.closed_at, i.outcome)
              FROM public.admin_investigations i WHERE i.id = v_id)
         IS NOT DISTINCT FROM row(v_t.tt, pg_temp.tid(v_t.k), 'open'::TEXT, pg_temp.tid('super'), now() + interval '7 days',
               NULL::timestamptz, NULL::text), format('row for %s', v_t.tt);
    ASSERT (SELECT row(a.admin_id, a.target_table, a.after, a.reason) FROM public.audit_log a
             WHERE a.action = 'investigation.open' AND a.target_id = v_id)
         IS NOT DISTINCT FROM row(pg_temp.tid('super'), 'admin_investigations'::TEXT,
               jsonb_build_object('target_type', v_t.tt, 'target_id', pg_temp.tid(v_t.k),
                                  'expires_at', now() + interval '7 days'),
               'Suspicious vacancies, possible illegal activity'::TEXT), format('audit for %s', v_t.tt);
    v_ids := v_ids || v_id;
  END LOOP;
  ASSERT (SELECT count(*) FROM public.admin_investigations) = 5, 'five investigations';
  RAISE NOTICE 'ok: open works for user, job, business, branch and conversation targets and audits investigation.open';

  v_id := v_ids[2];
  v_again := pg_temp.open_inv('job', 'j1', 30);
  ASSERT v_again = v_id, 'second open returns the same id';
  ASSERT (SELECT count(*) FROM public.admin_investigations WHERE target_type = 'job') = 1, 'no duplicate';
  ASSERT (SELECT expires_at FROM public.admin_investigations WHERE id = v_id) = now() + interval '30 days',
    'extended to now()+30d';
  ASSERT (SELECT row(a.before, a.after) FROM public.audit_log a
           WHERE a.action = 'investigation.extend' AND a.target_id = v_id)
       IS NOT DISTINCT FROM row(jsonb_build_object('expires_at', now() + interval '7 days'),
             jsonb_build_object('target_type', 'job', 'target_id', pg_temp.tid('j1'),
                                'expires_at', now() + interval '30 days')), 'extend audit';
  v_again := pg_temp.open_inv('job', 'j1', 3);
  ASSERT (SELECT expires_at FROM public.admin_investigations WHERE id = v_id) = now() + interval '30 days',
    'a shorter re-open never shortens the expiry';
  RAISE NOTICE 'ok: re-opening an open target extends it (never shortens) and audits investigation.extend';

  v_id := pg_temp.open_inv('user', 'o2', 500);
  ASSERT (SELECT expires_at FROM public.admin_investigations WHERE id = v_id) = now() + interval '90 days', 'clamped to 90';
  v_id := pg_temp.open_inv('branch', 'br3', 0);
  ASSERT (SELECT expires_at FROM public.admin_investigations WHERE id = v_id) = now() + interval '1 day', 'clamped to 1';
  DELETE FROM public.admin_investigations WHERE id IN (
    SELECT id FROM public.admin_investigations WHERE target_id IN (pg_temp.tid('o2'), pg_temp.tid('br3')));
  RAISE NOTICE 'ok: p_days is clamped to 1..90';
END $$;

-- ---------------------------------------------------------------------------
-- investigation_covers per target type
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_case RECORD;
  v_inv UUID;
  v_actual TEXT[];
BEGIN
  PERFORM test.act_as(pg_temp.tid('super'));
  PERFORM pg_temp.open_inv('user', 'o1');
  PERFORM pg_temp.open_inv('user', 'b2');
  PERFORM pg_temp.open_inv('user', 'o2');
  PERFORM pg_temp.open_inv('job', 'j3');
  PERFORM pg_temp.open_inv('business', 'biz2');
  PERFORM pg_temp.open_inv('branch', 'br3');
  FOR v_case IN SELECT * FROM (VALUES
      ('user', 'b1', ARRAY['c1', 'c3']),
      ('user', 'o1', ARRAY['c1', 'c2']),
      ('user', 'b2', ARRAY['c2', 'cm']),
      ('user', 'o2', ARRAY['c3', 'cm']),
      ('job', 'j1', ARRAY['c1']),
      ('job', 'j3', ARRAY['c3']),
      ('business', 'biz1', ARRAY['c1', 'c2']),
      ('business', 'biz2', ARRAY['c3', 'cm']),
      ('branch', 'br1', ARRAY['c1']),
      ('branch', 'br3', ARRAY['c3']),
      ('conversation', 'cm', ARRAY['cm'])) AS t (tt, k, expected) LOOP
    SELECT i.id INTO v_inv FROM public.admin_investigations i
     WHERE i.target_type = v_case.tt AND i.target_id = pg_temp.tid(v_case.k);
    SELECT array_agg(c ORDER BY c) INTO v_actual
      FROM unnest(ARRAY['c1', 'c2', 'c3', 'cm']) AS c
     WHERE app_internal.investigation_covers(v_inv, pg_temp.tid(c));
    ASSERT v_actual = v_case.expected,
      format('covers %s %s: expected %s got %s', v_case.tt, v_case.k, v_case.expected, v_actual);
  END LOOP;
  RAISE NOTICE 'ok: investigation_covers matches the hand-computed scope for every target type';

  ASSERT NOT app_internal.investigation_covers(
    (SELECT id FROM public.admin_investigations WHERE target_id = pg_temp.tid('j3')), pg_temp.tid('cm'))
    AND NOT app_internal.investigation_covers(
    (SELECT id FROM public.admin_investigations WHERE target_id = pg_temp.tid('br3')), pg_temp.tid('cm')),
    'job / branch never cover a manual chat';
  RAISE NOTICE 'ok: a manual chat is covered by user, business-owner and conversation targets, never by job or branch';

  ASSERT NOT app_internal.investigation_covers(uuid_generate_v4(), pg_temp.tid('c1')), 'unknown investigation';
  RAISE NOTICE 'ok: investigation_covers is false for an unknown investigation';

  DELETE FROM public.admin_investigations
   WHERE target_id IN (pg_temp.tid('o1'), pg_temp.tid('b2'), pg_temp.tid('o2'),
                       pg_temp.tid('j3'), pg_temp.tid('biz2'), pg_temp.tid('br3'));
END $$;

-- ---------------------------------------------------------------------------
-- admin_investigation_conversations
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_inv UUID;
BEGIN
  PERFORM test.act_as(pg_temp.tid('mod'));
  SELECT id INTO v_inv FROM public.admin_investigations WHERE target_id = pg_temp.tid('b1');
  ASSERT (SELECT array_agg(row(r.*)::TEXT ORDER BY ord)
            FROM public.admin_investigation_conversations(v_inv) WITH ORDINALITY AS r (
              conversation_id, barista_id, barista_name, business_owner_id, business_name,
              job_id, job_title, message_count, last_message_at, ord))
       = ARRAY[
           row(pg_temp.tid('c3'), pg_temp.tid('b1'), 'Иван Петров', pg_temp.tid('o2'), 'Кофейня Юг',
               pg_temp.tid('j3'), 'Бариста ночь', 2::BIGINT, now() - interval '30 minutes', 1::BIGINT)::TEXT,
           row(pg_temp.tid('c1'), pg_temp.tid('b1'), 'Иван Петров', pg_temp.tid('o1'), 'Кофейня Север',
               pg_temp.tid('j1'), 'Бариста утро', 3::BIGINT, now() - interval '1 hour', 2::BIGINT)::TEXT],
    'user b1 chats, newest first';

  SELECT id INTO v_inv FROM public.admin_investigations WHERE target_id = pg_temp.tid('biz1');
  ASSERT (SELECT array_agg(r.conversation_id ORDER BY ord)
            FROM public.admin_investigation_conversations(v_inv) WITH ORDINALITY AS r (
              conversation_id, barista_id, barista_name, business_owner_id, business_name,
              job_id, job_title, message_count, last_message_at, ord))
       = ARRAY[pg_temp.tid('c1'), pg_temp.tid('c2')], 'business biz1 chats';

  SELECT id INTO v_inv FROM public.admin_investigations WHERE target_id = pg_temp.tid('cm');
  ASSERT (SELECT array_agg(row(r.*)::TEXT)
            FROM public.admin_investigation_conversations(v_inv) r)
       = ARRAY[row(pg_temp.tid('cm'), pg_temp.tid('b2'), 'Анна Смирнова', pg_temp.tid('o2'), 'Кофейня Юг',
                   NULL::UUID, NULL::TEXT, 0::BIGINT, NULL::TIMESTAMPTZ)::TEXT], 'manual chat row';
  RAISE NOTICE 'ok: admin_investigation_conversations lists exactly the related chats with names, job and counts';

  PERFORM test.act_as(pg_temp.tid('reg'));
  ASSERT pg_temp.sqlstate_of(format('SELECT * FROM public.admin_investigation_conversations(%L)', v_inv)) = '42501',
    'regular user denied';
  PERFORM test.act_as(pg_temp.tid('mod'));
  ASSERT pg_temp.sqlstate_of(format('SELECT * FROM public.admin_investigation_conversations(%L)', uuid_generate_v4())) = '02000',
    'unknown investigation';
  RAISE NOTICE 'ok: admin_investigation_conversations is admin-only and 02000 for an unknown id';
END $$;

-- ---------------------------------------------------------------------------
-- admin_log_message_read via investigations
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_case RECORD;
  v_inv UUID;
BEGIN
  -- Start from a clean slate: only per-case investigations below.
  DELETE FROM public.admin_investigations;
  PERFORM test.act_as(pg_temp.tid('mod'));
  ASSERT pg_temp.read_state('c1') = '42501', 'no justification → denied';
  BEGIN
    PERFORM public.admin_log_message_read(pg_temp.tid('c1'), 'checking reported chat');
  EXCEPTION WHEN insufficient_privilege THEN
    ASSERT SQLERRM = 'admin_log_message_read: no open dispute, report or investigation justifies access', SQLERRM;
  END;
  RAISE NOTICE 'ok: chat read without dispute, report or investigation is denied with 42501';

  -- target, chat it must unlock, chat it must not unlock
  FOR v_case IN SELECT * FROM (VALUES
      ('job', 'j2', 'c2', 'c1'),
      ('business', 'biz2', 'cm', 'c2'),
      ('branch', 'br1', 'c1', 'c2'),
      ('user', 'b2', 'cm', 'c3'),
      ('conversation', 'c3', 'c3', 'cm')) AS t (tt, k, yes, no) LOOP
    PERFORM test.act_as(pg_temp.tid('super'));
    v_inv := pg_temp.open_inv(v_case.tt, v_case.k);
    PERFORM test.act_as(pg_temp.tid('mod'));
    ASSERT pg_temp.read_state(v_case.yes) = 'ok', format('%s unlocks %s', v_case.tt, v_case.yes);
    ASSERT pg_temp.read_state(v_case.no) = '42501', format('%s does not unlock %s', v_case.tt, v_case.no);
    ASSERT (SELECT row(a.admin_id, a.target_table, a.after, a.reason) FROM public.audit_log a
             WHERE a.action = 'message.read' AND a.target_id = pg_temp.tid(v_case.yes)
             ORDER BY a.id DESC LIMIT 1)
         IS NOT DISTINCT FROM row(pg_temp.tid('mod'), 'conversations'::TEXT,
               jsonb_build_object('justification', 'investigation', 'investigation_id', v_inv),
               'checking reported chat'::TEXT), format('audit for %s', v_case.tt);
    DELETE FROM public.admin_investigations WHERE id = v_inv;
  END LOOP;
  RAISE NOTICE 'ok: an investigation on a job, business, branch, user or conversation unlocks exactly its chats and audits {justification: investigation, investigation_id}';

  PERFORM test.act_as(pg_temp.tid('super'));
  v_inv := pg_temp.open_inv('job', 'j1');
  PERFORM test.act_as(pg_temp.tid('mod'));
  ASSERT pg_temp.read_state('c1') = 'ok', 'open → allowed';
  PERFORM test.act_as(pg_temp.tid('mod'));
  ASSERT pg_temp.sqlstate_of(format('SELECT public.admin_investigation_close(%L, %L, %L)',
    v_inv, 'no_violation', 'Checked, all clean here')) = '42501', 'moderator must not close';
  PERFORM test.act_as(pg_temp.tid('super'));
  ASSERT pg_temp.sqlstate_of(format('SELECT public.admin_investigation_close(%L, %L, %L)',
    v_inv, 'no_violation', 'too short')) = '22023', 'note < 10';
  ASSERT pg_temp.sqlstate_of(format('SELECT public.admin_investigation_close(%L, %L, %L)',
    v_inv, 'executed', 'Checked, all clean here')) = '22023', 'bad outcome';
  ASSERT pg_temp.sqlstate_of(format('SELECT public.admin_investigation_close(%L, %L, %L)',
    uuid_generate_v4(), 'no_violation', 'Checked, all clean here')) = '02000', 'unknown id';
  PERFORM public.admin_investigation_close(v_inv, 'warning', 'Owner warned about wording');
  ASSERT (SELECT row(i.status, i.closed_by, i.closed_at, i.outcome, i.close_note)
            FROM public.admin_investigations i WHERE i.id = v_inv)
       IS NOT DISTINCT FROM row('closed'::TEXT, pg_temp.tid('super'), now(), 'warning'::TEXT, 'Owner warned about wording'::TEXT), 'closed row';
  ASSERT (SELECT row(a.admin_id, a.before, a.after, a.reason) FROM public.audit_log a
           WHERE a.action = 'investigation.close' AND a.target_id = v_inv)
       IS NOT DISTINCT FROM row(pg_temp.tid('super'),
             jsonb_build_object('status', 'open', 'expires_at', now() + interval '30 days'),
             jsonb_build_object('status', 'closed', 'outcome', 'warning',
                                'target_type', 'job', 'target_id', pg_temp.tid('j1')),
             'Owner warned about wording'::TEXT), 'close audit';
  ASSERT pg_temp.sqlstate_of(format('SELECT public.admin_investigation_close(%L, %L, %L)',
    v_inv, 'warning', 'Closing it a second time')) = '22023', 'already closed';
  PERFORM test.act_as(pg_temp.tid('mod'));
  ASSERT pg_temp.read_state('c1') = '42501', 'closed → denied';
  RAISE NOTICE 'ok: close is super-admin only, validates note/outcome/state, audits investigation.close and revokes chat access';

  PERFORM test.act_as(pg_temp.tid('super'));
  v_inv := pg_temp.open_inv('job', 'j1');
  ASSERT (SELECT count(*) FROM public.admin_investigations WHERE target_id = pg_temp.tid('j1')) = 2,
    'a closed investigation does not block a new one';
  UPDATE public.admin_investigations SET expires_at = now() - interval '1 second' WHERE id = v_inv;
  PERFORM test.act_as(pg_temp.tid('mod'));
  ASSERT pg_temp.read_state('c1') = '42501', 'expired → denied';
  ASSERT NOT app_internal.investigation_covers(v_inv, pg_temp.tid('c1')), 'expired → not covering';
  RAISE NOTICE 'ok: an expired investigation no longer justifies access';

  INSERT INTO public.application_disputes (application_id, reporter_role, reporter_id, reportee_id, status)
  VALUES (pg_temp.tid('a1'), 'barista', pg_temp.tid('b1'), pg_temp.tid('o1'), 'under_review');
  ASSERT pg_temp.read_state('c1') = 'ok', 'dispute path';
  ASSERT (SELECT a.after FROM public.audit_log a WHERE a.action = 'message.read'
           AND a.target_id = pg_temp.tid('c1') ORDER BY a.id DESC LIMIT 1)
       = '{"justification": "dispute"}'::jsonb, 'dispute audit';
  INSERT INTO public.user_reports (reporter_id, target_type, target_id, target_user_id, status)
  VALUES (pg_temp.tid('b2'), 'user', pg_temp.tid('o1'), pg_temp.tid('o1'), 'triaged');
  ASSERT pg_temp.read_state('c2') = 'ok', 'report path';
  ASSERT (SELECT a.after FROM public.audit_log a WHERE a.action = 'message.read'
           AND a.target_id = pg_temp.tid('c2') ORDER BY a.id DESC LIMIT 1)
       = '{"justification": "report"}'::jsonb, 'report audit';
  INSERT INTO public.user_reports (reporter_id, target_type, target_id, status)
  VALUES (pg_temp.tid('b1'), 'message',
          (SELECT id FROM public.messages WHERE conversation_id = pg_temp.tid('c3') LIMIT 1), 'open');
  ASSERT pg_temp.read_state('c3') = 'ok', 'message-report path';
  ASSERT pg_temp.read_state('cm') = '42501', 'manual chat still has no justification';
  RAISE NOTICE 'ok: dispute and report paths still work and audit {justification: dispute|report}';

  PERFORM test.act_as(pg_temp.tid('reg'));
  ASSERT pg_temp.read_state('c1') = '42501', 'regular user denied even with a dispute';
  RAISE NOTICE 'ok: admin_log_message_read stays admin-only';
END $$;

-- ---------------------------------------------------------------------------
-- admin_investigations listing
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_open UUID; v_user UUID; v_conv UUID; v_closed UUID; v_expired UUID;
BEGIN
  DELETE FROM public.admin_investigations;
  PERFORM test.act_as(pg_temp.tid('super'));
  v_closed := pg_temp.open_inv('branch', 'br2');
  PERFORM public.admin_investigation_close(v_closed, 'no_violation', 'Nothing wrong found');
  v_expired := pg_temp.open_inv('business', 'biz1');
  v_open := pg_temp.open_inv('job', 'j3', 10);
  v_user := pg_temp.open_inv('user', 'o2');
  v_conv := pg_temp.open_inv('conversation', 'cm');
  UPDATE public.admin_investigations SET expires_at = now() - interval '1 day' WHERE id = v_expired;
  -- distinct opened_at so ordering is deterministic (now() is fixed inside the transaction)
  UPDATE public.admin_investigations SET opened_at = now() - interval '5 hours' WHERE id = v_closed;
  UPDATE public.admin_investigations SET opened_at = now() - interval '4 hours' WHERE id = v_expired;
  UPDATE public.admin_investigations SET opened_at = now() - interval '3 hours' WHERE id = v_open;
  UPDATE public.admin_investigations SET opened_at = now() - interval '2 hours' WHERE id = v_user;
  UPDATE public.admin_investigations SET opened_at = now() - interval '1 hour' WHERE id = v_conv;

  PERFORM test.act_as(pg_temp.tid('mod'));
  ASSERT (SELECT array_agg(row(r.id, r.target_type, r.target_label, r.status, r.effective_status,
                               r.opened_by_email, r.outcome, r.conversation_count)::TEXT)
            FROM public.admin_investigations() r)
       = ARRAY[
           row(v_conv, 'conversation', 'Чат ' || left(pg_temp.tid('cm')::TEXT, 8), 'open', 'open', 'super@test', NULL::TEXT, 1::BIGINT)::TEXT,
           row(v_user, 'user', 'o2@test — Кофейня Юг', 'open', 'open', 'super@test', NULL::TEXT, 2::BIGINT)::TEXT,
           row(v_open, 'job', 'Бариста ночь', 'open', 'open', 'super@test', NULL::TEXT, 1::BIGINT)::TEXT,
           row(v_expired, 'business', 'Кофейня Север', 'open', 'expired', 'super@test', NULL::TEXT, 2::BIGINT)::TEXT,
           row(v_closed, 'branch', 'Садовая', 'closed', 'closed', 'super@test', 'no_violation', 1::BIGINT)::TEXT],
    'full listing';
  RAISE NOTICE 'ok: admin_investigations returns labels, effective_status, opener email and chat counts, newest first';

  PERFORM test.act_as(pg_temp.tid('super'));
  PERFORM public.admin_investigation_close(v_user, 'referred', 'Handed to the police');
  v_user := pg_temp.open_inv('user', 'b1');
  UPDATE public.admin_investigations SET opened_at = now() - interval '30 minutes' WHERE id = v_user;
  PERFORM test.act_as(pg_temp.tid('mod'));
  ASSERT (SELECT array_agg(r.target_label) FROM public.admin_investigations() r WHERE r.id = v_user)
       = ARRAY['b1@test — Иван Петров'], 'barista label';
  ASSERT (SELECT array_agg(r.id) FROM public.admin_investigations('open') r) = ARRAY[v_user, v_conv, v_open], 'open filter';
  ASSERT (SELECT array_agg(r.id) FROM public.admin_investigations('expired') r) = ARRAY[v_expired], 'expired filter';
  ASSERT (SELECT array_agg(r.id ORDER BY r.opened_at) FROM public.admin_investigations('closed') r)
       = ARRAY[v_closed, (SELECT id FROM public.admin_investigations i WHERE i.target_id = pg_temp.tid('o2'))], 'closed filter';
  ASSERT pg_temp.sqlstate_of('SELECT * FROM public.admin_investigations(''bogus'')') = '22023', 'bad filter';
  RAISE NOTICE 'ok: admin_investigations filters on effective_status and rejects unknown filters';

  PERFORM test.act_as(pg_temp.tid('reg'));
  ASSERT pg_temp.sqlstate_of('SELECT * FROM public.admin_investigations()') = '42501', 'regular user denied';
  RAISE NOTICE 'ok: admin_investigations is admin-only';
END $$;

-- ---------------------------------------------------------------------------
-- RLS on the table (as the authenticated role)
-- ---------------------------------------------------------------------------
DO $$ BEGIN PERFORM test.act_as(pg_temp.tid('reg')); END $$;
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM public.admin_investigations) = 0, 'non-admin sees nothing';
  RAISE NOTICE 'ok: RLS hides investigations from non-admins';
END $$;
RESET ROLE;
DO $$ BEGIN PERFORM test.act_as(pg_temp.tid('mod')); END $$;
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM public.admin_investigations) = 6, 'admin sees all six';
  RAISE NOTICE 'ok: RLS lets admins read investigations';
END $$;
RESET ROLE;

-- ---------------------------------------------------------------------------
-- grants
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  ASSERT NOT has_function_privilege('anon', 'app_internal.investigation_covers(uuid,uuid)', 'EXECUTE')
     AND NOT has_function_privilege('authenticated', 'app_internal.investigation_covers(uuid,uuid)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'app_internal.investigation_conversation_ids(text,uuid)', 'EXECUTE')
     AND NOT has_function_privilege('authenticated', 'app_internal.investigation_conversation_ids(text,uuid)', 'EXECUTE'),
    'internal helpers not callable by clients';
  ASSERT NOT has_function_privilege('anon', 'public.admin_investigation_open(text,uuid,text,integer)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.admin_investigation_close(uuid,text,text)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.admin_investigation_conversations(uuid)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.admin_investigations(text)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.admin_log_message_read(uuid,text)', 'EXECUTE'),
    'anon has no EXECUTE on the RPCs';
  ASSERT has_function_privilege('authenticated', 'public.admin_investigation_open(text,uuid,text,integer)', 'EXECUTE')
     AND has_function_privilege('authenticated', 'public.admin_investigation_close(uuid,text,text)', 'EXECUTE')
     AND has_function_privilege('authenticated', 'public.admin_investigation_conversations(uuid)', 'EXECUTE')
     AND has_function_privilege('authenticated', 'public.admin_investigations(text)', 'EXECUTE')
     AND has_function_privilege('service_role', 'public.admin_investigations(text)', 'EXECUTE'),
    'authenticated / service_role can call the RPCs';
  ASSERT NOT has_table_privilege('authenticated', 'public.admin_investigations', 'INSERT')
     AND NOT has_table_privilege('authenticated', 'public.admin_investigations', 'UPDATE')
     AND NOT has_table_privilege('authenticated', 'public.admin_investigations', 'DELETE')
     AND NOT has_table_privilege('anon', 'public.admin_investigations', 'SELECT')
     AND has_table_privilege('authenticated', 'public.admin_investigations', 'SELECT')
     AND has_table_privilege('service_role', 'public.admin_investigations', 'INSERT'),
    'table grants';
  RAISE NOTICE 'ok: grants — helpers internal, RPCs not for anon, table read-only for authenticated';
END $$;

ROLLBACK;
