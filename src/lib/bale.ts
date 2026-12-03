/**
 * کلاینت سادهٔ API بات بله (ساختارش مثل تلگرام است).
 * مستندات: https://docs.bale.ai
 */

function apiBase(): string {
  const token = process.env.BALE_BOT_TOKEN
  if (!token) throw new Error('BALE_BOT_TOKEN در Environment Variables تنظیم نشده است')
  return `https://tapi.bale.ai/bot${token}`
}

export function baleBotUsername(): string {
  return process.env.BALE_BOT_USERNAME || ''
}

/** لینکی که با باز شدنش در اپ بله، بات را با پارامتر start استارت می‌زند */
export function buildBaleStartLink(startToken: string): string {
  return `https://ble.ir/${baleBotUsername()}?start=${startToken}`
}

export async function sendBaleMessage(chatId: string | number, text: string, removeKeyboard = false) {
  const res = await fetch(`${apiBase()}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      ...(removeKeyboard ? { reply_markup: { remove_keyboard: true } } : {}),
    }),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.ok) {
    throw new Error(`ارسال پیام بله ناموفق بود: ${JSON.stringify(data)}`)
  }
  return data
}

/**
 * به‌جای اعتماد به شماره‌ای که کاربر توی سایت تایپ می‌کنه، از خودِ بله
 * می‌خوایم شماره‌ی واقعیِ همون اکانت رو بده — با دکمه‌ی اشتراک‌گذاری شماره
 * تماس (این دکمه رو فقط خودِ صاحبِ اکانت می‌تونه بزنه، چیزی نیست که بشه
 * برای شماره‌ی شخص دیگه جعل کرد).
 */
export async function requestBaleContact(chatId: string | number, text: string) {
  const res = await fetch(`${apiBase()}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      reply_markup: {
        keyboard: [[{ text: '📱 اشتراک‌گذاری شماره تماس', request_contact: true }]],
        resize_keyboard: true,
        one_time_keyboard: true,
      },
    }),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.ok) {
    throw new Error(`درخواست شماره تماس ناموفق بود: ${JSON.stringify(data)}`)
  }
  return data
}

/** شماره‌ی خروجیِ بله رو به فرمت ایرانیِ 09xxxxxxxxx یکدست می‌کند */
export function normalizeIranMobile(raw: string): string | null {
  let n = String(raw || '').replace(/[^\d+]/g, '')
  if (n.startsWith('+98')) n = '0' + n.slice(3)
  else if (n.startsWith('0098')) n = '0' + n.slice(4)
  else if (n.startsWith('98') && n.length === 12) n = '0' + n.slice(2)
  else if (n.startsWith('9') && n.length === 10) n = '0' + n
  return /^09\d{9}$/.test(n) ? n : null
}
