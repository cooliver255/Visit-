import type { NextApiRequest, NextApiResponse } from 'next'
import { jwtVerify } from 'jose'

const encoder = new TextEncoder()

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const token = req.cookies['admin_token']
  if (!token) return res.status(200).json({ role: 'visitor' })

  try {
    const secret = encoder.encode(process.env.JWT_SECRET!)
    await jwtVerify(token, secret)
    return res.status(200).json({ role: 'admin' })
  } catch {
    return res.status(200).json({ role: 'visitor' })
  }
}
