-- Single-owner app. Replace OWNER_EMAIL with the verified owner email locally.
-- Rehearsal rolls back. For an authorized cutover change the last statement to COMMIT.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $enroll$
DECLARE owner_id uuid;
BEGIN
SELECT id INTO STRICT owner_id FROM auth.users
 WHERE lower(email)=lower('OWNER_EMAIL') AND email_confirmed_at IS NOT NULL
 AND deleted_at IS NULL AND NOT is_anonymous AND encrypted_password <> '';
PERFORM set_config('training.owner',owner_id::text,true);
EXECUTE format($definition$
CREATE OR REPLACE FUNCTION public.is_training_owner()
 RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
 AS %L
$definition$,format('SELECT coalesce(auth.uid() = %L::uuid,false)', owner_id));
END $enroll$;
REVOKE ALL ON FUNCTION public.is_training_owner() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_training_owner() TO authenticated;

DO $guard$
DECLARE
 t text; p record; f record; perms text;
 tables text[]:=ARRAY['activities','athletes','cardio_session_prescriptions','completed_sets','exercise_prescriptions','exercises','households','planned_workouts','readiness_checkins','strength_progression_applications','training_blocks','training_constraints','training_recommendations','training_weeks','workout_activity_matches','workout_adaptations','workout_components'];
BEGIN
 IF EXISTS (SELECT FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p','v','m','f') AND NOT (relname=ANY(tables))) THEN
   RAISE EXCEPTION 'Unexpected public relations. Review before changing access.';
 END IF;
 IF (SELECT count(*) FROM public.athletes)<>1 OR NOT EXISTS(SELECT FROM public.athletes WHERE id=1 AND name='Mike') THEN
   RAISE EXCEPTION 'Requires verified single athlete.';
 END IF;
 FOREACH t IN ARRAY tables LOOP
   EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
   EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated',t);
   FOR p IN SELECT policyname,roles FROM pg_policies WHERE schemaname='public' AND tablename=t LOOP
     IF p.roles && ARRAY['anon','public','authenticated']::name[] THEN
       EXECUTE format('DROP POLICY %I ON public.%I',p.policyname,t);
     END IF;
   END LOOP;
   IF t IN ('households','training_constraints') THEN CONTINUE; END IF;
   perms:=CASE WHEN t IN ('athletes','exercises','training_blocks') THEN 'SELECT'
      WHEN t IN ('strength_progression_applications','workout_activity_matches') THEN 'SELECT, INSERT'
      WHEN t IN ('exercise_prescriptions','planned_workouts','workout_components') THEN 'SELECT, INSERT, UPDATE, DELETE'
      ELSE 'SELECT, INSERT, UPDATE' END;
   EXECUTE format('GRANT %s ON TABLE public.%I TO authenticated',perms,t);
   EXECUTE format('CREATE POLICY training_owner ON public.%I FOR ALL TO authenticated USING ((SELECT public.is_training_owner())) WITH CHECK ((SELECT public.is_training_owner()))',t);
 END LOOP;
 FOR f IN SELECT oid::regprocedure AS signature,proname,prosecdef FROM pg_proc
 WHERE pronamespace='public'::regnamespace AND proname IN ('generate_base_training_week','refresh_base_running_week','apply_strength_progression','generate_next_training_week','normalize_copied_strength_weight') LOOP
   IF f.prosecdef THEN RAISE EXCEPTION 'Unexpected privileged function'; END IF;
   EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated',f.signature);
   EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f.signature);
   IF has_function_privilege('anon',f.signature,'EXECUTE') THEN RAISE EXCEPTION 'Anonymous function permission remains'; END IF;
 END LOOP;
 FOR f IN SELECT pg_get_serial_sequence(format('public.%I',table_name),column_name) seq FROM information_schema.columns WHERE table_schema='public' AND table_name=ANY(tables) AND (is_identity='YES' OR column_default LIKE 'nextval%') LOOP
   IF f.seq IS NOT NULL THEN
     EXECUTE format('REVOKE ALL ON SEQUENCE %s FROM PUBLIC, anon, authenticated',f.seq);
     EXECUTE format('GRANT USAGE ON SEQUENCE %s TO authenticated',f.seq);
   END IF;
 END LOOP;
 FOREACH t IN ARRAY tables LOOP
   IF has_any_column_privilege('anon',format('public.%I',t),'SELECT, INSERT, UPDATE, REFERENCES') OR has_table_privilege('anon',format('public.%I',t),'DELETE,TRUNCATE,TRIGGER') THEN
     RAISE EXCEPTION 'Unexpected anonymous permission on %',t;
   END IF;
 END LOOP;
END $guard$;
SET LOCAL ROLE authenticated;
DO $verify$
DECLARE t text;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',current_setting('training.owner'),true);
 IF public.is_training_owner() IS NOT TRUE OR NOT EXISTS(SELECT FROM public.athletes WHERE id=1) THEN RAISE EXCEPTION 'Owner check failed'; END IF;
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename NOT IN ('households','training_constraints') LOOP
   EXECUTE format('SELECT 1 FROM public.%I LIMIT 1',t);
 END LOOP;
 PERFORM set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 IF public.is_training_owner() IS NOT FALSE OR EXISTS(SELECT FROM public.athletes) THEN RAISE EXCEPTION 'Non-owner check failed'; END IF;
END $verify$;
RESET ROLE;
SELECT 'OWNER CHECKS PASSED' AS result;
ROLLBACK;
