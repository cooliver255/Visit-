import type { NextApiRequest, NextApiResponse } from 'next'
import { createClient } from '@supabase/supabase-js'
import { erpConfigured } from '@/lib/erpClient'

/**
 * GET /api/erp/products
 * موجودی/قیمت زنده از سبزافزار + دسته‌بندی از Supabase
 *
 * ساختار پاسخ ERP: {"$id":"1","data":"[{...},{...}]"}
 * یعنی آرایه‌ی کالاها داخل یک رشته‌ی JSON تودرتو قرار دارد.
 */

function getServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )
}

async function getToken(): Promise<string> {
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
  return token
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).end()

  if (!erpConfigured()) {
    return res.status(503).json({ error: 'سرویس سبزافزار پیکربندی نشده.' })
  }

  const branchCode = process.env.ERP_BRANCH_CODE
  if (!branchCode) return res.status(500).json({ error: 'ERP_BRANCH_CODE تنظیم نشده.' })

  try {
    const token = await getToken()

    const goodsRes = await fetch(
      `${process.env.ERP_BASE_URL}/api/linkJSONEShopItemQtyAndDiscount?branchCode=${branchCode}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify([]),
      }
    )

    if (!goodsRes.ok) throw new Error(`خطا در دریافت کالاها (${goodsRes.status})`)

    const raw = await goodsRes.json()

    // ساختار واقعی پاسخ: {"$id":"1","data":"[{...}]"}
    // آرایه داخل فیلد data به صورت رشته است و باید دوباره parse شود
    let goods: any[] = []
    if (Array.isArray(raw)) {
      goods = raw
    } else if (typeof raw.data === 'string') {
      goods = JSON.parse(raw.data)
    } else if (Array.isArray(raw.$values)) {
      goods = raw.$values
    } else if (Array.isArray(raw.data)) {
      goods = raw.data
    }

    // دسته‌بندی از Supabase (اگه barcode ست شده باشه)
    const metaRes = await getServiceClient().from('products').select('barcode,cat,subcat,description')
    const metaByBarcode = new Map(
      (metaRes.data || []).map((row: any) => [row.barcode, row])
    )

    const products = goods.map((g: any) => {
      const meta = metaByBarcode.get(g.GoodCode)
      return {
        id: g.GoodCode,
        name: g.GoodName,
        cat: meta?.cat ?? 'uncategorized',
        subcat: meta?.subcat ?? '',
        description: meta?.description ?? '',
        qty: g.Quantity ?? 0,
        price: g.SellPrice ?? 0,
        discountPercent: g.DiscountPercent ?? 0,
        unit: g.UnitName ?? '',
        goodId: g.GoodId,
      }
    })

    return res.status(200).json({ products })
  } catch (err: any) {
    return res.status(502).json({ error: err.message || 'خطا در ارتباط با سبزافزار' })
  }
}
