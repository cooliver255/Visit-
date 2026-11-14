import type { NextApiRequest, NextApiResponse } from 'next'
import { SignJWT } from 'jose'

const encoder = new TextEncoder()

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).end()

  const { username, password } = req.body ?? {}

  const adminUser = process.env.ADMIN_USERNAME
  const adminPass = process.env.ADMIN_PASSWORD
  const jwtSecret = process.env.JWT_SECRET

  if (!adminUser || !adminPass || !jwtSecret) {
    return res.status(500).json({ error: 'Server misconfiguration' })
  }

  if (username !== adminUser || password !== adminPass) {
    // کمی تأخیر تا brute-force سخت‌تر بشه
    await new Promise(r => setTimeout(r, 400))
    return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است' })
  }

  // ساخت JWT — اعتبار ۸ ساعت
  const token = await new SignJWT({ role: 'admin' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('8h')
    .sign(encoder.encode(jwtSecret))

  // ذخیره در HttpOnly cookie
  res.setHeader('Set-Cookie', [
    `admin_token=${token}; HttpOnly; Path=/; Max-Age=${8 * 3600}; SameSite=Strict${
      process.env.NODE_ENV === 'production' ? '; Secure' : ''
    }`,
  ])

  return res.status(200).json({ ok: true })
}
