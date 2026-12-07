import type { NextApiRequest, NextApiResponse } from 'next'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const base = process.env.ERP_BASE_URL
    const user = process.env.ERP_USERNAME
    const pass = process.env.ERP_PASSWORD
    const branch = process.env.ERP_BRANCH_CODE

    // اول چک کن متغیرها ست شدن
    if (!base || !user || !pass) {
      return res.status(200).json({
        step: 'ENV_MISSING',
        base: base ?? 'NULL',
        user: user ? 'OK' : 'NULL',
        pass: pass ? 'OK' : 'NULL',
        branch: branch ?? 'NULL',
      })
    }

    // توکن بگیر
    const tokenRes = await fetch(`${base}/TOKEN`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'password', username: user, password: pass }).toString(),
    })

    if (!tokenRes.ok) {
      return res.status(200).json({ step: 'TOKEN_FAILED', status: tokenRes.status, body: await tokenRes.text() })
    }

    const tokenData = await tokenRes.json()
    const token = tokenData.access_token ?? tokenData.accessToken ?? tokenData.token

    if (!token) {
      return res.status(200).json({ step: 'NO_TOKEN', keys: Object.keys(tokenData) })
    }

    // کالاها
    const goodsRes = await fetch(
      `${base}/api/linkJSONEShopItemQtyAndDiscount?branchCode=${branch}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify([]),
      }
    )

    if (!goodsRes.ok) {
      return res.status(200).json({ step: 'GOODS_FAILED', status: goodsRes.status, body: await goodsRes.text() })
    }

    const raw = await goodsRes.json()
    const arr = Array.isArray(raw) ? raw : (raw.$values ?? raw.value ?? raw.data ?? [])

    return res.status(200).json({
      step: 'SUCCESS',
      count: arr.length,
      sample: arr.slice(0, 2),
    })

  } catch (e: any) {
    return res.status(200).json({ step: 'EXCEPTION', error: e.message })
  }
}
