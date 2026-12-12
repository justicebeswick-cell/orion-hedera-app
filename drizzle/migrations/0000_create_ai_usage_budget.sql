create table public.ai_usage (
  kind text not null,
  bucket text not null,
  day date not null,
  calls integer not null default 0,
  primary key (kind, bucket, day)
);

GRANT ALL ON public.ai_usage TO service_role;

ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;

create or replace function public.ai_allow(p_kind text, p_caller text, p_per_caller_limit integer, p_daily_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day date := (now() at time zone 'utc')::date;
  v_caller text := left(coalesce(nullif(trim(p_caller), ''), 'unknown'), 64);
  v_caller_calls integer;
  v_total_calls integer;
begin
  insert into public.ai_usage as u (kind, bucket, day, calls)
    values (p_kind, v_caller, v_day, 1)
    on conflict (kind, bucket, day) do update set calls = u.calls + 1
    returning calls into v_caller_calls;

  insert into public.ai_usage as u (kind, bucket, day, calls)
    values (p_kind, '*', v_day, 1)
    on conflict (kind, bucket, day) do update set calls = u.calls + 1
    returning calls into v_total_calls;

  return v_caller_calls <= p_per_caller_limit and v_total_calls <= p_daily_limit;
end;
$$;

revoke execute on function public.ai_allow(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.ai_allow(text, text, integer, integer) to service_role;