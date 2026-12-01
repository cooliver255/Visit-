import crypto from 'crypto'
import { supabaseAdmin } from './supabaseAdmin'

/**
 * سیستم کد تخفیف / معرف (Referral):
 * - بعد از هر خرید موفق، خریدار یک کد یکتا می‌گیرد که می‌تواند به دیگران بدهد.
 * - خودِ صاحبِ کد نمی‌تواند از کد خودش استفاده کند.
 * - هر کد فقط یک‌بار توسط یک نفرِ دیگر قابل استفاده است.
 * - وقتی نفر دوم با این کد خرید می‌کند، او REFERRAL_DISCOUNT_PERCENT تخفیف
 *   می‌گیرد و یک پورسانت معادل REFERRAL_COMMISSION_PERCENT از مبلغِ (پس از
 *   تخفیف) برای صاحب کد ثبت می‌شود.
 *
 * ⚠️ چون API سبزافزار هیچ Endpointی برای کیف‌پول/واریز خودکار ندارد،
 * پورسانت‌ها فقط این‌جا (در Supabase، جدول referral_commissions) با
 * status='pending' ثبت می‌شوند. واریز واقعی به‌صورت دستی توسط فروشگاه انجام
 * می‌شود؛ بعد از واریز، status آن ردیف را به 'paid' تغییر بده.
 */

export const REFERRAL_DISCOUNT_PERCENT = 15 // تخفیفی که خریدارِ کد (نفر دوم) می‌گیرد
export const REFERRAL_COMMISSION_PERCENT = 10 // پورسانتی که به صاحبِ کد (نفر اول) می‌رسد

// بدون حروف/ارقام مشابه (0/O, 1/I) تا با چشم و با صدا اشتباه گرفته نشود
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const CODE_LENGTH = 6

function randomCode(): string {
  let out = ''
  for (let i = 0; i < CODE_LENGTH; i++) {
    out += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]
  }
  return out
}

async function createReferralCodeForCustomer(ownerName: string, ownerMobile: string): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode()
    const { error } = await supabaseAdmin.from('referral_codes').insert({
      code,
      owner_name: ownerName,
      owner_mobile: ownerMobile,
    })
    if (!error) return code
    if (error.code !== '23505') throw new Error(error.message) // 23505 = تکراری بودن کد، دوباره تلاش کن
  }
  throw new Error('ساخت کد تخفیف یکتا ناموفق بود — لطفاً دوباره تلاش کنید')
}

/**
 * اگر این مشتری از قبل یک کد «استفاده‌نشده» دارد همان را برمی‌گرداند
 * (تا هر خریدار همیشه فقط یک کد فعال برای به‌اشتراک‌گذاشتن داشته باشد)،
 * وگرنه یک کد جدید می‌سازد.
 */
export async function getOrCreateReferralCodeForCustomer(
  ownerName: string,
  ownerMobile: string
): Promise<string> {
  const { data: existing, error } = await supabaseAdmin
    .from('referral_codes')
    .select('code')
    .eq('owner_mobile', ownerMobile)
    .eq('used', false)
    .limit(1)
    .maybeSingle()

  if (error) throw new Error('خطا در بررسی کد تخفیف موجود')
  if (existing) return existing.code

  return createReferralCodeForCustomer(ownerName, ownerMobile)
}

export type ValidatedReferral = { code: string; ownerMobile: string }

/**
 * اعتبارسنجی کد تخفیف وارد‌شده توسط خریدار:
 * باید وجود داشته باشد، استفاده‌نشده باشد، و متعلق به خودِ خریدار نباشد.
 */
export async function validateReferralCode(
  rawCode: string,
  buyerMobile: string
): Promise<ValidatedReferral> {
  const code = rawCode.trim().toUpperCase()
  if (!code) throw new Error('کد تخفیف نامعتبر است')

  const { data, error } = await supabaseAdmin
    .from('referral_codes')
    .select('code, owner_mobile, used')
    .eq('code', code)
    .maybeSingle()

  if (error) throw new Error('خطا در بررسی کد تخفیف')
  if (!data) throw new Error('کد تخفیف نامعتبر است')
  if (data.used) throw new Error('این کد تخفیف قبلاً استفاده شده است')
  if (data.owner_mobile === buyerMobile) {
    throw new Error('نمی‌توانید از کد تخفیف خودتان استفاده کنید')
  }

  return { code: data.code, ownerMobile: data.owner_mobile }
}

/**
 * کد را «استفاده‌شده» علامت می‌زند و ردیف پورسانتِ صاحب کد را ثبت می‌کند.
 * فقط بعد از ثبت موفق فاکتور در ERP صدا زده شود.
 */
export async function redeemReferralCode(params: {
  code: string
  ownerMobile: string
  buyerOrderId: string
  orderTotalBeforeDiscount: number
  discountAmount: number
}): Promise<number> {
  // .eq('used', false) محافظت در برابر هم‌زمانیِ دو سفارش با یک کد
  const { data: updated, error: updateErr } = await supabaseAdmin
    .from('referral_codes')
    .update({
      used: true,
      used_at: new Date().toISOString(),
      used_by_order_id: params.buyerOrderId,
    })
    .eq('code', params.code)
    .eq('used', false)
    .select('code')

  if (updateErr) throw new Error('خطا در ثبت استفاده از کد تخفیف')
  if (!updated || updated.length === 0) {
    throw new Error('این کد تخفیف هم‌زمان توسط شخص دیگری استفاده شد')
  }

  const amountAfterDiscount = params.orderTotalBeforeDiscount - params.discountAmount
  const commissionAmount = Math.round(amountAfterDiscount * (REFERRAL_COMMISSION_PERCENT / 100))

  const { error: commissionErr } = await supabaseAdmin.from('referral_commissions').insert({
    code: params.code,
    owner_mobile: params.ownerMobile,
    buyer_order_id: params.buyerOrderId,
    order_total: params.orderTotalBeforeDiscount,
    discount_amount: params.discountAmount,
    commission_amount: commissionAmount,
  })
  if (commissionErr) throw new Error('خطا در ثبت پورسانت')

  return commissionAmount
}
