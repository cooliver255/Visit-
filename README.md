# کاتالوگ محصولات — راهنمای راه‌اندازی

## معماری پروژه

```
Next.js (Vercel) ──→ API Routes (server-side)
     │                    │
     │              تأیید JWT token
     │                    │
     ↓                    ↓
Supabase Realtime   Supabase DB (service_role)
(anon key, read)    (write — فقط admin)
```

**دو نوع کاربر:**
- **ویزیتور** — لیست محصولات و موجودی را می‌بیند، نمی‌تواند تغییر دهد
- **ادمین** — با username/password وارد می‌شود، می‌تواند موجودی را کم/زیاد کند و کالا اضافه کند

---

## مرحله ۱ — Supabase

1. به [supabase.com](https://supabase.com) بروید و یک پروژه جدید بسازید
2. بعد از ساخت، به **SQL Editor** بروید
3. محتوای فایل `supabase_schema.sql` را کپی کنید و اجرا کنید
4. به **Settings → API** بروید و این مقادیر را کپی کنید:
   - `Project URL` → برای `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` → برای `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role secret` → برای `SUPABASE_SERVICE_ROLE_KEY`

> ⚠️ `service_role` بسیار حساس است — هرگز در کد client-side نگذارید

---

## مرحله ۲ — فایل محیطی (local)

فایل `.env.local.example` را به `.env.local` تغییر نام دهید و مقادیر را پر کنید:

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...

ADMIN_USERNAME=admin
ADMIN_PASSWORD=یک_رمز_قوی_بگذارید

JWT_SECRET=یک_رشته_تصادفی_بلند_حداقل_32_کاراکتر
```

---

## مرحله ۳ — نصب وابستگی‌ها

```bash
npm install
npm install jose  # برای JWT
```

---

## مرحله ۴ — اجرای محلی

```bash
npm run dev
```

سایت روی `http://localhost:3000` باز می‌شود.
برای ورود ادمین به `http://localhost:3000/login` بروید.

---

## مرحله ۵ — دیپلوی روی Vercel

### روش اول — GitHub (توصیه‌شده)

1. کد را در یک ریپوی GitHub آپلود کنید:
   ```bash
   git init
   git add .
   git commit -m "init"
   git remote add origin https://github.com/YOUR_USER/store-catalog.git
   git push -u origin main
   ```

2. به [vercel.com](https://vercel.com) بروید و با GitHub لاگین کنید
3. **New Project** → ریپو را انتخاب کنید
4. در بخش **Environment Variables** این متغیرها را اضافه کنید:

| کلید | مقدار |
|------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | آدرس سوپابیس |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | کلید anon |
| `SUPABASE_SERVICE_ROLE_KEY` | کلید service_role |
| `ADMIN_USERNAME` | نام کاربری ادمین |
| `ADMIN_PASSWORD` | رمز ادمین |
| `JWT_SECRET` | رشته تصادفی بلند |

5. **Deploy** را بزنید

### روش دوم — Vercel CLI

```bash
npm i -g vercel
vercel login
vercel --prod
```

---

## ساختار فایل‌ها

```
src/
├── lib/
│   └── supabase.ts          # client Supabase + types
├── pages/
│   ├── _app.tsx
│   ├── index.tsx            # صفحه اصلی (visitor + admin)
│   ├── login.tsx            # صفحه لاگین ادمین
│   └── api/
│       ├── auth/
│       │   ├── login.ts     # تأیید رمز → JWT cookie
│       │   ├── logout.ts    # پاک کردن cookie
│       │   └── me.ts        # بررسی session
│       └── products/
│           ├── update.ts    # تغییر موجودی (admin only)
│           └── add.ts       # افزودن کالا (admin only)
└── styles/
    └── globals.css
```

---

## امنیت

- رمز ادمین **هرگز** به browser نمی‌رسد — فقط روی سرور مقایسه می‌شود
- توکن JWT در `HttpOnly` cookie ذخیره می‌شود — JavaScript نمی‌تواند بخواند
- Supabase `service_role` فقط در API routes سرور استفاده می‌شود
- RLS روی Supabase: `anon` فقط می‌خواند، نوشتن فقط با `service_role`
- هر درخواست تغییر موجودی اول token را روی سرور verify می‌کند

---

## اضافه کردن jose به package.json

```bash
npm install jose
```

و در `package.json` اطمینان حاصل کنید:
```json
"jose": "^5.6.3"
```
