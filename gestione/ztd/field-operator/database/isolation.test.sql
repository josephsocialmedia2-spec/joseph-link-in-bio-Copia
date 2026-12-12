\set ON_ERROR_STOP on
-- Run ONLY against a disposable PostgreSQL 17 database, not Supabase production.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE TABLE public.case247_staff_members(organization_id uuid,user_id uuid,staff_role text,active boolean,PRIMARY KEY(organization_id,user_id));
CREATE TABLE public.case247_crm_contacts(organization_id uuid,id uuid,first_name text,last_name text,phone text,status text,PRIMARY KEY(organization_id,id));
CREATE TABLE public.case247_crm_leads(organization_id uuid,id uuid,contact_id uuid,PRIMARY KEY(organization_id,id));
CREATE TABLE public.case247_crm_appointments(organization_id uuid,id uuid,lead_id uuid,PRIMARY KEY(organization_id,id));
CREATE TABLE public.case247_consent_events(organization_id uuid,contact_id uuid,purpose text CONSTRAINT case247_consent_events_purpose_check CHECK(purpose IN ('requested_service','email_marketing','sms_marketing','whatsapp_marketing','profiling','tracking')),state text,event_at timestamptz);
CREATE TABLE public.case247_suppressions(organization_id uuid,contact_id uuid,purpose text);
ALTER TABLE public.case247_staff_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_membership ON public.case247_staff_members FOR SELECT TO authenticated USING(user_id=auth.uid());
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['case247_crm_contacts','case247_crm_leads','case247_crm_appointments','case247_consent_events','case247_suppressions'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE POLICY legacy_org ON public.%I FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.case247_staff_members s WHERE s.organization_id=%I.organization_id AND s.user_id=auth.uid() AND s.active))',t,t);
 EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
 END LOOP;
END $$;
GRANT SELECT ON public.case247_staff_members TO authenticated;
\ir schema-draft.sql
-- Synthetic UUIDs only. No actual names or dialable numbers.
INSERT INTO public.case247_staff_members VALUES
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','editor',true,'agent'),
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','editor',true,'agent'),
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000003','admin',true,'director'),
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000004','viewer',true,'none'),
 ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000005','editor',true,'agent');
INSERT INTO public.case247_crm_contacts(organization_id,id,first_name,last_name,phone,status,assigned_user_id)
 SELECT '10000000-0000-0000-0000-000000000001'::uuid,
 ('30000000-0000-0000-0000-00000000000'||i)::uuid,'TEST',i::text,'+1202555010'||i,'NEW',
 CASE WHEN i=2 THEN '20000000-0000-0000-0000-000000000002'::uuid ELSE '20000000-0000-0000-0000-000000000001'::uuid END
 FROM generate_series(1,6)i;
INSERT INTO public.case247_crm_contacts VALUES
 ('10000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000007','TEST','7','+12025550107','NEW','20000000-0000-0000-0000-000000000005');
INSERT INTO public.case247_consent_events(organization_id,contact_id,purpose,state,event_at,phone_e164)
 SELECT organization_id,id,'phone_outbound','GRANTED',now()-interval '2 days',phone
 FROM public.case247_crm_contacts WHERE right(id::text,1) IN ('1','2','3','4','7');
INSERT INTO public.case247_consent_events(organization_id,contact_id,purpose,state,event_at,phone_e164)
 SELECT organization_id,id,'phone_outbound','REVOKED',now()-interval '1 day',phone FROM public.case247_crm_contacts WHERE right(id::text,1)='3';
INSERT INTO public.case247_suppressions(organization_id,contact_id,purpose,ztd_phone_e164) SELECT organization_id,id,'phone_outbound',phone FROM public.case247_crm_contacts WHERE right(id::text,1)='4';
INSERT INTO public.case247_consent_events(organization_id,contact_id,purpose,state,event_at)
 SELECT organization_id,id,'email_marketing','GRANTED',now() FROM public.case247_crm_contacts WHERE right(id::text,1)='5';
INSERT INTO public.case247_consent_events(organization_id,contact_id,purpose,state,event_at,phone_e164)
 SELECT organization_id,id,'phone_outbound','GRANTED',now()-interval '1 day','+12025550199' FROM public.case247_crm_contacts WHERE right(id::text,1)='6';
INSERT INTO public.case247_crm_leads SELECT organization_id,id,id FROM public.case247_crm_contacts;
INSERT INTO public.case247_crm_appointments SELECT organization_id,id,id FROM public.case247_crm_contacts;
INSERT INTO public.ztd_field_agenda(organization_id,user_id,day)
 SELECT organization_id,user_id,current_date FROM public.case247_staff_members WHERE commercial_role='agent';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',false);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.v_ztd_callable_contacts)<>1 OR NOT EXISTS(SELECT 1 FROM public.v_ztd_callable_contacts WHERE right(id::text,1)='1') THEN RAISE EXCEPTION 'Agent A callable gate'; END IF;
 IF (SELECT count(*) FROM public.case247_crm_contacts)<>5 THEN RAISE EXCEPTION 'Agent A raw isolation'; END IF;
 IF (SELECT count(*) FROM public.case247_crm_leads)<>5 OR (SELECT count(*) FROM public.case247_crm_appointments)<>5 THEN RAISE EXCEPTION 'Related record isolation'; END IF;
 IF (SELECT count(*) FROM public.ztd_field_agenda)<>1 THEN RAISE EXCEPTION 'Agent A agenda isolation'; END IF;
 IF NOT has_column_privilege('authenticated','public.ztd_field_outcomes','outcome','INSERT') OR has_table_privilege('authenticated','public.ztd_field_outcomes','DELETE') THEN RAISE EXCEPTION 'Outcome grants'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',false);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.v_ztd_callable_contacts)<>1 OR NOT EXISTS(SELECT 1 FROM public.v_ztd_callable_contacts WHERE right(id::text,1)='2') THEN RAISE EXCEPTION 'Agent B callable gate'; END IF;
 IF (SELECT count(*) FROM public.case247_crm_contacts)<>1 THEN RAISE EXCEPTION 'Agent B raw isolation'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',false);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.v_ztd_callable_contacts)<>2 THEN RAISE EXCEPTION 'Director callable gate'; END IF;
 IF (SELECT count(*) FROM public.case247_crm_contacts)<>6 THEN RAISE EXCEPTION 'Director org isolation'; END IF;
 IF (SELECT count(*) FROM public.ztd_field_agenda)<>2 THEN RAISE EXCEPTION 'Director agenda isolation'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000004',false);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.v_ztd_callable_contacts)<>0 THEN RAISE EXCEPTION 'Technical role denied'; END IF;
 IF (SELECT count(*) FROM public.case247_crm_contacts)<>6 THEN RAISE EXCEPTION 'Legacy read changed'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000005',false);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.v_ztd_callable_contacts)<>1 OR NOT EXISTS(SELECT 1 FROM public.v_ztd_callable_contacts WHERE right(id::text,1)='7') THEN RAISE EXCEPTION 'Other org isolation'; END IF;
END $$;
SELECT set_config('request.jwt.claims','{"is_anonymous":true}',false);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.v_ztd_callable_contacts)<>0 THEN RAISE EXCEPTION 'Anonymous denied'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF has_table_privilege('anon','public.v_ztd_callable_contacts','SELECT') THEN RAISE EXCEPTION 'Anon grant'; END IF;
END $$;

-- Separate cross-assignment duplicate: agent A cannot see the suppressed row
-- belonging to B, yet the callable view must block A's duplicate.
RESET ROLE;
INSERT INTO public.case247_crm_contacts VALUES
 ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000008','TEST','8','00 1 (202) 555-0101','NEW','20000000-0000-0000-0000-000000000002');
INSERT INTO public.case247_suppressions(organization_id,contact_id,purpose,ztd_phone_e164)
 VALUES ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000008','phone_outbound','+12025550101');
SET ROLE authenticated;
SELECT set_config('request.jwt.claims','{}',false);
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',false);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.case247_crm_contacts WHERE right(id::text,1)='8') THEN RAISE EXCEPTION 'Duplicate leaked'; END IF;
 IF EXISTS(SELECT 1 FROM public.v_ztd_callable_contacts WHERE right(id::text,1)='1') THEN RAISE EXCEPTION 'Cross-assignment opposition bypass'; END IF;
END $$;
RESET ROLE;
DELETE FROM public.case247_suppressions WHERE right(contact_id::text,1)='8';
DELETE FROM public.case247_crm_contacts WHERE right(id::text,1)='8';
-- A second test verifies that unknown historical number snapshots block the org.
UPDATE public.case247_suppressions SET ztd_phone_e164=NULL WHERE right(contact_id::text,1)='4';
SET ROLE authenticated;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.v_ztd_callable_contacts) THEN RAISE EXCEPTION 'Unknown suppression snapshot did not fail closed'; END IF;
END $$;
RESET ROLE;
UPDATE public.case247_suppressions SET ztd_phone_e164='+12025550104' WHERE right(contact_id::text,1)='4';
INSERT INTO public.ztd_field_tasks(id,organization_id,user_id,agenda_id,contact_id,title,starts_min,ends_min,kind,status)
 SELECT ('40000000-0000-0000-0000-00000000000'||right(a.user_id::text,1))::uuid,a.organization_id,a.user_id,a.id,
 ('30000000-0000-0000-0000-00000000000'||right(a.user_id::text,1))::uuid,'TEST call',480,540,'flex','pending'
 FROM public.ztd_field_agenda a WHERE right(a.user_id::text,1) IN ('1','2');
SET ROLE authenticated;
DO $$ DECLARE n integer; BEGIN
 INSERT INTO public.ztd_field_outcomes(id,organization_id,user_id,task_id,outcome)
 VALUES ('50000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','no_answer');
 BEGIN
 INSERT INTO public.ztd_field_outcomes(id,organization_id,user_id,task_id,outcome)
 VALUES ('50000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000002','no_answer');
 RAISE EXCEPTION 'Other agent outcome accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE public.ztd_field_tasks SET status='done' WHERE right(id::text,1)='2';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'Cross-agent update'; END IF;
 UPDATE public.ztd_field_tasks SET status='done' WHERE right(id::text,1)='1';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Own completion failed'; END IF;
 BEGIN
 UPDATE public.ztd_field_tasks SET starts_min=490 WHERE right(id::text,1)='1';
 RAISE EXCEPTION 'Direct retime accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
 DELETE FROM public.ztd_field_outcomes WHERE right(id::text,1)='1';
 RAISE EXCEPTION 'Outcome deletion accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;

SELECT 'Synthetic isolation and controlled-write tests passed' AS result;
