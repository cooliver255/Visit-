import type { NextApiRequest, NextApiResponse } from 'next'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { buildSetSessionCookie } from '@/lib/session'
import { addCustomer } from '@/lib/erpClient'

/**
 * Body: { token, firstName, lastName }
 * فقط برای مشتریان جدید، بعد از verify-otp موفق صدا زده می‌شود.
 * مشتری را هم در جدول customers (محلی) و هم (اگر ERP وصل باشد) در
 * «باشگاه مشتریان» سبزافزار (AddCustomer) ثبت می‌کند.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const token = String(req.body?.token || '')
  const firstName = String(req.body?.firstName || '').trim()
  const lastName = String(req.body?.lastName || '').trim()
  if (!token || !firstName || !lastName) {
    return res.status(400).json({ error: 'نام و نام‌خانوادگی الزامی است' })
  }

  const { data: session, error } = await supabaseAdmin
    .from('login_sessions')
    .select('mobile, verified, expires_at')
    .eq('token', token)
    .maybeSingle()

  if (error || !session || !session.verified) {
    return res.status(400).json({ error: 'نشست ورود معتبر نیست، از اول تلاش کن' })
  }
  if (new Date(session.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'این نشست منقضی شده، دوباره تلاش کن' })
  }

  const { error: insertErr } = await supabaseAdmin.from('customers').insert({
    mobile: session.mobile,
    first_name: firstName,
    last_name: lastName,
  })
  if (insertErr) return res.status(500).json({ error: 'خطا در ثبت مشتری' })

  // ثبت در «باشگاه مشتریان» سبزافزار — تا وصل‌نشدن ERP این مرحله فقط لاگ می‌شود،
  // ولی مانع ورود کاربر به سایت نمی‌شود.
  // ✅ شناسه‌ی برگشتی (Id) همین‌جا در erp_person_id ذخیره می‌شود تا هنگام
  // اولین خرید (checkout.ts) دیگر نیازی به صدا زدن دوباره‌ی AddCustomer نباشد.
  try {
    const { Id } = await addCustomer({ firstName, lastName, mobileNo: session.mobile, isMale: true })
    try {
      await supabaseAdmin.from('customers').update({ erp_person_id: Id }).eq('mobile', session.mobile)
    } catch (e2) {
      // ستون erp_person_id شاید هنوز اضافه نشده — اشکالی ندارد، checkout.ts
      // خودش دوباره تلاش می‌کند
      console.error('ذخیره‌ی erp_person_id در Supabase ناموفق بود:', e2)
    }
  } catch (e) {
    console.error('خطا در ثبت مشتری در ERP (باشگاه مشتریان):', e)
  }

  res.setHeader('Set-Cookie', buildSetSessionCookie({ mobile: session.mobile, firstName, lastName }))
  return res.status(200).json({ ok: true })
}
