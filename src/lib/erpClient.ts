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
}

export type ErpFactorDetail = {
  GoodId: number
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
  DeliveryType: 0 | 1 // 0 = تحویل حضوری، 1 = ارسالی
  VAT?: number
  Toll?: number
  CreditCardAmount?: number
  PayAmount?: number
  IssueDateTime: string
  factorTransDetails: ErpFactorDetail[]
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

/** ثبت مشتری جدید در دفتر مرکزی */
export async function addCustomer(customer: ErpCustomerInput): Promise<{ Id: number }> {
  const qs = new URLSearchParams(
    Object.entries(customer).reduce((acc, [k, v]) => {
      if (v !== undefined) acc[k] = String(v)
      return acc
    }, {} as Record<string, string>)
  )
  const res = await erpFetch(`/api/linkJSONEShopAddCustomer?${qs.toString()}`, { method: 'POST' })
  if (!res.ok) throw new Error(`خطا در ثبت مشتری (${res.status})`)
  return res.json()
}

/** ثبت فاکتور فروش موقت */
export async function addFactor(factor: ErpFactorInput): Promise<{ Id: number }> {
  const res = await erpFetch(`/api/LinkJSONEShopAddFactor`, { method: 'POST', body: JSON.stringify(factor) })
  if (!res.ok) throw new Error(`خطا در ثبت فاکتور (${res.status})`)
  return res.json()
}

/** ثبت فاکتور فروش تایید‌شده (نهایی) */
export async function addHistFactor(
  factor: ErpFactorInput & { LocationCode: string }
): Promise<{ Id: number }> {
  const res = await erpFetch(`/api/linkJSONEShopAddHistFactor`, { method: 'POST', body: JSON.stringify(factor) })
  if (!res.ok) throw new Error(`خطا در ثبت فاکتور نهایی (${res.status})`)
  return res.json()
}

/** آیا تنظیمات لازم برای اتصال واقعی موجود است؟ (برای فال‌بک امن در Dev) */
export function erpConfigured(): boolean {
  return Boolean(process.env.ERP_BASE_URL && process.env.ERP_USERNAME && process.env.ERP_PASSWORD)
}
