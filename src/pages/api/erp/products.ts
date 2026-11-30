import type { NextApiRequest, NextApiResponse } from 'next'
import { createClient } from '@supabase/supabase-js'
import { getGoods, erpConfigured } from '@/lib/erpClient'

/**
 * این Route لیست کالاها رو با موجودی/قیمت زنده از سبزافزار آریا برمی‌گردونه،
 * و تصویر/توضیحات/دسته‌بندی رو از جدول products در Supabase (داده‌ی مدیریتی که
 * خودمون نگه می‌داریم) اضافه می‌کنه.
 *
 * ⚠️ پیش‌نیاز: جدول products در Supabase باید یک ستون «barcode» داشته باشه که
 * دقیقاً برابر GoodCode سیستم سبزافزار باشه، تا بشه داده‌ها رو به هم وصل کرد.
 * این ستون هنوز به دیتابیس اضافه نشده — قبل از تست واقعی باید اضافه بشه.
 *
 * ⚠️ هنوز با سرور واقعی تست نشده (ERP_BASE_URL/ERP_USERNAME/ERP_PASSWORD نرسیده).
 */

function getServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).end()

  if (!erpConfigured()) {
    return res.status(503).json({
      error: 'سرویس سبزافزار هنوز پیکربندی نشده (ERP_BASE_URL/ERP_USERNAME/ERP_PASSWORD در .env.local تنظیم نشده).',
    })
  }

  const branchCode = process.env.ERP_BRANCH_CODE
  if (!branchCode) {
    return res.status(500).json({ error: 'ERP_BRANCH_CODE تنظیم نشده.' })
  }

  try {
    const [goods, metaRes] = await Promise.all([
      getGoods(branchCode),
      getServiceClient().from('products').select('*'),
    ])

    const metaByBarcode = new Map(
      (metaRes.data || []).map((row: any) => [row.barcode, row])
    )

    const merged = goods.map(g => {
      const meta = metaByBarcode.get(g.GoodCode)
      return {
        id: g.GoodCode,
        name: g.GoodName,
        cat: meta?.cat ?? 'uncategorized',
        subcat: meta?.subcat ?? '',
        description: meta?.description ?? '',
        qty: g.Quantity,
        price: g.SellPrice,
        discountPercent: g.DiscountPercent,
        unit: g.UnitName,
      }
    })

    return res.status(200).json({ products: merged })
  } catch (err: any) {
    return res.status(502).json({ error: err.message || 'خطا در ارتباط با سرویس سبزافزار' })
  }
}
