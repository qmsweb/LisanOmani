-- فهرس معجم محكي عُمان: جدول قابل للاستعلام بدل حشر المعجم كله في التعليمات.
-- يُنفَّذ مرة واحدة عبر Management API، ويُعاد بأمان عند التحديث.

create extension if not exists pg_trgm;

-- تطبيع عربي: حذف التشكيل والتطويل، وتوحيد الهمزات والتاء المربوطة والألف المقصورة.
create or replace function mahki_norm(t text)
returns text
language sql
immutable
as $$
  select translate(
    regexp_replace(coalesce(t, ''), '[\u064B-\u0652\u0670\u0640]', '', 'g'),
    'أإآٱةىؤئ',
    'ااااهيوي'
  );
$$;

create table if not exists mahki_lexicon (
  id text primary key,
  word text not null,
  word_norm text not null,
  meaning text,
  origin text,
  region text,
  type text,
  source text,
  source_short text,
  page text,
  note text,
  updated_at timestamptz not null default now(),
  synced_at timestamptz not null default now()
);

alter table mahki_lexicon add column if not exists synced_at timestamptz not null default now();
create index if not exists mahki_lexicon_synced_idx on mahki_lexicon (synced_at);

create index if not exists mahki_lexicon_word_trgm
  on mahki_lexicon using gin (word_norm gin_trgm_ops);

create index if not exists mahki_lexicon_meaning_trgm
  on mahki_lexicon using gin (mahki_norm(meaning) gin_trgm_ops);

create index if not exists mahki_lexicon_origin_idx on mahki_lexicon (origin);
create index if not exists mahki_lexicon_region_idx on mahki_lexicon (region);

-- مقفول تمامًا: لا قراءة ولا كتابة إلا بمفتاح الخدمة من داخل الدالة.
alter table mahki_lexicon enable row level security;
revoke all on table mahki_lexicon from anon, authenticated;

-- استرجاع المرشّحين: مطابقة اللفظ أولًا، ثم المعنى.
create or replace function mahki_search_lexicon(p_query text, p_limit int default 8)
returns setof mahki_lexicon
language sql
stable
as $$
  with q as (select mahki_norm(p_query) as t)
  select l.*
  from mahki_lexicon l, q
  where q.t <> ''
    and (
      l.word_norm like '%' || q.t || '%'
      or l.word_norm % q.t
      or mahki_norm(l.meaning) like '%' || q.t || '%'
    )
  order by
    case when l.word_norm = q.t then 0
         when l.word_norm like q.t || '%' then 1
         when l.word_norm like '%' || q.t || '%' then 2
         else 3 end,
    similarity(l.word_norm, q.t) desc,
    length(l.word) asc
  limit greatest(1, least(coalesce(p_limit, 8), 20));
$$;

-- صفوف لأصل معيّن أو منطقة معيّنة (لأسئلة «اذكر كلمات هندية»).
create or replace function mahki_list_lexicon(
  p_origin text default null,
  p_region text default null,
  p_limit int default 8
)
returns setof mahki_lexicon
language sql
stable
as $$
  select l.*
  from mahki_lexicon l
  where (p_origin is null or mahki_norm(l.origin) like '%' || mahki_norm(p_origin) || '%')
    and (p_region is null or mahki_norm(l.region) like '%' || mahki_norm(p_region) || '%')
  order by l.id
  limit greatest(1, least(coalesce(p_limit, 8), 20));
$$;

-- إحصاءات دقيقة من SQL بدل أن يعدّها النموذج.
create or replace function mahki_lexicon_stats()
returns jsonb
language sql
stable
as $$
  with e as (select * from mahki_lexicon),
  primary_lang as (
    select split_part(coalesce(origin, 'غير محدد'), ' - ', 1) as lang, count(*)::int as n
    from e group by 1
  ),
  exact_lang as (
    select coalesce(origin, 'غير محدد') as lang, count(*)::int as n
    from e group by 1
  ),
  regions as (select coalesce(region, 'غير محددة') as r, count(*)::int as n from e group by 1),
  types as (select coalesce(type, 'غير محدد') as ty, count(*)::int as n from e group by 1)
  select jsonb_build_object(
    'total', (select count(*) from e),
    'by_language', (
      select jsonb_agg(jsonb_build_object(
        'lang', p.lang, 'alone', coalesce(x.n, 0), 'with_mixed', p.n
      ) order by p.n desc)
      from primary_lang p left join exact_lang x on x.lang = p.lang
    ),
    'regions', (select jsonb_agg(jsonb_build_object('name', r, 'count', n) order by n desc) from regions),
    'types', (select jsonb_agg(jsonb_build_object('name', ty, 'count', n) order by n desc) from types)
  );
$$;

revoke all on function mahki_search_lexicon(text, int) from anon, authenticated;
revoke all on function mahki_list_lexicon(text, text, int) from anon, authenticated;
revoke all on function mahki_lexicon_stats() from anon, authenticated;
