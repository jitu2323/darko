-- Trigger functions are invoked by their attached triggers; they are not application RPC endpoints.
-- Remove inherited PUBLIC/API execute grants from every SECURITY DEFINER trigger function.
revoke all on function public.handle_new_user() from PUBLIC, anon, authenticated, service_role;
revoke all on function public.approvals_log() from PUBLIC, anon, authenticated, service_role;
revoke all on function public.approvals_log_request() from PUBLIC, anon, authenticated, service_role;
revoke all on function public.device_tasks_release() from PUBLIC, anon, authenticated, service_role;
revoke all on function public.content_drafts_sync() from PUBLIC, anon, authenticated, service_role;
revoke all on function public.enforce_owner_relationships() from PUBLIC, anon, authenticated, service_role;
revoke all on function public.approvals_guard() from PUBLIC, anon, authenticated, service_role;
revoke all on function public.memory_guard() from PUBLIC, anon, authenticated, service_role;
revoke all on function public.device_tasks_guard() from PUBLIC, anon, authenticated, service_role;

-- New functions created by the migration owner must be explicitly granted when they are intended
-- to be callable through the Data API. Existing RPCs that need access already have explicit grants.
alter default privileges for role postgres in schema public
  revoke execute on functions from PUBLIC, anon, authenticated, service_role;
