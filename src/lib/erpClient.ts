/**
 * کلاینت سرور-محور برای اتصال به API سبزافزار آریا (LinkMyEshopService)
 *
 * ⚠️ این فایل فقط باید از داخل API Routes (سمت سرور Next.js) ایمپورت بشه،
 * هرگز از کامپوننت‌های React (سمت مرورگر) — چون یوزرنیم/پسورد سرویس اینجا استفاده می‌شه.
 *
 * ⚠️ وضعیت فعلی: این فایل بر اساس مستندات دریافتی نوشته شده، اما هنوز با
 * سرور واقعی تست نشده — چون آدرس سرور (ERP_BASE_URL) و اعتبار (ERP_USERNAME/
 * ERP_PASSWORD) واقعی هنوز از تیم دیتابیس دریافت نشده. مقادیر از Environment
 * Variables خونده می‌شن، هیچ مقداری اینجا Hardcode نشده.
 *
 * نکات باز (باید با تیم دیتابیس تأیید بشه):
 *   - ساختار دقیق پاسخ /TOKEN (فیلد access_token؟ expires_in؟) — طبق استاندارد
 *     OAuth2 Password Grant فرض شده، ولی تأیید نشده.
 *   - متد linkJSONEShopItemListQtyCheck در مستندات «GET» ذکر شده ولی پارامتر
 *     items را می‌گوید «از طریق Body» — این با استاندارد HTTP (GET بدون Body)
 *     ناسازگاره. فعلاً به‌صورت POST پیاده‌سازی شده تا Body قابل‌ارسال باشه؛
 *     باید با تیم تأیید بشه کدام درسته.
 *
 * ✅ حل‌شده: برای ثبت سفارش از AddHistFactor استفاده می‌شود (تأیید تیم دیتابیس)،
 *    نه AddFactor.
 */

type TokenCache = { accessToken: string; expiresAt: number } | null

let tokenCache: TokenCache = null

/**
 * ✅ تأیید شد: سرویس سبزافزار برای AddHistFactor، تاریخ را به صورت
 * شمسی (مثل "1405/04/01") می‌خواهد، نه میلادی. توابع زیر یک تاریخ
 * میلادی را به شمسی تبدیل می‌کنند (پیاده‌سازی الگوریتم استاندارد
 * تقویم جلالی — بدون وابستگی به کتابخانه‌ی بیرونی).
 */
function div(a: number, b: number): number {
  return ~~(a / b)
}
function mod(a: number, b: number): number {
  return a - ~~(a / b) * b
}
function g2d(gy: number, gm: number, gd: number): number {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd - 34840408
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752
  return d
}
function jalCal(jy: number): { leap: number; gy: number; march: number } {
  const breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178]
  const gy = jy + 621
  let leapJ = -14
  let jp = breaks[0]
  let jump = 0
  for (let i = 1; i < breaks.length; i += 1) {
    const jm = breaks[i]
    jump = jm - jp
    if (jy < jm) break
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4)
    jp = jm
  }
  let n = jy - jp
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4)
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150
  const march = 20 + leapJ - leapG
  if (jump - n < 6) n = n - jump + div(jump, 33) * 33
  let leap = mod(mod(n + 1, 33) - 1, 4)
  if (leap === -1) leap = 4
  return { leap, gy, march }
}
function d2j(jdn: number): { jy: number; jm: number; jd: number } {
  // سال میلادیِ تقریبی را از روی jdn به دست می‌آوریم (برای شروع جست‌وجوی سال شمسی)
  const approxGy = Math.floor((jdn - 1721426) / 365.2425) + 1
  let jy = approxGy - 621
  let r = jalCal(jy)
  let jdn1f = g2d(r.gy, 3, r.march)
  if (jdn < jdn1f) {
    jy -= 1
    r = jalCal(jy)
    jdn1f = g2d(r.gy, 3, r.march)
  }
  let k = jdn - jdn1f
  let jm: number, jd: number
  if (k <= 185) {
    jm = 1 + div(k, 31)
    jd = mod(k, 31) + 1
  } else {
    k -= 186
    jm = 7 + div(k, 30)
    jd = mod(k, 30) + 1
  }
  return { jy, jm, jd }
}
/** تبدیل یک تاریخ میلادی (gy, gm, gd) به رشته‌ی شمسی "YYYY/MM/DD" برای ارسال به سبزافزار */
export function toShamsiDateString(date: Date = new Date()): string {
  const { jy, jm, jd } = d2j(g2d(date.getFullYear(), date.getMonth() + 1, date.getDate()))
  const p = (n: number) => String(n).padStart(2, '0')
  return `${jy}/${p(jm)}/${p(jd)}`
}

function requireEnv(name: string): string {
  const v = process.env[name]
  if (!v) {
    throw new Error(
      `متغیر محیطی ${name} تنظیم نشده. آدرس/اعتبار واقعی API سبزافزار آریا را در .env.local قرار دهید.`
    )
  }
  return v
}

function baseUrl() {
  // باید چیزی شبیه https://erp.example.com باشه — بدون اسلش انتهایی
  return requireEnv('ERP_BASE_URL').replace(/\/+$/, '')
}

/** گرفتن توکن معتبر — از کش استفاده می‌کند مگر این‌که منقضی شده باشد */
async function getToken(forceRefresh = false): Promise<string> {
  const now = Date.now()
  if (!forceRefresh && tokenCache && tokenCache.expiresAt > now + 10_000) {
    return tokenCache.accessToken
  }

  const username = requireEnv('ERP_USERNAME')
  const password = requireEnv('ERP_PASSWORD')

  const res = await fetch(`${baseUrl()}/TOKEN`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'password', username, password }).toString(),
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`دریافت توکن از سرویس سبزافزار ناموفق بود (${res.status}): ${text}`)
  }

  const data = await res.json()
  // فرض استاندارد OAuth2 — در صورت نیاز با پاسخ واقعی سرور تطبیق داده شود
  const accessToken: string | undefined = data.access_token ?? data.accessToken ?? data.token
  const expiresInSec: number = Number(data.expires_in ?? data.expiresIn ?? 3600)

  if (!accessToken) {
    throw new Error('پاسخ /TOKEN فاقد فیلد access_token بود — ساختار واقعی پاسخ را با تیم دیتابیس تأیید کنید.')
  }

  tokenCache = { accessToken, expiresAt: now + expiresInSec * 1000 }
  return accessToken
}

/**
 * برخی متدهای این سرویس (ASP.NET + Newtonsoft.Json با PreserveReferencesHandling)
 * به‌جای یک آرایه‌ی خام، آبجکتی مثل { "$id": "2", "$values": [...] } برمی‌گردانند.
 * این تابع هر دو حالت را به یک آرایه‌ی ساده تبدیل می‌کند.
 */
function unwrapValues<T>(data: any): T[] {
  if (Array.isArray(data)) return data
  if (data && Array.isArray(data.$values)) return data.$values
  return []
}

/** یک درخواست احراز-هویت‌شده به API سبزافزار — در صورت 401، یک‌بار توکن را تازه می‌کند و دوباره تلاش می‌کند */
async function erpFetch(path: string, init: RequestInit = {}, retry = true): Promise<Response> {
  const token = await getToken()
  const res = await fetch(`${baseUrl()}${path}`, {
    ...init,
    headers: {
      ...(init.headers || {}),
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })
  if (res.status === 401 && retry) {
    await getToken(true) // توکن احتمالاً منقضی شده — دوباره بگیر
    return erpFetch(path, init, false)
  }
  return res
}

// ── Types (بر اساس فیلدهای مستند‌شده) ──

export type ErpGood = {
  GoodId: number
  GoodCode: string
  GoodName: string
  GoodGroupCode: string
  GoodGroupName: string
  UnitName: string
  NoEntryInv: number
  Quantity: number
  SellPrice: number
  DiscountPercent: number
}

export type ErpStockCheckItem = { BarCode: string; NoEntryInv: number; Quantity: number }

export type ErpCustomerInput = {
  firstName: string
  lastName: string
  mobileNo: string
  email?: string
  introducerMobileNo?: string
  isMale: boolean
  nationalCode?: string
  // ⚠️ در نمونه‌ی تست حژبر یک پارامتر دیگر هم به اسم "activision" دیده شد
  // (با مقدار null) — نام/معنای دقیقش هنوز نامشخص است. فعلاً اختیاری است و
  // اگر مقداری ندهیم اصلاً در URL فرستاده نمی‌شود (دقیقاً مثل nationalCode).
  // باید با حژبر تأیید شود این فیلد اصلاً لازم است یا نه، و چه مقداری باید بگیرد.
  activision?: string
}

export type ErpFactorDetail = {
  // ⚠️ GoodId عمداً اختیاری/حذف‌شده از درخواست واقعی به ERP است: نمونه‌ی
  // موفق Postman حژبر برای AddHistFactor اصلاً فیلد GoodId را توی آیتم‌ها
  // نمی‌فرستد (فقط GoodCode). نگه‌داشتنش توی تایپ باعث شکستن جاهای دیگر
  // کد نمی‌شود، ولی موقع ساخت payload واقعی نباید ست شود.
  GoodId?: number
  GoodCode: string
  Quantity: number
  UnitPrice: number
  DiscountPercent?: number
  VATPercent?: number
  TollPercent?: number
  Comment?: string
}

export type ErpFactorInput = {
  DocNo: string
  PersonId?: number
  IssueDate: string
  IssueTime: string
  Comment?: string
  TotalPrice: number
  DiscountAmount?: number
  UserDiscount?: number
  VAT?: number
  Toll?: number
  CreditCardAmount?: number
  PayAmount?: number
  IssueDateTime: string
  // 🧪 (۱۴۰۴/۰۹/۲۷) تست: طبق پیام حژبر، احتمالاً AddHistFactor با شماره
  // موبایل هم می‌تونه مشتری رو پیدا کنه (وقتی PersonId نداریم)
  MobileNo?: string
  // ⚠️ DeliveryType عمداً اختیاری شده: نمونه‌ی موفق Postman حژبر برای
  // AddHistFactor اصلاً این فیلد را ندارد. فرستادنش (حتی 0 یا 1) باعث شد
  // سرور موقع deserialize کل بدنه خطای عمومی 400 بدهد. تا وقتی حژبر تأیید
  // نکرده این فیلد اصلاً وجود داره یا اسمش چیز دیگه‌ایه، نباید فرستاده بشه.
  DeliveryType?: 0 | 1
  // ✅ تأیید شد با نمونه‌ی واقعی موفق: نام فیلد "histFactorDocDetails" است،
  // نه "factorTransDetails" (که قبلاً حدس زده بودیم و باعث خطا می‌شد).
  histFactorDocDetails: ErpFactorDetail[]
}

// ── متدهای عمومی ──

/** گرفتن لیست کالاها (یا یک زیرمجموعه بر اساس بارکد) با موجودی/قیمت/تخفیف واقعی */
export async function getGoods(branchCode: string, barcodes: string[] = []): Promise<ErpGood[]> {
  const res = await erpFetch(
    `/api/linkJSONEShopItemQtyAndDiscount?branchCode=${encodeURIComponent(branchCode)}`,
    { method: 'POST', body: JSON.stringify(barcodes) }
  )
  if (!res.ok) throw new Error(`خطا در دریافت لیست کالاها (${res.status})`)
  return unwrapValues<ErpGood>(await res.json())
}

/** چک موجودی واقعی برای چند بارکد با تعداد درخواستی (قبل از ثبت سفارش) */
export async function checkStock(
  branchCode: string,
  items: { barcode: string; qty: number }[]
): Promise<ErpStockCheckItem[]> {
  const res = await erpFetch(
    `/api/linkJSONEShopItemListQtyCheck?branchCode=${encodeURIComponent(branchCode)}`,
    { method: 'POST', body: JSON.stringify(items) }
  )
  if (!res.ok) throw new Error(`خطا در بررسی موجودی (${res.status})`)
  return unwrapValues<ErpStockCheckItem>(await res.json())
}

/** ثبت مشتری جدید در دفتر مرکزی
 *
 * ✅ (۱۴۰۴/۰۹/۲۷) نام درستِ endpoint را حژبر رسماً تأیید کرد: LinkjsonEshopCustomerAdd
 * (قبلاً به‌اشتباه linkJSONEShopAddCustomer صدا زده می‌شد — به همین خاطر
 * برای مشتری‌های تکراری، ERP یک 404 واقعیِ «مسیر پیدا نشد» برمی‌گرداند که
 * اشتباهاً به «مشتری قبلاً ثبت شده» تعبیر می‌شد).
 * نام endpoint از متغیر محیطی ERP_ADD_CUSTOMER_PATH هم قابل بازنویسی است.
 */
export async function addCustomer(customer: ErpCustomerInput): Promise<{ Id: number }> {
  // ⚠️ محافظتی: اگه متغیر محیطی ERP_ADD_CUSTOMER_PATH بدون "/" اول ست شده
  // باشه (مثلاً "api/linkJSONEShopAddCustomer")، به ERP_BASE_URL می‌چسبد و
  // می‌شه چیزی مثل "...4217api/..." که اصلاً URL معتبر نیست و باعث خطای
  // "Failed to parse URL" می‌شه (نه خطای واقعی از سمت ERP). این خط همیشه
  // یک "/" اول رو تضمین می‌کنه، فارغ از این‌که متغیر محیطی چطور ست شده.
  const rawPath = process.env.ERP_ADD_CUSTOMER_PATH ?? '/api/LinkjsonEshopCustomerAdd'
  const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`
  const qs = new URLSearchParams(
    Object.entries(customer).reduce((acc, [k, v]) => {
      if (v !== undefined) acc[k] = String(v)
      return acc
    }, {} as Record<string, string>)
  )
  const res = await erpFetch(`${path}?${qs.toString()}`, { method: 'POST' })
  if (!res.ok) {
    let body: any = {}
    try { body = await res.json() } catch { try { body = await res.text() } catch { /* ignore */ } }
    console.error('addCustomer error body:', JSON.stringify(body))
    console.error('addCustomer path was:', path)
    const err: any = new Error(`خطا در ثبت مشتری (${res.status})`)
    err.body = body
    err.status = res.status
    throw err
  }

  // ✅ تأیید شد با نمونه‌ی واقعی حژبر (Postman، Status 200): بدنه‌ی پاسخ یک
  // عدد خام است (مثلاً فقط "1")، نه آبجکتی مثل { Id: ... }. res.json() روی
  // یک عدد خام هم موفق می‌شود، ولی حاصلش همان عدد است، نه آبجکت — یعنی
  // customerRes.Id همیشه undefined می‌شد، حتی وقتی ERP موفق جواب داده بود.
  // اینجا هر دو حالت (عدد خام یا آبجکت/رشته) را می‌پذیریم تا اگر بعداً شکل
  // پاسخ عوض شد هم کد نشکند.
  const raw = await res.text()
  let parsed: any
  try { parsed = JSON.parse(raw) } catch { parsed = raw }

  const idCandidate =
    typeof parsed === 'number' ? parsed
    : typeof parsed === 'string' ? Number(parsed)
    : (parsed?.Id ?? parsed?.id ?? parsed?.PersonId ?? parsed?.personId)

  const id = Number(idCandidate)
  if (!id || Number.isNaN(id)) {
    throw new Error(`ساختار پاسخ AddCustomer غیرمنتظره بود (نتوانستیم شناسه‌ی مشتری را بخوانیم): ${raw}`)
  }
  return { Id: id }
}

/** بررسیِ مشتریِ قبلاً ثبت‌شده و گرفتنِ PersonId واقعی‌اش با شماره موبایل.
 *
 * ✅ (۱۴۰۴/۰۹/۲۷) طبق پیام رسمی حژبر: endpoint مربوطه LinkjsonEshopCustomerGet
 * است. پارامترها/شکل پاسخش دقیقاً مثل AddCustomer تأیید نشده، پس با همون
 * فرض‌های منطقی (مثل خودِ AddCustomer: mobileNo به‌عنوان query param، و پاسخ
 * یا عدد خام یا آبجکت) پیاده شده — robust parsing دقیقاً مثل addCustomer.
 * اگه مشتری پیدا نشد (یا فرمت پاسخ فرق داشت)، null برمی‌گرداند (throw نمی‌کند)
 * تا checkout.ts بتواند با خیال راحت فال‌بک بزند.
 */
export async function getCustomerByMobile(mobileNo: string): Promise<{ Id: number } | null> {
  const rawPath = process.env.ERP_GET_CUSTOMER_PATH ?? '/api/LinkjsonEshopCustomerGet'
  const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`
  const qs = new URLSearchParams({ mobileNo })

  let res: Response
  try {
    res = await erpFetch(`${path}?${qs.toString()}`, { method: 'GET' })
  } catch (e) {
    console.error('getCustomerByMobile: خطا در اتصال', e)
    return null
  }

  if (!res.ok) {
    let body: any = {}
    try { body = await res.json() } catch { try { body = await res.text() } catch { /* ignore */ } }
    console.error('getCustomerByMobile error body:', JSON.stringify(body))
    console.error('getCustomerByMobile path was:', path)
    return null
  }

  const raw = await res.text()
  let parsed: any
  try { parsed = JSON.parse(raw) } catch { parsed = raw }

  const idCandidate =
    typeof parsed === 'number' ? parsed
    : typeof parsed === 'string' ? Number(parsed)
    : (parsed?.Id ?? parsed?.id ?? parsed?.PersonId ?? parsed?.personId)

  const id = Number(idCandidate)
  if (!id || Number.isNaN(id)) {
    console.error('getCustomerByMobile: ساختار پاسخ غیرمنتظره بود:', raw)
    return null
  }
  return { Id: id }
}

/** کمک‌تابع: وقتی پاسخ ERP ناموفق است، بدنه‌ی خطا را هم (نه فقط status) در پیام و لاگ می‌گذارد
 * تا به‌جای «خطا (400)» خشک، دقیقاً معلوم باشد ERP چرا رد کرده. */
async function throwErpError(res: Response, label: string): Promise<never> {
  let body: any = {}
  try { body = await res.json() } catch { try { body = await res.text() } catch { /* ignore */ } }
  console.error(`${label} error body:`, JSON.stringify(body))
  let detail = typeof body === 'string' ? body : (body?.Message ?? body?.message ?? JSON.stringify(body))
  // ASP.NET Web API معمولاً جزئیات فیلدِ رد‌شده را در ModelState می‌گذارد —
  // اینجا آن را هم به پیام خطا اضافه می‌کنیم تا توی UI هم دیده شود، نه فقط لاگ.
  if (body?.ModelState) {
    detail += ' — ' + JSON.stringify(body.ModelState)
  }
  const err: any = new Error(`${label} (${res.status})${detail ? `: ${detail}` : ''}`)
  err.body = body
  err.status = res.status
  throw err
}

/** ثبت فاکتور فروش موقت */
export async function addFactor(factor: ErpFactorInput): Promise<{ Id: number }> {
  const res = await erpFetch(`/api/LinkJSONEShopAddFactor`, { method: 'POST', body: JSON.stringify(factor) })
  if (!res.ok) return throwErpError(res, 'خطا در ثبت فاکتور')
  return res.json()
}

/** ثبت فاکتور فروش تایید‌شده (نهایی) */
export async function addHistFactor(
  // ✅ تأیید شد با نمونه‌ی واقعی موفق: نام فیلد "LocationId" است، نه "LocationCode"
  // ⚠️ توجه: مقدار LocationId با ERP_BRANCH_CODE یکی نیست! در نمونه‌ی تأییدشده
  // LocationId="151" بود در حالی که ERP_BRANCH_CODE="10" است — این دو مقدار
  // جداگانه‌اند و باید از حژبر بپرسیم مقدار درستِ LocationId فروشگاه چیست.
  factor: ErpFactorInput & { LocationId: string }
): Promise<{ Id: number }> {
  const res = await erpFetch(`/api/linkJSONEShopAddHistFactor`, { method: 'POST', body: JSON.stringify(factor) })
  if (!res.ok) return throwErpError(res, 'خطا در ثبت فاکتور نهایی')

  // ✅ (۱۴۰۴/۰۹/۲۲) همون باگ AddCustomer اینجا هم بود: res.json() مستقیم روی
  // بدنه‌ای که ممکنه فقط یه عدد خام باشه (نه آبجکت {Id: ...})، باعث می‌شد
  // factorRes.Id همیشه undefined بشه و «شماره فاکتور» توی صفحه‌ی موفقیت خالی
  // بمونه، با اینکه خودِ ثبت فاکتور کاملاً موفق بوده. همون روش robust رو
  // اینجا هم به‌کار می‌بریم.
  const raw = await res.text()
  console.error('AddHistFactor success raw body:', raw)
  let parsed: any
  try { parsed = JSON.parse(raw) } catch { parsed = raw }

  const idCandidate =
    typeof parsed === 'number' ? parsed
    : typeof parsed === 'string' ? Number(parsed)
    : (parsed?.Id ?? parsed?.id ?? parsed?.DocId ?? parsed?.docId ?? parsed?.FactorId ?? parsed?.factorId)

  const id = Number(idCandidate)
  if (!id || Number.isNaN(id)) {
    // فاکتور واقعاً ثبت شده (res.ok بود)، فقط نتونستیم شناسه‌ش رو پارس کنیم —
    // سفارش را Fail نمی‌کنیم، فقط شناسه را خالی برمی‌گردانیم و خام پاسخ را لاگ می‌کنیم.
    console.error('ساختار پاسخ AddHistFactor غیرمنتظره بود (نتوانستیم شناسه‌ی فاکتور را بخوانیم):', raw)
    return { Id: 0 }
  }
  return { Id: id }
}

/** آیا تنظیمات لازم برای اتصال واقعی موجود است؟ (برای فال‌بک امن در Dev) */
export function erpConfigured(): boolean {
  return Boolean(process.env.ERP_BASE_URL && process.env.ERP_USERNAME && process.env.ERP_PASSWORD)
}
