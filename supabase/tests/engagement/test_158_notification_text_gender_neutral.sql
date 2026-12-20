-- Tests for 158_notification_text_gender_neutral.sql. Read-only.
BEGIN;

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('new_application', 'ru', '{"barista_name":"Надежда Штовба","job_title":"Бариста"}'::jsonb,
       'Новая заявка на «Бариста»', 'Надежда Штовба откликается на вакансию.'),
      ('new_application', 'ru', '{"job_title":"Бариста"}'::jsonb,
       'Новая заявка на «Бариста»', 'Бариста откликается на вакансию.'),
      ('application_withdrawn', 'ru', '{"barista_name":"Есфирь Радченко","job_title":"Утро"}'::jsonb,
       'Заявка отозвана', 'Есфирь Радченко больше не претендует на «Утро» — заявка отозвана.'),
      ('new_application', 'en', '{"barista_name":"Anna","job_title":"Barista"}'::jsonb,
       NULL, 'Anna applied for the job.')
    ) AS t(kind, lang, args, want_title, want_body)
  LOOP
    PERFORM 1;
    DECLARE got RECORD;
    BEGIN
      SELECT * INTO got FROM app_internal.notification_text(r.kind, r.lang, r.args);
      ASSERT got.body = r.want_body, format('%s/%s body: got %L', r.kind, r.lang, got.body);
      ASSERT r.want_title IS NULL OR got.title = r.want_title,
        format('%s/%s title: got %L', r.kind, r.lang, got.title);
    END;
  END LOOP;
END $$;

ROLLBACK;
