import crypto from 'crypto'

/**
 * مدیریت Session کاربر با یک کوکیِ امضاشده (HMAC) — بدون نیاز به کتابخانه‌ی
 * اضافه (jose حذف شده بود، دوباره اضافه‌اش نمی‌کنیم). امضا با SESSION_SECRET
 * انجام می‌شود؛ این مقدار را در .env.local بگذار (یک رشته‌ی تصادفیِ بلند).
 */

export const SESSION_COOKIE_NAME = 'visit_session'
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 180 // ۱۸۰ روز

export type SessionPayload = {
  mobile: string
  firstName: string
  lastName: string
}

function secret(): string {
  const s = process.env.SESSION_SECRET
  if (!s) throw new Error('SESSION_SECRET در Environment Variables تنظیم نشده است')
  return s
}

function sign(data: string): string {
  return crypto.createHmac('sha256', secret()).update(data).digest('hex')
}

export function createSessionCookieValue(payload: SessionPayload): string {
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  return `${b64}.${sign(b64)}`
}

export function parseSessionCookieValue(value: string | undefined | null): SessionPayload | null {
  if (!value) return null
  const dot = value.lastIndexOf('.')
  if (dot < 0) return null
  const b64 = value.slice(0, dot)
  const sig = value.slice(dot + 1)
  let expected: string
  try {
    expected = sign(b64)
  } catch {
    return null
  }
  if (sig.length !== expected.length) return null
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null
  try {
    return JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'))
  } catch {
    return null
  }
}

/** کوکی خام (هدر Cookie) درخواست را می‌گیرد و اگر Session معتبر بود، آن را برمی‌گرداند */
export function getSessionFromCookieHeader(cookieHeader: string | undefined): SessionPayload | null {
  if (!cookieHeader) return null
  const match = cookieHeader
    .split(';')
    .map(p => p.trim())
    .find(p => p.startsWith(`${SESSION_COOKIE_NAME}=`))
  if (!match) return null
  const raw = decodeURIComponent(match.slice(SESSION_COOKIE_NAME.length + 1))
  return parseSessionCookieValue(raw)
}

export function buildSetSessionCookie(payload: SessionPayload): string {
  const value = encodeURIComponent(createSessionCookieValue(payload))
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `${SESSION_COOKIE_NAME}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}${secure}`
}

export function buildClearSessionCookie(): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
}
