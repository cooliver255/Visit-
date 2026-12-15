import type { NextApiRequest, NextApiResponse } from 'next'
import crypto from 'crypto'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { buildBaleStartLink } from '@/lib/bale'

/**
 * دیگر از کاربر توی سایت شماره‌ای پرسیده نمی‌شود (فیلد شماره موبایل از صفحه‌ی
 * لاگین حذف شده) — فقط یک Session موقت می‌سازیم و لینکِ شروعِ بات بله را
 * برمی‌گردانیم. شماره‌ی واقعی و کد OTP هر دو فقط وقتی ساخته می‌شوند که کاربر
 * واقعاً توی بله روی «اشتراک‌گذاری شماره تماس» بزند (bale-webhook.ts) — یعنی
 * شماره‌ی تایپی اصلاً وجود ندارد که جعل شود.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const token = crypto.randomUUID()
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString() // ۱۰ دقیقه

  const { error } = await supabaseAdmin.from('login_sessions').insert({
    token,
    mobile: '', // تا وقتی کاربر توی بله شماره‌ی واقعی‌اش رو به اشتراک بذاره خالیه
    verified: false,
    expires_at: expiresAt,
  })
  if (error) return res.status(500).json({ error: 'خطا در ساخت نشست ورود' })

  return res.status(200).json({ token, baleUrl: buildBaleStartLink(token) })
}
