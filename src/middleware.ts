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

// ⚠️ (۱۴۰۴/۰۹/۲۷) حالت «تعمیر/نگهداری»: با ست کردن متغیر محیطی
// MAINTENANCE_MODE=true در Vercel (Settings → Environment Variables) و
// Redeploy، کل سایت (شامل API) برای همه با همین پیام بسته می‌شه — بدون نیاز
// به هیچ تغییر کدی. برای باز کردن دوباره، همون متغیر رو حذف کن یا false کن.
function maintenancePage() {
  return new NextResponse(
    `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>سایت در دسترس نیست — Blinket</title>
<style>
  :root { color-scheme: light dark; }
  body {
    margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
    font-family: Tahoma, 'Segoe UI', sans-serif; background: #fdf3ec; color: #2b2b2b;
    text-align: center; padding: 24px; box-sizing: border-box;
  }
  .box { max-width: 420px; }
  .emoji { font-size: 48px; margin-bottom: 16px; }
  h1 { font-size: 22px; margin: 0 0 12px; }
  p { font-size: 15px; color: #6b6b6b; line-height: 1.8; margin: 0; }
  @media (prefers-color-scheme: dark) {
    body { background: #1b1b1b; color: #f2f2f2; }
    p { color: #aaaaaa; }
  }
</style>
</head>
<body>
  <div class="box">
    <div class="emoji">🛠️</div>
    <h1>سایت Blinket موقتاً در دسترس نیست</h1>
    <p>در حال انجام یک به‌روزرسانی مهم هستیم. لطفاً چند دقیقه‌ی دیگر دوباره تلاش کنید.</p>
  </div>
</body>
</html>`,
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '120' } }
  )
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  if (process.env.MAINTENANCE_MODE === 'true') {
    return maintenancePage()
  }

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
