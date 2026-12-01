import { createClient } from '@supabase/supabase-js'

/**
 * کلاینت Supabase با دسترسی کامل (service_role).
 *
 * ⚠️ این فایل فقط باید از داخل API Routes (سمت سرور Next.js) ایمپورت شود،
 * هرگز از کامپوننت‌های React (سمت مرورگر) — درست مثل الگوی erpClient.ts.
 * SUPABASE_SERVICE_ROLE_KEY هرگز نباید به مرورگر برسد.
 */
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

export const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false },
})
