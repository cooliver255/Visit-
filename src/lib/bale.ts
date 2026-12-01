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

export async function sendBaleMessage(chatId: string | number, text: string) {
  const res = await fetch(`${apiBase()}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.ok) {
    throw new Error(`ارسال پیام بله ناموفق بود: ${JSON.stringify(data)}`)
  }
  return data
}
