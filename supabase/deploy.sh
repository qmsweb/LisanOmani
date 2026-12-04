#!/usr/bin/env bash
# نشر دالة المساعد إلى مشروع Supabase (روافد).
# يتطلب: supabase CLI، وSUPABASE_ACCESS_TOKEN في البيئة.
set -euo pipefail

PROJECT_REF="veydmfljebzqwrolvuhe"

if [[ -z "${SUPABASE_ACCESS_TOKEN:-}" ]]; then
  echo "ضع SUPABASE_ACCESS_TOKEN أولًا (رمز وصول شخصي من supabase.com/dashboard/account/tokens)" >&2
  exit 1
fi

supabase link --project-ref "$PROJECT_REF"
supabase functions deploy mahki-chat --no-verify-jwt
echo "تم النشر. تأكد من وجود السر DEEPSEEK_API_KEY:"
echo "  supabase secrets list --project-ref $PROJECT_REF"
