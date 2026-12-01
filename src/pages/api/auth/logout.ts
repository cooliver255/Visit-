import type { NextApiRequest, NextApiResponse } from 'next'
import { buildClearSessionCookie } from '@/lib/session'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Set-Cookie', buildClearSessionCookie())
  return res.status(200).json({ ok: true })
}
