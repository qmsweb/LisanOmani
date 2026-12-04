-- ============================================================
-- محكي عُمان — جداول ودوال حصة المساعد
-- شغّله في SQL Editor داخل مشروع Supabase نفسه (روافد).
-- آمن للتشغيل أكثر من مرة.
-- ============================================================

create table if not exists public.mahki_usage (
  visitor_hash text not null,
  usage_day date not null,
  requests integer not null default 0,
  prompt_tokens bigint not null default 0,
  completion_tokens bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (visitor_hash, usage_day)
);

alter table public.mahki_usage enable row level security;
-- لا سياسات: الوصول عبر service_role فقط.

-- يحجز طلبًا واحدًا ذريًا. يعيد المتبقي، أو -1 إذا انتهت الحصة.
create or replace function public.mahki_reserve_request(
  p_visitor_hash text,
  p_day date,
  p_limit integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  used integer;
begin
  insert into public.mahki_usage (visitor_hash, usage_day, requests)
  values (p_visitor_hash, p_day, 0)
  on conflict (visitor_hash, usage_day) do nothing;

  select requests into used
  from public.mahki_usage
  where visitor_hash = p_visitor_hash and usage_day = p_day
  for update;

  if used >= p_limit then
    return -1;
  end if;

  update public.mahki_usage
  set requests = requests + 1, updated_at = now()
  where visitor_hash = p_visitor_hash and usage_day = p_day;

  return p_limit - used - 1;
end;
$$;

-- يعيد الحجز عند فشل الطلب قبل توليد أي إخراج.
create or replace function public.mahki_release_request(
  p_visitor_hash text,
  p_day date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.mahki_usage
  set requests = greatest(0, requests - 1), updated_at = now()
  where visitor_hash = p_visitor_hash and usage_day = p_day;
end;
$$;

-- يسجّل التوكنات بعد نجاح الطلب.
create or replace function public.mahki_record_usage(
  p_visitor_hash text,
  p_day date,
  p_prompt_tokens bigint,
  p_completion_tokens bigint
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.mahki_usage
  set prompt_tokens = prompt_tokens + greatest(0, p_prompt_tokens),
      completion_tokens = completion_tokens + greatest(0, p_completion_tokens),
      updated_at = now()
  where visitor_hash = p_visitor_hash and usage_day = p_day;
end;
$$;

revoke all on function public.mahki_reserve_request(text, date, integer) from public, anon, authenticated;
revoke all on function public.mahki_release_request(text, date) from public, anon, authenticated;
revoke all on function public.mahki_record_usage(text, date, bigint, bigint) from public, anon, authenticated;
grant execute on function public.mahki_reserve_request(text, date, integer) to service_role;
grant execute on function public.mahki_release_request(text, date) to service_role;
grant execute on function public.mahki_record_usage(text, date, bigint, bigint) to service_role;
