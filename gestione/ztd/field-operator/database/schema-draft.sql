-- PROPOSTA DA COLLAUDARE IN DATABASE ISOLATO. Non eseguire in produzione.
-- Nessuna modifica di staff_role, nessun trasferimento dei dati esistenti.
BEGIN;
ALTER TABLE public.case247_staff_members
 ADD COLUMN commercial_role text NOT NULL DEFAULT 'none'
 CHECK (commercial_role IN ('director','agent','none'));
ALTER TABLE public.case247_crm_contacts
 ADD COLUMN assigned_user_id uuid,
 ADD CONSTRAINT ztd_contact_assigned_staff_fk FOREIGN KEY (organization_id,assigned_user_id)
 REFERENCES public.case247_staff_members(organization_id,user_id);
CREATE INDEX ztd_contacts_assignment_idx ON public.case247_crm_contacts(organization_id,assigned_user_id);

ALTER TABLE public.case247_consent_events
 ADD COLUMN phone_e164 text;
ALTER TABLE public.case247_consent_events DROP CONSTRAINT case247_consent_events_purpose_check;
ALTER TABLE public.case247_consent_events ADD CONSTRAINT case247_consent_events_purpose_check
 CHECK (purpose IN ('requested_service','email_marketing','sms_marketing','whatsapp_marketing','profiling','tracking','phone_outbound')),
 ADD CONSTRAINT ztd_phone_consent_number_check
 CHECK (purpose <> 'phone_outbound' OR (phone_e164 IS NOT NULL AND phone_e164 ~ '^\+[1-9][0-9]{6,14}$'));
CREATE INDEX ztd_phone_consent_idx ON public.case247_consent_events(organization_id,contact_id,purpose,event_at DESC);

-- Existing permissive organization policy remains. Restrictive policy narrows agents;
-- default none preserves existing technical access. No new raw-contact write privilege.
CREATE POLICY ztd_contact_agent_scope ON public.case247_crm_contacts AS RESTRICTIVE
 FOR SELECT TO authenticated USING (
 NOT EXISTS (SELECT 1 FROM public.case247_staff_members s
  WHERE s.organization_id=case247_crm_contacts.organization_id AND s.user_id=(SELECT auth.uid())
    AND s.active AND s.commercial_role='agent')
 OR assigned_user_id=(SELECT auth.uid())
);
-- Related CRM records must not leak a different agent's contact.
CREATE POLICY ztd_lead_contact_scope ON public.case247_crm_leads AS RESTRICTIVE
 FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.case247_crm_contacts c
 WHERE c.organization_id=case247_crm_leads.organization_id AND c.id=case247_crm_leads.contact_id));
CREATE POLICY ztd_appointment_lead_scope ON public.case247_crm_appointments AS RESTRICTIVE
 FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.case247_crm_leads l
 WHERE l.organization_id=case247_crm_appointments.organization_id AND l.id=case247_crm_appointments.lead_id));
CREATE POLICY ztd_consent_contact_scope ON public.case247_consent_events AS RESTRICTIVE
 FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.case247_crm_contacts c
 WHERE c.organization_id=case247_consent_events.organization_id AND c.id=case247_consent_events.contact_id));
CREATE POLICY ztd_suppression_contact_scope ON public.case247_suppressions AS RESTRICTIVE
 FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.case247_crm_contacts c
 WHERE c.organization_id=case247_suppressions.organization_id AND c.id=case247_suppressions.contact_id));

-- View requires invoker privileges and RLS on underlying relations.
-- Conservative gate: explicit telephone consent for exact current E.164 number,
-- no subsequent adverse event (ties fail closed), no suppression on this contact.
-- No live rollout until legacy suppression snapshots and other CASE247 endpoints
-- have been independently audited.
-- Preserve the actual number suppressed. Legacy rows lacking a verified
-- snapshot must be resolved by a trusted administrator; no guessed backfill.
ALTER TABLE public.case247_suppressions ADD COLUMN ztd_phone_e164 text
 CHECK (ztd_phone_e164 IS NULL OR ztd_phone_e164 ~ '^\+[1-9][0-9]{6,14} WITH (security_invoker=true,security_barrier=true) AS
 SELECT c.id,c.organization_id,c.assigned_user_id,c.first_name,c.last_name,c.phone
 FROM public.case247_crm_contacts c
 JOIN public.case247_staff_members s ON s.organization_id=c.organization_id
  AND s.user_id=(SELECT auth.uid()) AND s.active
 WHERE coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
 AND (s.commercial_role='director' OR (s.commercial_role='agent' AND c.assigned_user_id=s.user_id))
 AND c.status IN ('NEW','REVIEW','QUALIFIED') AND c.phone ~ '^\+[1-9][0-9]{6,14}$'
 AND ztd_field_private.contact_phone_unblocked(c.organization_id,c.id)
 AND EXISTS (SELECT 1 FROM public.case247_consent_events g
  WHERE g.organization_id=c.organization_id AND g.contact_id=c.id
   AND g.purpose='phone_outbound' AND g.state='GRANTED' AND g.phone_e164=c.phone AND g.event_at<=now()
   AND NOT EXISTS (SELECT 1 FROM public.case247_consent_events r
    WHERE r.organization_id=c.organization_id AND r.contact_id=c.id
     AND r.purpose='phone_outbound' AND r.state IN ('REFUSED','REVOKED') AND r.event_at>=g.event_at));
REVOKE ALL ON public.v_ztd_callable_contacts FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.v_ztd_callable_contacts TO authenticated;

CREATE TABLE public.ztd_field_agenda (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, user_id uuid NOT NULL,
 day date NOT NULL, revision bigint NOT NULL DEFAULT 0 CHECK(revision>=0),
 UNIQUE(organization_id,user_id,day), UNIQUE(organization_id,user_id,id),
 FOREIGN KEY(organization_id,user_id) REFERENCES public.case247_staff_members(organization_id,user_id)
);
CREATE TABLE public.ztd_field_tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, user_id uuid NOT NULL, agenda_id uuid NOT NULL,
 contact_id uuid, title text NOT NULL, starts_min integer NOT NULL CHECK(starts_min>=0),
 ends_min integer NOT NULL CHECK(ends_min<=1440 AND ends_min>starts_min),
 kind text NOT NULL CHECK(kind IN ('fixed','flex')), status text NOT NULL CHECK(status IN ('pending','active','done','deferred')),
 UNIQUE(organization_id,user_id,id),
 FOREIGN KEY(organization_id,user_id,agenda_id) REFERENCES public.ztd_field_agenda(organization_id,user_id,id),
 FOREIGN KEY(organization_id,contact_id) REFERENCES public.case247_crm_contacts(organization_id,id)
);
CREATE TABLE public.ztd_field_outcomes (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL,user_id uuid NOT NULL,task_id uuid NOT NULL,
 outcome text NOT NULL CHECK(outcome IN ('no_answer','callback','not_interested','interested','appointment_requested','blocked')),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(organization_id,user_id,task_id) REFERENCES public.ztd_field_tasks(organization_id,user_id,id)
);
CREATE TABLE public.ztd_field_sync_events (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL,user_id uuid NOT NULL,
 outcome_id uuid NOT NULL REFERENCES public.ztd_field_outcomes(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(organization_id,user_id) REFERENCES public.case247_staff_members(organization_id,user_id)
);
-- Explicit grants and row security. Narrow write grants follow below.
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['ztd_field_agenda','ztd_field_tasks','ztd_field_outcomes','ztd_field_sync_events'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
  EXECUTE format('CREATE POLICY ztd_staff_read ON public.%I FOR SELECT TO authenticated USING (
    coalesce((auth.jwt()->>''is_anonymous'')::boolean,false)=false AND EXISTS
    (SELECT 1 FROM public.case247_staff_members s WHERE s.organization_id=%I.organization_id
     AND s.user_id=(SELECT auth.uid()) AND s.active
     AND (s.commercial_role=''director'' OR (s.commercial_role=''agent'' AND %I.user_id=s.user_id))))',t,t,t);
 END LOOP;
END $$;
COMMIT;
);
CREATE SCHEMA ztd_field_private;
REVOKE ALL ON SCHEMA ztd_field_private FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA ztd_field_private TO authenticated;

-- Only explicit international prefixes; no guessed national country code.
CREATE FUNCTION ztd_field_private.normalize_phone(p text) RETURNS text
 LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $
 SELECT CASE WHEN v ~ '^\+[1-9][0-9]{6,14} WITH (security_invoker=true,security_barrier=true) AS
 SELECT c.id,c.organization_id,c.assigned_user_id,c.first_name,c.last_name,c.phone
 FROM public.case247_crm_contacts c
 JOIN public.case247_staff_members s ON s.organization_id=c.organization_id
  AND s.user_id=(SELECT auth.uid()) AND s.active
 WHERE coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
 AND (s.commercial_role='director' OR (s.commercial_role='agent' AND c.assigned_user_id=s.user_id))
 AND c.status IN ('NEW','REVIEW','QUALIFIED') AND c.phone ~ '^\+[1-9][0-9]{6,14}$'
 AND NOT EXISTS (SELECT 1 FROM public.case247_suppressions x
  WHERE x.organization_id=c.organization_id AND x.contact_id=c.id)
 AND EXISTS (SELECT 1 FROM public.case247_consent_events g
  WHERE g.organization_id=c.organization_id AND g.contact_id=c.id
   AND g.purpose='phone_outbound' AND g.state='GRANTED' AND g.phone_e164=c.phone AND g.event_at<=now()
   AND NOT EXISTS (SELECT 1 FROM public.case247_consent_events r
    WHERE r.organization_id=c.organization_id AND r.contact_id=c.id
     AND r.purpose='phone_outbound' AND r.state IN ('REFUSED','REVOKED') AND r.event_at>=g.event_at));
REVOKE ALL ON public.v_ztd_callable_contacts FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.v_ztd_callable_contacts TO authenticated;

CREATE TABLE public.ztd_field_agenda (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, user_id uuid NOT NULL,
 day date NOT NULL, revision bigint NOT NULL DEFAULT 0 CHECK(revision>=0),
 UNIQUE(organization_id,user_id,day), UNIQUE(organization_id,user_id,id),
 FOREIGN KEY(organization_id,user_id) REFERENCES public.case247_staff_members(organization_id,user_id)
);
CREATE TABLE public.ztd_field_tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, user_id uuid NOT NULL, agenda_id uuid NOT NULL,
 contact_id uuid, title text NOT NULL, starts_min integer NOT NULL CHECK(starts_min>=0),
 ends_min integer NOT NULL CHECK(ends_min<=1440 AND ends_min>starts_min),
 kind text NOT NULL CHECK(kind IN ('fixed','flex')), status text NOT NULL CHECK(status IN ('pending','active','done','deferred')),
 UNIQUE(organization_id,user_id,id),
 FOREIGN KEY(organization_id,user_id,agenda_id) REFERENCES public.ztd_field_agenda(organization_id,user_id,id),
 FOREIGN KEY(organization_id,contact_id) REFERENCES public.case247_crm_contacts(organization_id,id)
);
CREATE TABLE public.ztd_field_outcomes (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL,user_id uuid NOT NULL,task_id uuid NOT NULL,
 outcome text NOT NULL CHECK(outcome IN ('no_answer','callback','not_interested','interested','appointment_requested','blocked')),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(organization_id,user_id,task_id) REFERENCES public.ztd_field_tasks(organization_id,user_id,id)
);
CREATE TABLE public.ztd_field_sync_events (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL,user_id uuid NOT NULL,
 outcome_id uuid NOT NULL REFERENCES public.ztd_field_outcomes(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(organization_id,user_id) REFERENCES public.case247_staff_members(organization_id,user_id)
);
-- Explicit grants and row security. Read-only until audited write RPC and
-- transaction/idempotency/revocation checks are complete.
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['ztd_field_agenda','ztd_field_tasks','ztd_field_outcomes','ztd_field_sync_events'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
  EXECUTE format('CREATE POLICY ztd_staff_read ON public.%I FOR SELECT TO authenticated USING (
    coalesce((auth.jwt()->>''is_anonymous'')::boolean,false)=false AND EXISTS
    (SELECT 1 FROM public.case247_staff_members s WHERE s.organization_id=%I.organization_id
     AND s.user_id=(SELECT auth.uid()) AND s.active
     AND (s.commercial_role=''director'' OR (s.commercial_role=''agent'' AND %I.user_id=s.user_id))))',t,t,t);
 END LOOP;
END $$;
COMMIT;
 THEN v
             WHEN v ~ '^00[1-9][0-9]{6,14} WITH (security_invoker=true,security_barrier=true) AS
 SELECT c.id,c.organization_id,c.assigned_user_id,c.first_name,c.last_name,c.phone
 FROM public.case247_crm_contacts c
 JOIN public.case247_staff_members s ON s.organization_id=c.organization_id
  AND s.user_id=(SELECT auth.uid()) AND s.active
 WHERE coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
 AND (s.commercial_role='director' OR (s.commercial_role='agent' AND c.assigned_user_id=s.user_id))
 AND c.status IN ('NEW','REVIEW','QUALIFIED') AND c.phone ~ '^\+[1-9][0-9]{6,14}$'
 AND NOT EXISTS (SELECT 1 FROM public.case247_suppressions x
  WHERE x.organization_id=c.organization_id AND x.contact_id=c.id)
 AND EXISTS (SELECT 1 FROM public.case247_consent_events g
  WHERE g.organization_id=c.organization_id AND g.contact_id=c.id
   AND g.purpose='phone_outbound' AND g.state='GRANTED' AND g.phone_e164=c.phone AND g.event_at<=now()
   AND NOT EXISTS (SELECT 1 FROM public.case247_consent_events r
    WHERE r.organization_id=c.organization_id AND r.contact_id=c.id
     AND r.purpose='phone_outbound' AND r.state IN ('REFUSED','REVOKED') AND r.event_at>=g.event_at));
REVOKE ALL ON public.v_ztd_callable_contacts FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.v_ztd_callable_contacts TO authenticated;

CREATE TABLE public.ztd_field_agenda (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, user_id uuid NOT NULL,
 day date NOT NULL, revision bigint NOT NULL DEFAULT 0 CHECK(revision>=0),
 UNIQUE(organization_id,user_id,day), UNIQUE(organization_id,user_id,id),
 FOREIGN KEY(organization_id,user_id) REFERENCES public.case247_staff_members(organization_id,user_id)
);
CREATE TABLE public.ztd_field_tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, user_id uuid NOT NULL, agenda_id uuid NOT NULL,
 contact_id uuid, title text NOT NULL, starts_min integer NOT NULL CHECK(starts_min>=0),
 ends_min integer NOT NULL CHECK(ends_min<=1440 AND ends_min>starts_min),
 kind text NOT NULL CHECK(kind IN ('fixed','flex')), status text NOT NULL CHECK(status IN ('pending','active','done','deferred')),
 UNIQUE(organization_id,user_id,id),
 FOREIGN KEY(organization_id,user_id,agenda_id) REFERENCES public.ztd_field_agenda(organization_id,user_id,id),
 FOREIGN KEY(organization_id,contact_id) REFERENCES public.case247_crm_contacts(organization_id,id)
);
CREATE TABLE public.ztd_field_outcomes (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL,user_id uuid NOT NULL,task_id uuid NOT NULL,
 outcome text NOT NULL CHECK(outcome IN ('no_answer','callback','not_interested','interested','appointment_requested','blocked')),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(organization_id,user_id,task_id) REFERENCES public.ztd_field_tasks(organization_id,user_id,id)
);
CREATE TABLE public.ztd_field_sync_events (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL,user_id uuid NOT NULL,
 outcome_id uuid NOT NULL REFERENCES public.ztd_field_outcomes(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(organization_id,user_id) REFERENCES public.case247_staff_members(organization_id,user_id)
);
-- Explicit grants and row security. Read-only until audited write RPC and
-- transaction/idempotency/revocation checks are complete.
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['ztd_field_agenda','ztd_field_tasks','ztd_field_outcomes','ztd_field_sync_events'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
  EXECUTE format('CREATE POLICY ztd_staff_read ON public.%I FOR SELECT TO authenticated USING (
    coalesce((auth.jwt()->>''is_anonymous'')::boolean,false)=false AND EXISTS
    (SELECT 1 FROM public.case247_staff_members s WHERE s.organization_id=%I.organization_id
     AND s.user_id=(SELECT auth.uid()) AND s.active
     AND (s.commercial_role=''director'' OR (s.commercial_role=''agent'' AND %I.user_id=s.user_id))))',t,t,t);
 END LOOP;
END $$;
COMMIT;
 THEN '+'||substr(v,3)
             ELSE NULL END
 FROM (SELECT regexp_replace(btrim(p),'[[:space:]().-]','','g') AS v) q
 $;
REVOKE ALL ON FUNCTION ztd_field_private.normalize_phone(text) FROM PUBLIC,anon,authenticated;

-- The narrowly scoped privileged check is necessary because agent RLS hides
-- other assigned contacts. Returns only a boolean for a caller-visible contact.
-- No dynamic SQL; no user-supplied phone; explicit active membership check.
CREATE FUNCTION ztd_field_private.contact_phone_unblocked(p_org uuid,p_contact uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $
 SELECT EXISTS (
 SELECT 1 FROM public.case247_crm_contacts c
 JOIN public.case247_staff_members s ON s.organization_id=c.organization_id
 WHERE c.organization_id=p_org AND c.id=p_contact
 AND s.user_id=(SELECT auth.uid()) AND s.active
 AND coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
 AND (s.commercial_role='director' OR (s.commercial_role='agent' AND c.assigned_user_id=s.user_id))
 AND ztd_field_private.normalize_phone(c.phone) IS NOT NULL
 AND NOT EXISTS (
   SELECT 1 FROM public.case247_suppressions x
   LEFT JOIN public.case247_crm_contacts d ON d.organization_id=x.organization_id AND d.id=x.contact_id
   WHERE x.organization_id=c.organization_id
   AND (x.contact_id=c.id
        OR x.ztd_phone_e164 IS NULL
        OR x.ztd_phone_e164=ztd_field_private.normalize_phone(c.phone)
        OR ztd_field_private.normalize_phone(d.phone)=ztd_field_private.normalize_phone(c.phone))
 )
 )
 $;
REVOKE ALL ON FUNCTION ztd_field_private.contact_phone_unblocked(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION ztd_field_private.contact_phone_unblocked(uuid,uuid) TO authenticated;

CREATE VIEW public.v_ztd_callable_contacts WITH (security_invoker=true,security_barrier=true) AS
 SELECT c.id,c.organization_id,c.assigned_user_id,c.first_name,c.last_name,c.phone
 FROM public.case247_crm_contacts c
 JOIN public.case247_staff_members s ON s.organization_id=c.organization_id
  AND s.user_id=(SELECT auth.uid()) AND s.active
 WHERE coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
 AND (s.commercial_role='director' OR (s.commercial_role='agent' AND c.assigned_user_id=s.user_id))
 AND c.status IN ('NEW','REVIEW','QUALIFIED') AND c.phone ~ '^\+[1-9][0-9]{6,14}$'
 AND NOT EXISTS (SELECT 1 FROM public.case247_suppressions x
  WHERE x.organization_id=c.organization_id AND x.contact_id=c.id)
 AND EXISTS (SELECT 1 FROM public.case247_consent_events g
  WHERE g.organization_id=c.organization_id AND g.contact_id=c.id
   AND g.purpose='phone_outbound' AND g.state='GRANTED' AND g.phone_e164=c.phone AND g.event_at<=now()
   AND NOT EXISTS (SELECT 1 FROM public.case247_consent_events r
    WHERE r.organization_id=c.organization_id AND r.contact_id=c.id
     AND r.purpose='phone_outbound' AND r.state IN ('REFUSED','REVOKED') AND r.event_at>=g.event_at));
REVOKE ALL ON public.v_ztd_callable_contacts FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.v_ztd_callable_contacts TO authenticated;

CREATE TABLE public.ztd_field_agenda (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, user_id uuid NOT NULL,
 day date NOT NULL, revision bigint NOT NULL DEFAULT 0 CHECK(revision>=0),
 UNIQUE(organization_id,user_id,day), UNIQUE(organization_id,user_id,id),
 FOREIGN KEY(organization_id,user_id) REFERENCES public.case247_staff_members(organization_id,user_id)
);
CREATE TABLE public.ztd_field_tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, user_id uuid NOT NULL, agenda_id uuid NOT NULL,
 contact_id uuid, title text NOT NULL, starts_min integer NOT NULL CHECK(starts_min>=0),
 ends_min integer NOT NULL CHECK(ends_min<=1440 AND ends_min>starts_min),
 kind text NOT NULL CHECK(kind IN ('fixed','flex')), status text NOT NULL CHECK(status IN ('pending','active','done','deferred')),
 UNIQUE(organization_id,user_id,id),
 FOREIGN KEY(organization_id,user_id,agenda_id) REFERENCES public.ztd_field_agenda(organization_id,user_id,id),
 FOREIGN KEY(organization_id,contact_id) REFERENCES public.case247_crm_contacts(organization_id,id)
);
CREATE TABLE public.ztd_field_outcomes (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL,user_id uuid NOT NULL,task_id uuid NOT NULL,
 outcome text NOT NULL CHECK(outcome IN ('no_answer','callback','not_interested','interested','appointment_requested','blocked')),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(organization_id,user_id,task_id) REFERENCES public.ztd_field_tasks(organization_id,user_id,id)
);
CREATE TABLE public.ztd_field_sync_events (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL,user_id uuid NOT NULL,
 outcome_id uuid NOT NULL REFERENCES public.ztd_field_outcomes(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(organization_id,user_id) REFERENCES public.case247_staff_members(organization_id,user_id)
);
-- Explicit grants and row security. Read-only until audited write RPC and
-- transaction/idempotency/revocation checks are complete.
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['ztd_field_agenda','ztd_field_tasks','ztd_field_outcomes','ztd_field_sync_events'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
  EXECUTE format('CREATE POLICY ztd_staff_read ON public.%I FOR SELECT TO authenticated USING (
    coalesce((auth.jwt()->>''is_anonymous'')::boolean,false)=false AND EXISTS
    (SELECT 1 FROM public.case247_staff_members s WHERE s.organization_id=%I.organization_id
     AND s.user_id=(SELECT auth.uid()) AND s.active
     AND (s.commercial_role=''director'' OR (s.commercial_role=''agent'' AND %I.user_id=s.user_id))))',t,t,t);
 END LOOP;
END $$;

-- Narrow append-only outcome insert, rechecks assignment and callable status
-- for all call outcomes. A blocked outcome can be recorded after revocation.
GRANT INSERT(id,organization_id,user_id,task_id,outcome) ON public.ztd_field_outcomes TO authenticated;
CREATE POLICY ztd_outcome_insert_own ON public.ztd_field_outcomes FOR INSERT TO authenticated
 WITH CHECK (
 user_id=(SELECT auth.uid()) AND coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
 AND EXISTS (SELECT 1 FROM public.case247_staff_members s WHERE s.organization_id=ztd_field_outcomes.organization_id
 AND s.user_id=(SELECT auth.uid()) AND s.active AND s.commercial_role IN ('agent','director'))
 AND EXISTS (SELECT 1 FROM public.ztd_field_tasks t
 JOIN public.case247_crm_contacts c ON c.organization_id=t.organization_id AND c.id=t.contact_id
 WHERE t.organization_id=ztd_field_outcomes.organization_id AND t.user_id=ztd_field_outcomes.user_id
 AND t.id=ztd_field_outcomes.task_id AND c.assigned_user_id=(SELECT auth.uid())
 AND (ztd_field_outcomes.outcome='blocked' OR EXISTS (
 SELECT 1 FROM public.v_ztd_callable_contacts v WHERE v.organization_id=c.organization_id AND v.id=c.id)))
 );
-- Only task completion state, never ownership, fixed times, contact_id or agenda.
-- Retime is deliberately not exposed until a transactional revision-checked RPC.
GRANT UPDATE(status) ON public.ztd_field_tasks TO authenticated;
CREATE POLICY ztd_task_status_own ON public.ztd_field_tasks FOR UPDATE TO authenticated
 USING (user_id=(SELECT auth.uid()) AND kind='flex' AND status IN ('pending','active')
 AND coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
 AND EXISTS (SELECT 1 FROM public.case247_staff_members s WHERE s.organization_id=ztd_field_tasks.organization_id
 AND s.user_id=(SELECT auth.uid()) AND s.active AND s.commercial_role IN ('agent','director')))
 WITH CHECK (user_id=(SELECT auth.uid()) AND kind='flex' AND status IN ('active','done')
 AND coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
 AND EXISTS (SELECT 1 FROM public.case247_staff_members s WHERE s.organization_id=ztd_field_tasks.organization_id
 AND s.user_id=(SELECT auth.uid()) AND s.active AND s.commercial_role IN ('agent','director')));

COMMIT;
