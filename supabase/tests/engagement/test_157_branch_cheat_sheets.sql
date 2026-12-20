-- Tests for 157_branch_cheat_sheets.sql. One transaction, rolled back.
--
-- World:
--   owners    o1 → branches br1, br2      o2 → branch br3
--   baristas  b1 applied to j1 @ br1       b2 has no applications
--   cheat sheets: br1 (by o1)
--   photos: o1/br1/register_1.jpg (o1's), o2/br1/planted.jpg (planted by a
--           foreign owner under br1's id; inserted as superuser to bypass the
--           insert policy, so only the read policy is under test)
--
-- Impersonation: SET LOCAL ROLE authenticated + test.act_as(user). Supabase
-- grants authenticated SELECT on the base tables the policies join; mirrored
-- here so the policies evaluate as in prod.
BEGIN;

GRANT USAGE ON SCHEMA test TO authenticated;
GRANT EXECUTE ON FUNCTION test.act_as(UUID) TO authenticated;
GRANT SELECT ON public.branches, public.businesses, public.jobs, public.applications TO authenticated;

DO $$
DECLARE
  v_o1 UUID := test.make_user('cs-o1@test', 'business');
  v_o2 UUID := test.make_user('cs-o2@test', 'business');
  v_b1 UUID := test.make_user('cs-b1@test', 'barista');
  v_b2 UUID := test.make_user('cs-b2@test', 'barista');
  v_biz1 UUID; v_biz2 UUID; v_br1 UUID; v_br2 UUID; v_br3 UUID; v_j1 UUID; v_a1 UUID;
  v_state TEXT;
  v_rows INT;
  v_seen TEXT[];
BEGIN
  SELECT id INTO v_biz1 FROM public.businesses WHERE owner_id = v_o1;
  SELECT id INTO v_biz2 FROM public.businesses WHERE owner_id = v_o2;
  INSERT INTO public.branches (business_id, name) VALUES (v_biz1, 'Невский') RETURNING id INTO v_br1;
  INSERT INTO public.branches (business_id, name) VALUES (v_biz1, 'Садовая') RETURNING id INTO v_br2;
  INSERT INTO public.branches (business_id, name) VALUES (v_biz2, 'Лиговский') RETURNING id INTO v_br3;
  INSERT INTO public.jobs (business_id, business_owner_id, branch_id)
    VALUES (v_biz1, v_o1, v_br1) RETURNING id INTO v_j1;
  INSERT INTO public.applications (job_id, barista_id) VALUES (v_j1, v_b1) RETURNING id INTO v_a1;
  INSERT INTO storage.objects (bucket_id, name)
    VALUES ('cheat-sheet-photos', format('%s/%s/planted.jpg', v_o2, v_br1));

  -- ---------------------------------------------------------------- owner writes
  SET LOCAL ROLE authenticated;

  PERFORM test.act_as(v_o1);
  INSERT INTO public.branch_cheat_sheets (branch_id, wifi_name, wifi_password, senior_contact_name, tech_cards)
    VALUES (v_br1, 'Sever-Staff', 'espresso18g', 'Ольга', '[{"name": "Эспрессо", "dosageGrams": 18}]');
  INSERT INTO storage.objects (bucket_id, name)
    VALUES ('cheat-sheet-photos', format('%s/%s/register_1.jpg', v_o1, v_br1));

  BEGIN
    INSERT INTO storage.objects (bucket_id, name)
      VALUES ('cheat-sheet-photos', format('%s/%s/x.jpg', v_o1, v_br3));
    v_state := 'ok';
  EXCEPTION WHEN OTHERS THEN v_state := SQLSTATE;
  END;
  ASSERT v_state = '42501', format('owner must not upload under a foreign branch, got %s', v_state);

  BEGIN
    INSERT INTO public.branch_cheat_sheets (branch_id, tech_cards) VALUES (v_br2, '{"name": "x"}');
    v_state := 'ok';
  EXCEPTION WHEN OTHERS THEN v_state := SQLSTATE;
  END;
  ASSERT v_state = '23514', format('tech_cards must be an array, got %s', v_state);

  PERFORM test.act_as(v_o2);
  BEGIN
    INSERT INTO public.branch_cheat_sheets (branch_id, wifi_password) VALUES (v_br1, 'hijack');
    v_state := 'ok';
  EXCEPTION WHEN OTHERS THEN v_state := SQLSTATE;
  END;
  ASSERT v_state = '42501', format('foreign owner must not create a cheat sheet, got %s', v_state);

  BEGIN
    INSERT INTO storage.objects (bucket_id, name)
      VALUES ('cheat-sheet-photos', format('%s/%s/x.jpg', v_o2, v_br1));
    v_state := 'ok';
  EXCEPTION WHEN OTHERS THEN v_state := SQLSTATE;
  END;
  ASSERT v_state = '42501', format('foreign owner must not upload under br1, got %s', v_state);

  UPDATE public.branch_cheat_sheets SET wifi_password = 'hijack' WHERE branch_id = v_br1;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 0, 'foreign owner must not update the cheat sheet';
  ASSERT (SELECT count(*) FROM public.branch_cheat_sheets) = 0, 'foreign owner sees nothing';

  -- ------------------------------------------------------ barista, not accepted
  PERFORM test.act_as(v_b1);
  ASSERT (SELECT count(*) FROM public.branch_cheat_sheets) = 0, 'pending application keeps it locked';
  ASSERT (SELECT count(*) FROM storage.objects WHERE bucket_id = 'cheat-sheet-photos') = 0,
    'pending application keeps the photo locked';

  RESET ROLE;
  UPDATE public.applications SET status = 'accepted' WHERE id = v_a1;
  SET LOCAL ROLE authenticated;

  -- ---------------------------------------------------------- barista, accepted
  PERFORM test.act_as(v_b1);
  ASSERT (SELECT row(wifi_name, wifi_password, senior_contact_name)::TEXT FROM public.branch_cheat_sheets)
    = row('Sever-Staff', 'espresso18g', 'Ольга')::TEXT, 'accepted barista reads the cheat sheet';
  SELECT array_agg(name ORDER BY name) INTO v_seen FROM storage.objects WHERE bucket_id = 'cheat-sheet-photos';
  ASSERT v_seen = ARRAY[format('%s/%s/register_1.jpg', v_o1, v_br1)],
    format('accepted barista sees only the real owner''s photo, got %s', v_seen);

  UPDATE public.branch_cheat_sheets SET wifi_password = 'changed';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 0, 'barista must not edit the cheat sheet';

  BEGIN
    INSERT INTO public.branch_cheat_sheets (branch_id) VALUES (v_br2);
    v_state := 'ok';
  EXCEPTION WHEN OTHERS THEN v_state := SQLSTATE;
  END;
  ASSERT v_state = '42501', format('barista must not create cheat sheets, got %s', v_state);

  PERFORM test.act_as(v_b2);
  ASSERT (SELECT count(*) FROM public.branch_cheat_sheets) = 0, 'unrelated barista sees nothing';
  ASSERT (SELECT count(*) FROM storage.objects WHERE bucket_id = 'cheat-sheet-photos') = 0,
    'unrelated barista sees no photos';

  -- ------------------------------------------------- access ends with the job
  RESET ROLE;
  UPDATE public.applications SET status = 'withdrawn' WHERE id = v_a1;
  SET LOCAL ROLE authenticated;

  PERFORM test.act_as(v_b1);
  ASSERT (SELECT count(*) FROM public.branch_cheat_sheets) = 0, 'withdrawn application locks it again';

  -- ------------------------------------------------------------ owner reads
  PERFORM test.act_as(v_o1);
  ASSERT (SELECT count(*) FROM public.branch_cheat_sheets) = 1, 'owner reads own cheat sheet';
  ASSERT (SELECT count(*) FROM storage.objects WHERE bucket_id = 'cheat-sheet-photos') = 1,
    'owner reads only photos under own folder';

  RESET ROLE;
END $$;

-- anon has no table privileges at all
DO $$
DECLARE v_state TEXT;
BEGIN
  SET LOCAL ROLE anon;
  BEGIN
    PERFORM 1 FROM public.branch_cheat_sheets;
    v_state := 'ok';
  EXCEPTION WHEN OTHERS THEN v_state := SQLSTATE;
  END;
  RESET ROLE;
  ASSERT v_state = '42501', format('anon must be denied, got %s', v_state);
END $$;

ROLLBACK;
