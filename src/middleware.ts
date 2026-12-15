import { NextRequest, NextResponse } from 'next/server'

/**
 * جلوی همه‌ی صفحات رو می‌گیره؛ اگه کوکی Session نباشه، می‌فرسته به /login.
 * (بررسی کامل امضا این‌جا انجام نمی‌شه چون Middleware روی Edge Runtime
 * اجرا می‌شه و به crypto کامل Node دسترسی نداره؛ بررسی کامل در
 * /api/auth/me و در خود API Route های مهم مثل checkout انجام می‌شه.)
 */
const PUBLIC_PATHS = ['/login']
// فایل‌های استاتیکِ پوشه‌ی public (عکس‌ها، آیکون‌ها و...) — این‌ها نباید پشت لاگین قفل بشن،
// وگرنه دقیقاً توی خودِ صفحه‌ی ورود (که هنوز کوکی نداری) شکسته نشون داده می‌شن.
const STATIC_FILE_RE = /\.(png|jpe?g|gif|svg|ico|webp|avif|css|js|map|woff2?|ttf)$/i

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  const isPublic =
    PUBLIC_PATHS.includes(pathname) ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/_next') ||
    STATIC_FILE_RE.test(pathname)

  const hasSession = Boolean(req.cookies.get('visit_session')?.value)

  // ✅ (۱۴۰۴/۰۹/۲۶) رفع باگ «شورتکات همیشه می‌بره صفحه‌ی ثبت‌نام»: قبلاً اگه
  // آدرس دقیقاً /login بود (مثلاً یک شورتکاتِ گوشی که دقیقاً همون لحظه‌ای
  // ساخته شده که نوار آدرس هنوز /login نشون می‌داد)، بدون هیچ چکی رندر
  // می‌شد — حتی اگه کاربر از قبل کوکیِ معتبر داشت. حالا اگه کاربر از قبل
  // لاگینه و مستقیم سراغ /login بره، می‌فرستیمش به صفحه‌ی اصلی.
  if (pathname === '/login' && hasSession) {
    const url = req.nextUrl.clone()
    url.pathname = '/'
    return NextResponse.redirect(url)
  }

  if (isPublic) return NextResponse.next()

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
