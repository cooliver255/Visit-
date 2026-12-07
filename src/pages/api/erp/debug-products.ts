import type { NextApiRequest, NextApiResponse } from 'next'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const base = process.env.ERP_BASE_URL
    const user = process.env.ERP_USERNAME
    const pass = process.env.ERP_PASSWORD
    const branch = process.env.ERP_BRANCH_CODE

    const tokenRes = await fetch(`${base}/TOKEN`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'password', username: user!, password: pass! }).toString(),
    })
    const tokenData = await tokenRes.json()
    const token = tokenData.access_token

    const goodsRes = await fetch(
      `${base}/api/linkJSONEShopItemQtyAndDiscount?branchCode=${branch}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify([]),
      }
    )

    // متن خام رو بگیر (نه JSON) تا ببینیم چه ساختاری داره
    const text = await goodsRes.text()
    
    return res.status(200).json({
      status: goodsRes.status,
      length: text.length,
      // ۳۰۰ کاراکتر اول
      preview: text.slice(0, 300),
    })

  } catch (e: any) {
    return res.status(200).json({ error: e.message })
  }
}
