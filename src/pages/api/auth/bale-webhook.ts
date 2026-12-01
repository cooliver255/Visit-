import type { NextApiRequest, NextApiResponse } from 'next'
import crypto from 'crypto'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { sendBaleMessage } from '@/lib/bale'

/**
 * بله به این آدرس پیام می‌فرستد (باید یک‌بار با setWebhook ثبت شود —
 * توضیحش در فایل راهنما هست). وقتی کاربر از سایت وارد بله می‌شود و دکمه‌ی
 * «شروع» را می‌زند، بله پیام `/start <token>` را به این‌جا می‌فرستد؛ ما کد
 * ورود را می‌سازیم و همان‌جا در بله برایش می‌فرستیم.
 *
 * ⚠️ همیشه 200 برمی‌گردانیم تا بله دوباره‌دوباره تلاش نکند؛ خطاها فقط لاگ می‌شوند.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(200).json({ ok: true })

  try {
    const update = req.body
    const message = update?.message
    const text: string = message?.text || ''
    const chatId = message?.chat?.id
    if (!chatId || !text.startsWith('/start')) {
      return res.status(200).json({ ok: true })
    }

    const parts = text.trim().split(/\s+/)
    const token = parts[1]
    if (!token) {
      await sendBaleMessage(chatId, 'برای ورود، لطفاً از سایت فروشگاه روی دکمه‌ی «دریافت کد از طریق بله» بزن.')
      return res.status(200).json({ ok: true })
    }

    const { data: session, error } = await supabaseAdmin
      .from('login_sessions')
      .select('token, expires_at, verified')
      .eq('token', token)
      .maybeSingle()

    if (error || !session) {
      await sendBaleMessage(chatId, 'این لینک معتبر نیست. دوباره از سایت تلاش کن.')
      return res.status(200).json({ ok: true })
    }
    if (new Date(session.expires_at).getTime() < Date.now()) {
      await sendBaleMessage(chatId, 'این لینک منقضی شده. دوباره از سایت تلاش کن.')
      return res.status(200).json({ ok: true })
    }

    const otpCode = String(crypto.randomInt(10000, 99999))

    const { error: updateErr } = await supabaseAdmin
      .from('login_sessions')
      .update({ otp_code: otpCode, chat_id: String(chatId) })
      .eq('token', token)

    if (updateErr) {
      console.error('خطا در ذخیره‌ی کد OTP:', updateErr)
      return res.status(200).json({ ok: true })
    }

    await sendBaleMessage(chatId, `کد ورود شما به فروشگاه: ${otpCode}\nاین کد تا ۱۰ دقیقه معتبر است.`)
    return res.status(200).json({ ok: true })
  } catch (e) {
    console.error('خطا در پردازش Webhook بله:', e)
    return res.status(200).json({ ok: true })
  }
}
