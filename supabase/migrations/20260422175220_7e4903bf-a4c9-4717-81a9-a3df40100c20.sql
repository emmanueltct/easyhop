
DROP POLICY IF EXISTS "System inserts audit" ON public.notification_audit_logs;
CREATE POLICY "Users insert own audit" ON public.notification_audit_logs FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
