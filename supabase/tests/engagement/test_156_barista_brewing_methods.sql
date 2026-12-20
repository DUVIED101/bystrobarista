-- Tests for 156_barista_brewing_methods.sql. One transaction, rolled back.
BEGIN;

DO $$
DECLARE
  v_b UUID := test.make_user('brew@test', 'barista');
  v_state TEXT;
BEGIN
  ASSERT (SELECT brewing_methods FROM public.barista_profiles WHERE user_id = v_b) = '{}'::TEXT[],
    'existing and new profiles default to no brewing methods';

  UPDATE public.barista_profiles SET brewing_methods = ARRAY['pourover', 'immersion'] WHERE user_id = v_b;
  ASSERT (SELECT brewing_methods FROM public.barista_profiles WHERE user_id = v_b)
    = ARRAY['pourover', 'immersion'], 'both known methods are accepted';

  BEGIN
    UPDATE public.barista_profiles SET brewing_methods = ARRAY['pourover', 'espresso'] WHERE user_id = v_b;
    v_state := 'ok';
  EXCEPTION WHEN OTHERS THEN
    v_state := SQLSTATE;
  END;
  ASSERT v_state = '23514', format('unknown method must violate the CHECK, got %s', v_state);

  BEGIN
    UPDATE public.barista_profiles SET brewing_methods = NULL WHERE user_id = v_b;
    v_state := 'ok';
  EXCEPTION WHEN OTHERS THEN
    v_state := SQLSTATE;
  END;
  ASSERT v_state = '23502', format('NULL must violate NOT NULL, got %s', v_state);
END $$;

ROLLBACK;
