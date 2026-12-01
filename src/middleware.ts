import { NextRequest, NextResponse } from 'next/server'

/**
 * جلوی همه‌ی صفحات رو می‌گیره؛ اگه کوکی Session نباشه، می‌فرسته به /login.
 * (بررسی کامل امضا این‌جا انجام نمی‌شه چون Middleware روی Edge Runtime
 * اجرا می‌شه و به crypto کامل Node دسترسی نداره؛ بررسی کامل در
 * /api/auth/me و در خود API Route های مهم مثل checkout انجام می‌شه.)
 */
const PUBLIC_PATHS = ['/login']

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  const isPublic =
    PUBLIC_PATHS.includes(pathname) ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/_next') ||
    pathname === '/favicon.ico'

  if (isPublic) return NextResponse.next()

  const hasSession = Boolean(req.cookies.get('visit_session')?.value)
  if (!hasSession) {
    const url = req.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
