import type { NextApiRequest, NextApiResponse } from 'next'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { buildSetSessionCookie } from '@/lib/session'

/**
 * Body: { token, code }
 * اگر کد درست باشد: اگر این موبایل قبلاً در جدول customers ثبت شده
 * («باشگاه مشتریان»)، همین‌جا Session می‌سازیم و کاربر وارد می‌شود.
 * اگر مشتری جدید است، isNewCustomer=true برمی‌گردد تا صفحه‌ی لاگین نام و
 * نام‌خانوادگی را هم بپرسد (برای complete-signup).
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const token = String(req.body?.token || '')
  const code = String(req.body?.code || '').trim()
  if (!token || !code) return res.status(400).json({ error: 'اطلاعات ناقص است' })

  const { data: session, error } = await supabaseAdmin
    .from('login_sessions')
    .select('token, mobile, otp_code, expires_at')
    .eq('token', token)
    .maybeSingle()

  if (error || !session) return res.status(400).json({ error: 'نشست ورود پیدا نشد، دوباره تلاش کن' })
  if (new Date(session.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'این نشست منقضی شده، دوباره تلاش کن' })
  }
  if (!session.otp_code) {
    return res.status(400).json({ error: 'هنوز کدی دریافت نشده — اول از بله دکمه‌ی شروع را بزن' })
  }
  if (session.otp_code !== code) {
    return res.status(400).json({ error: 'کد وارد شده اشتباه است' })
  }

  await supabaseAdmin.from('login_sessions').update({ verified: true }).eq('token', token)

  const { data: customer } = await supabaseAdmin
    .from('customers')
    .select('mobile, first_name, last_name')
    .eq('mobile', session.mobile)
    .maybeSingle()

  if (customer) {
    res.setHeader('Set-Cookie', buildSetSessionCookie({
      mobile: customer.mobile,
      firstName: customer.first_name,
      lastName: customer.last_name,
    }))
    return res.status(200).json({ ok: true, isNewCustomer: false })
  }

  return res.status(200).json({ ok: true, isNewCustomer: true, mobile: session.mobile })
}
