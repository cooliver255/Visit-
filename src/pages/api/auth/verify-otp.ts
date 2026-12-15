import type { NextApiRequest, NextApiResponse } from 'next'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { buildSetSessionCookie } from '@/lib/session'

/**
 * Body: { token }
 * دیگر کدی وجود ندارد — این endpoint را صفحه‌ی لاگین هر چند ثانیه یک‌بار
 * poll می‌کند (بعد از این‌که کاربر دکمه‌ی «ورود با بله» را زد) تا ببیند آیا
 * کاربر توی بله شماره‌اش را به اشتراک گذاشته یا نه (bale-webhook.ts همان‌جا
 * mobile را روی Session ذخیره می‌کند).
 *
 * پاسخ‌ها:
 *   202 { pending: true }  → هنوز شماره‌اش را توی بله به اشتراک نگذاشته، صفحه‌ی لاگین باید دوباره تلاش کند
 *   400 { error }          → نشست پیدا نشد یا منقضی شده
 *   200 { ok, isNewCustomer, ... } → شماره تأیید شد؛ اگر مشتری قبلی بود، همین‌جا وارد می‌شود
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const token = String(req.body?.token || '')
  if (!token) return res.status(400).json({ error: 'اطلاعات ناقص است' })

  const { data: session, error } = await supabaseAdmin
    .from('login_sessions')
    .select('token, mobile, expires_at')
    .eq('token', token)
    .maybeSingle()

  if (error || !session) return res.status(400).json({ error: 'نشست ورود پیدا نشد، دوباره تلاش کن' })
  if (new Date(session.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'این نشست منقضی شده، دوباره تلاش کن' })
  }
  if (!session.mobile) {
    // هنوز توی بله روی «اشتراک‌گذاری شماره تماس» نزده — خطا نیست، فقط باید صبر کرد
    return res.status(202).json({ pending: true })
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
