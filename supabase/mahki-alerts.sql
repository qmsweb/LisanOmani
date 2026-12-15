-- ============================================================
-- محكي عُمان — تنبيهات الميزانية (75% و100%)
-- شغّله في SQL Editor داخل مشروع Supabase نفسه (روافد).
-- آمن للتشغيل أكثر من مرة.
-- ============================================================

create table if not exists public.mahki_alerts (
  limit_usd numeric not null,
  threshold integer not null,
  used_usd numeric not null default 0,
  sent_at timestamptz not null default now(),
  primary key (limit_usd, threshold)
);

alter table public.mahki_alerts enable row level security;
-- لا سياسات: الوصول عبر service_role فقط.

-- يسجّل إرسال التنبيه ذريًا. يعيد true إذا كان هذا أول إرسال لهذه العتبة وهذا السقف.
create or replace function public.mahki_mark_alert(
  p_limit_usd numeric,
  p_threshold integer,
  p_used_usd numeric
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted integer;
begin
  insert into public.mahki_alerts (limit_usd, threshold, used_usd, sent_at)
  values (p_limit_usd, p_threshold, p_used_usd, now())
  on conflict (limit_usd, threshold) do nothing;

  get diagnostics inserted = row_count;
  return inserted > 0;
end;
$$;

revoke all on function public.mahki_mark_alert(numeric, integer, numeric) from public, anon, authenticated;
grant execute on function public.mahki_mark_alert(numeric, integer, numeric) to service_role;
