import type { NextApiRequest, NextApiResponse } from 'next'
import { createClient } from '@supabase/supabase-js'
import { erpConfigured } from '@/lib/erpClient'

/**
 * بعضی از دسته‌بندی‌های خودِ سبزافزار (GoodGroupName) اسمشان طولانی است، مثلاً
 * «شانل (ادوکلن، اسپری، رژ لب)» — یعنی خودِ اسم دسته + پرانتزی از نمونه
 * محصولات آن دسته. چون همین پرانتز باعث می‌شود اسم دسته در سایدبار/فیلترها
 * خیلی طولانی و شلوغ شود، پرانتز و هر چیزی داخلش را از اسم دسته حذف می‌کنیم
 * و فقط «شانل» باقی می‌ماند.
 */
function stripParenthetical(name: string): string {
  return name
    .replace(/[\(（][^)）]*[\)）]/g, '') // حذف (...) و （...） به همراه محتوایشان
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/**
 * بعضی کالاها با اینکه موجودی دارند، دکمه‌ی «افزودن» برایشان کار نمی‌کرد.
 * علتش این بود که ERP برای بعضی کالاها Quantity/SellPrice را به‌صورت رشته
 * (مثلاً "12.0000" به‌جای عدد 12) برمی‌گرداند؛ چون کد فقط با `?? 0` این
 * مقدار را دست‌نخورده نگه می‌داشت (نه با Number تبدیل می‌کرد)، بعضی مقایسه‌های
 * دقیق مثل `qty === 0` در index.tsx برای رشته‌ی "0" درست کار نمی‌کرد و برعکس
 * `qty <= 0` برای رشته‌هایی مثل "0.0000" true می‌شد — یعنی دکمه فعال/موجود
 * نشان داده می‌شد ولی addToCart به‌خاطر `if (p.qty <= 0) return` هیچ کاری
 * نمی‌کرد. اینجا همیشه عدد واقعی برمی‌گردانیم تا این ناهماهنگی از بین برود.
 */
function toNum(v: unknown, fallback = 0): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

/**
 * GET /api/erp/products
 * موجودی/قیمت زنده از سبزافزار + دسته‌بندی از Supabase
 *
 * ساختار پاسخ ERP: {"$id":"1","data":"[{...},{...}]"}
 * یعنی آرایه‌ی کالاها داخل یک رشته‌ی JSON تودرتو قرار دارد (حدود ۳.۵ مگابایت).
 *
 * ⚡ سرعت: پاسخ ERP سنگین است و سرور ERP خارج از Vercel قرار دارد، پس
 *   ۱) توکن ERP در حافظه نگه داشته می‌شود (هر بار توکن جدید نمی‌گیریم)
 *   ۲) لیست کالاها ۶۰ ثانیه در حافظه‌ی سرور کش می‌شود
 *   ۳) پاسخ در CDN ورسل هم کش می‌شود (s-maxage) تا بازدیدکننده‌ها سریع جواب بگیرند
 *   ۴) اگر ERP موقتاً کند/قطع بود، آخرین لیست کش‌شده (حتی قدیمی) برگردانده می‌شود
 *   ۵) ERP و Supabase هم‌زمان (موازی) صدا زده می‌شوند
 * موجودی نهایی هنگام ثبت فاکتور توسط خود ERP کنترل می‌شود.
 */

const CACHE_TTL_MS = 60_000

type Product = {
  id: string; name: string; cat: string; catLabel?: string; subcat: string; description: string
  qty: number; price: number; discountPercent: number; unit: string; goodId: number
}

let productsCache: { at: number; products: Product[] } | null = null
let tokenCache: { token: string; exp: number } | null = null

function getServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )
}

async function getToken(): Promise<string> {
  if (tokenCache && tokenCache.exp > Date.now()) return tokenCache.token

  const res = await fetch(`${process.env.ERP_BASE_URL}/TOKEN`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'password',
      username: process.env.ERP_USERNAME!,
      password: process.env.ERP_PASSWORD!,
    }).toString(),
  })
  if (!res.ok) throw new Error(`خطا در دریافت توکن (${res.status})`)
  const data = await res.json()
  const token = data.access_token ?? data.accessToken ?? data.token
  if (!token) throw new Error('توکن در پاسخ یافت نشد')

  const ttlSec = Number(data.expires_in) > 120 ? Number(data.expires_in) - 60 : 300
  tokenCache = { token, exp: Date.now() + ttlSec * 1000 }
  return token
}

async function fetchGoods(branchCode: string): Promise<any[]> {
  const token = await getToken()
  const goodsRes = await fetch(
    `${process.env.ERP_BASE_URL}/api/linkJSONEShopItemQtyAndDiscount?branchCode=${branchCode}`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify([]),
    }
  )
  if (goodsRes.status === 401) tokenCache = null   // توکن منقضی شده بود
  if (!goodsRes.ok) throw new Error(`خطا در دریافت کالاها (${goodsRes.status})`)

  const raw = await goodsRes.json()
  // ساختار واقعی پاسخ: {"$id":"1","data":"[{...}]"} — آرایه داخل data به صورت رشته است
  if (Array.isArray(raw)) return raw
  if (typeof raw.data === 'string') return JSON.parse(raw.data)
  if (Array.isArray(raw.$values)) return raw.$values
  if (Array.isArray(raw.data)) return raw.data
  return []
}

async function buildProducts(branchCode: string): Promise<Product[]> {
  const [goods, metaRes] = await Promise.all([
    fetchGoods(branchCode),
    // دیگر دسته‌بندی دستی از سوپابیس خوانده نمی‌شود — فقط description همان
    // توضیحات دستی محصول (که ربطی به دسته‌بندی ندارد) از اینجا می‌آید.
    getServiceClient().from('products').select('barcode,description'),
  ])

  const metaByBarcode = new Map(
    (metaRes.data || []).map((row: any) => [row.barcode, row])
  )

  return goods.map((g: any) => {
    const meta = metaByBarcode.get(g.GoodCode)

    // دسته‌بندی همیشه از خودِ سبزافزار می‌آید (GoodGroupCode/GoodGroupName)؛
    // دیگر هیچ override دستی‌ای از سوپابیس برای دسته/زیردسته اعمال نمی‌شود.
    const erpGroupCode = g.GoodGroupCode != null ? String(g.GoodGroupCode).trim() : ''
    const erpGroupName = typeof g.GoodGroupName === 'string' ? g.GoodGroupName.trim() : ''
    const cat = erpGroupCode ? `erp_${erpGroupCode}` : 'uncategorized'

    return {
      id: g.GoodCode,
      name: g.GoodName,
      cat,
      catLabel: stripParenthetical(erpGroupName) || undefined,
      subcat: '',
      description: meta?.description ?? '',
      qty: toNum(g.Quantity),
      price: toNum(g.SellPrice),
      discountPercent: toNum(g.DiscountPercent),
      unit: g.UnitName ?? '',
      goodId: g.GoodId,
    }
  })
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).end()

  if (!erpConfigured()) {
    return res.status(503).json({ error: 'سرویس سبزافزار پیکربندی نشده.' })
  }

  const branchCode = process.env.ERP_BRANCH_CODE
  if (!branchCode) return res.status(500).json({ error: 'ERP_BRANCH_CODE تنظیم نشده.' })

  // کش حافظه‌ی سرور: اگر تازه است، بدون تماس با ERP جواب بده
  if (productsCache && Date.now() - productsCache.at < CACHE_TTL_MS) {
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=600')
    return res.status(200).json({ products: productsCache.products })
  }

  try {
    const products = await buildProducts(branchCode)
    productsCache = { at: Date.now(), products }
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=600')
    return res.status(200).json({ products })
  } catch (err: any) {
    // ERP کند یا قطع است: آخرین لیست کش‌شده را (حتی قدیمی) برگردان
    if (productsCache) {
      res.setHeader('Cache-Control', 'no-store')
      return res.status(200).json({ products: productsCache.products, stale: true })
    }
    return res.status(502).json({ error: err.message || 'خطا در ارتباط با سبزافزار' })
  }
}
