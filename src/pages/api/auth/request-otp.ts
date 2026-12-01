import type { NextApiRequest, NextApiResponse } from 'next'
import crypto from 'crypto'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { buildBaleStartLink } from '@/lib/bale'

/**
 * Body: { mobile: string }
 * یک Session موقت می‌سازد و لینکِ شروعِ بات بله را برمی‌گرداند.
 * کد OTP هنوز ساخته نمی‌شود — این کار را Webhook بله (bale-webhook.ts) انجام
 * می‌دهد، وقتی کاربر واقعاً روی «شروع» در بله کلیک کرد.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const mobile = String(req.body?.mobile || '').trim()
  if (!/^09\d{9}$/.test(mobile)) {
    return res.status(400).json({ error: 'شماره موبایل معتبر نیست (باید با 09 شروع شود و ۱۱ رقم باشد)' })
  }

  const token = crypto.randomUUID()
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString() // ۱۰ دقیقه

  const { error } = await supabaseAdmin.from('login_sessions').insert({
    token,
    mobile,
    verified: false,
    expires_at: expiresAt,
  })
  if (error) return res.status(500).json({ error: 'خطا در ساخت نشست ورود' })

  return res.status(200).json({ token, baleUrl: buildBaleStartLink(token) })
}
