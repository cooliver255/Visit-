import type { NextApiRequest, NextApiResponse } from 'next'
import crypto from 'crypto'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { sendBaleMessage, requestBaleContact, normalizeIranMobile } from '@/lib/bale'

/**
 * بله به این آدرس پیام می‌فرستد (باید یک‌بار با setWebhook ثبت شود).
 *
 * جریان دو مرحله‌ای (برای جلوگیری از جعل شماره‌ی شخص دیگر):
 * ۱. کاربر از سایت لینک شروع رو باز می‌کنه → بله پیام `/start <token>` می‌فرسته
 *    → ما chat_id رو روی Session ذخیره می‌کنیم و با یک دکمه از او می‌خوایم
 *    شماره‌ی واقعیِ اکانتش رو با «اشتراک‌گذاری شماره تماس» بفرسته (تایپی نیست،
 *    فقط خودِ صاحبِ اکانت می‌تونه بزنه).
 * ۲. کاربر دکمه رو می‌زنه → بله یک پیام از نوع contact می‌فرسته → تازه این‌جا
 *    کد ورود رو می‌سازیم و با همون شماره‌ی تأییدشده (نه شماره‌ای که شاید
 *    توی سایت تایپ کرده بود) ذخیره و ارسال می‌کنیم.
 *
 * ⚠️ همیشه 200 برمی‌گردانیم تا بله دوباره‌دوباره تلاش نکند؛ خطاها فقط لاگ می‌شوند.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(200).json({ ok: true })

  try {
    const message = req.body?.message
    const chatId = message?.chat?.id
    if (!chatId) return res.status(200).json({ ok: true })

    // ── مرحله‌ی ۲: کاربر شماره‌ی واقعی‌اش رو به اشتراک گذاشت ──
    if (message.contact) {
      // باید دقیقاً همون کسی باشه که داره با ربات چت می‌کنه، نه یه مخاطب دیگه
      // که از لیست مخاطبینش فوروارد کرده
      const sentBySelf =
        !message.contact.user_id || String(message.contact.user_id) === String(message.from?.id)
      if (!sentBySelf) {
        await sendBaleMessage(chatId, 'باید شماره‌ی خودت رو به اشتراک بذاری، نه شخص دیگه رو.')
        return res.status(200).json({ ok: true })
      }

      const mobile = normalizeIranMobile(message.contact.phone_number)
      if (!mobile) {
        await sendBaleMessage(chatId, 'این شماره رو نتونستیم تشخیص بدیم. دوباره از سایت تلاش کن.')
        return res.status(200).json({ ok: true })
      }

      // جدیدترین نشستی که برای همین chat_id باز شده و هنوز کدی نگرفته
      const { data: session, error } = await supabaseAdmin
        .from('login_sessions')
        .select('token, expires_at, otp_code')
        .eq('chat_id', String(chatId))
        .is('otp_code', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (error || !session) {
        await sendBaleMessage(chatId, 'نشستِ فعالی پیدا نشد. لطفاً دوباره از سایت شروع کن.', true)
        return res.status(200).json({ ok: true })
      }
      if (new Date(session.expires_at).getTime() < Date.now()) {
        await sendBaleMessage(chatId, 'این نشست منقضی شده. دوباره از سایت تلاش کن.', true)
        return res.status(200).json({ ok: true })
      }

      const otpCode = String(crypto.randomInt(10000, 99999))
      const { error: updateErr } = await supabaseAdmin
        .from('login_sessions')
        .update({ otp_code: otpCode, mobile }) // شماره‌ی تأییدشده جای شماره‌ی تایپی می‌شینه
        .eq('token', session.token)

      if (updateErr) {
        console.error('خطا در ذخیره‌ی کد OTP:', updateErr)
        return res.status(200).json({ ok: true })
      }

      await sendBaleMessage(
        chatId,
        `کد ورود شما به فروشگاه: ${otpCode}\nاین کد تا ۱۰ دقیقه معتبر است.`,
        true
      )
      return res.status(200).json({ ok: true })
    }

    // ── مرحله‌ی ۱: شروع ربات با توکن ──
    const text: string = message.text || ''
    if (!text.startsWith('/start')) return res.status(200).json({ ok: true })

    const token = text.trim().split(/\s+/)[1]
    if (!token) {
      await sendBaleMessage(chatId, 'برای ورود، لطفاً از سایت فروشگاه روی دکمه‌ی «دریافت کد از طریق بله» بزن.')
      return res.status(200).json({ ok: true })
    }

    const { data: session, error } = await supabaseAdmin
      .from('login_sessions')
      .select('token, expires_at')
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

    const { error: updateErr } = await supabaseAdmin
      .from('login_sessions')
      .update({ chat_id: String(chatId) })
      .eq('token', token)

    if (updateErr) {
      console.error('خطا در ذخیره‌ی chat_id:', updateErr)
      return res.status(200).json({ ok: true })
    }

    await requestBaleContact(
      chatId,
      'سلام! برای ورود، شماره‌ی خودت رو با دکمه‌ی پایین به اشتراک بذار تا کدِ ورود برات بیاد 👇'
    )
    return res.status(200).json({ ok: true })
  } catch (e) {
    console.error('خطا در پردازش Webhook بله:', e)
    return res.status(200).json({ ok: true })
  }
}
