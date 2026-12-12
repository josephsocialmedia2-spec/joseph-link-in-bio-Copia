-- SECOND PHASE DRAFT. Disposable test only. Do not apply to production.
BEGIN;
CREATE SCHEMA ztd_field_private;
REVOKE ALL ON SCHEMA ztd_field_private FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA ztd_field_private TO authenticated;

-- Only explicit international numbers; no guessing a country for local numbers.
CREATE FUNCTION ztd_field_private.normalized_phone(raw text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN p ~ '^\+[1-9][0-9]{6,14}$' THEN p ELSE NULL END
 FROM (SELECT regexp_replace(regexp_replace(btrim(raw),'[[:space:]().-]','','g'),'^00','+') AS p) x
$$;
REVOKE ALL ON FUNCTION ztd_field_private.normalized_phone(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION ztd_field_private.normalized_phone(text) TO authenticated;

-- Snapshot numbers for future suppression events; historic records require reconciliation.
ALTER TABLE public.case247_suppressions ADD COLUMN ztd_phone_snapshot text;
CREATE FUNCTION ztd_field_private.capture_suppressed_phone() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.ztd_phone_snapshot IS DISTINCT FROM OLD.ztd_phone_snapshot THEN
  RAISE EXCEPTION 'Suppression snapshot is immutable';
 END IF;
 IF TG_OP='INSERT' THEN
  SELECT ztd_field_private.normalized_phone(c.phone) INTO NEW.ztd_phone_snapshot
  FROM public.case247_crm_contacts c WHERE c.organization_id=NEW.organization_id AND c.id=NEW.contact_id;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION ztd_field_private.capture_suppressed_phone() FROM PUBLIC,anon,authenticated;
-- Trigger installation and existing writers' privileges require validation in Supabase staging.
CREATE TRIGGER ztd_suppressed_phone_snapshot BEFORE INSERT OR UPDATE OF ztd_phone_snapshot
 ON public.case247_suppressions FOR EACH ROW EXECUTE FUNCTION ztd_field_private.capture_suppressed_phone();

-- Narrow definer deliberately sees suppressed duplicates hidden by contact RLS.
-- No raw-number parameter or returned records; verify actor, organization and assignment first.
CREATE FUNCTION ztd_field_private.phone_not_suppressed(org uuid, cid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS (
 SELECT 1 FROM public.case247_crm_contacts c
 JOIN public.case247_staff_members m ON m.organization_id=c.organization_id
 WHERE c.organization_id=org AND c.id=cid AND m.user_id=auth.uid() AND m.active
 AND coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
 AND (m.commercial_role='director' OR (m.commercial_role='agent' AND c.assigned_user_id=m.user_id))
 AND ztd_field_private.normalized_phone(c.phone) IS NOT NULL
 AND NOT EXISTS (
   SELECT 1 FROM public.case247_suppressions x
   LEFT JOIN public.case247_crm_contacts d ON d.organization_id=x.organization_id AND d.id=x.contact_id
   WHERE x.organization_id=c.organization_id AND (
    x.contact_id=c.id
    OR x.ztd_phone_snapshot IS NULL -- historic/ambiguous record: fail closed until reconciled
    OR x.ztd_phone_snapshot=ztd_field_private.normalized_phone(c.phone)
    OR ztd_field_private.normalized_phone(d.phone)=ztd_field_private.normalized_phone(c.phone)
   )
 )
 AND NOT EXISTS (
   SELECT 1 FROM public.case247_crm_contacts d
   WHERE d.organization_id=c.organization_id AND d.status='SUPPRESSED'
   AND (ztd_field_private.normalized_phone(d.phone) IS NULL
        OR ztd_field_private.normalized_phone(d.phone)=ztd_field_private.normalized_phone(c.phone))
 )
 )
$$;
REVOKE ALL ON FUNCTION ztd_field_private.phone_not_suppressed(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION ztd_field_private.phone_not_suppressed(uuid,uuid) TO authenticated;

CREATE OR REPLACE VIEW public.v_ztd_callable_contacts WITH (security_invoker=true,security_barrier=true) AS
 SELECT c.id,c.organization_id,c.assigned_user_id,c.first_name,c.last_name,c.phone
 FROM public.case247_crm_contacts c JOIN public.case247_staff_members s
 ON s.organization_id=c.organization_id AND s.user_id=(SELECT auth.uid()) AND s.active
 WHERE coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
 AND (s.commercial_role='director' OR (s.commercial_role='agent' AND c.assigned_user_id=s.user_id))
 AND c.status IN ('NEW','REVIEW','QUALIFIED') AND c.phone ~ '^\+[1-9][0-9]{6,14}$'
 AND ztd_field_private.phone_not_suppressed(c.organization_id,c.id)
 AND EXISTS (SELECT 1 FROM public.case247_consent_events g
  WHERE g.organization_id=c.organization_id AND g.contact_id=c.id AND g.purpose='phone_outbound'
  AND g.state='GRANTED' AND g.phone_e164=c.phone AND g.event_at<=now()
  AND NOT EXISTS (SELECT 1 FROM public.case247_consent_events r WHERE r.organization_id=c.organization_id
   AND r.contact_id=c.id AND r.purpose='phone_outbound' AND r.state IN ('REFUSED','REVOKED') AND r.event_at>=g.event_at));
REVOKE ALL ON public.v_ztd_callable_contacts FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.v_ztd_callable_contacts TO authenticated;

-- Only self-authored outcomes on assigned tasks; server sets created_at.
-- A stale authorization denies positive outcomes; a blocked outcome may still be logged.
CREATE POLICY ztd_outcome_insert_self ON public.ztd_field_outcomes FOR INSERT TO authenticated WITH CHECK (
 user_id=(SELECT auth.uid()) AND coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
 AND EXISTS (SELECT 1 FROM public.case247_staff_members s WHERE s.organization_id=ztd_field_outcomes.organization_id
 AND s.user_id=ztd_field_outcomes.user_id AND s.active AND s.commercial_role='agent')
 AND EXISTS (SELECT 1 FROM public.ztd_field_tasks t JOIN public.case247_crm_contacts c
 ON c.organization_id=t.organization_id AND c.id=t.contact_id
 WHERE t.id=ztd_field_outcomes.task_id AND t.organization_id=ztd_field_outcomes.organization_id
 AND t.user_id=ztd_field_outcomes.user_id AND c.assigned_user_id=t.user_id
 AND (ztd_field_outcomes.outcome='blocked' OR EXISTS (SELECT 1 FROM public.v_ztd_callable_contacts v
 WHERE v.organization_id=c.organization_id AND v.id=c.id)))
);
GRANT INSERT(id,organization_id,user_id,task_id,outcome) ON public.ztd_field_outcomes TO authenticated;

-- Status only. No direct writes to times, agenda revision, ownership or contact assignment.
CREATE POLICY ztd_task_status_self ON public.ztd_field_tasks FOR UPDATE TO authenticated
 USING (user_id=(SELECT auth.uid()) AND status IN ('pending','active')
 AND coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
 AND EXISTS (SELECT 1 FROM public.case247_staff_members s WHERE s.organization_id=ztd_field_tasks.organization_id
 AND s.user_id=ztd_field_tasks.user_id AND s.active AND s.commercial_role='agent'))
 WITH CHECK (user_id=(SELECT auth.uid()) AND status IN ('active','done')
 AND coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
 AND EXISTS (SELECT 1 FROM public.case247_staff_members s WHERE s.organization_id=ztd_field_tasks.organization_id
 AND s.user_id=ztd_field_tasks.user_id AND s.active AND s.commercial_role='agent'));
GRANT UPDATE(status) ON public.ztd_field_tasks TO authenticated;
-- Agenda rescheduling and idempotent retry reconciliation remain gated pending atomic RPC.
COMMIT;
