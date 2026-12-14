/**
 * آیکون‌های خطی سفارشی برای نوار ناوبری پایین صفحه — به‌جای استیکر ایموجی
 * (🏠 🛒 👤). هم‌خانواده‌ی categoryIcons.tsx: گرید ۲۴×۲۴، یک ضخامتِ stroke،
 * و رنگ currentColor (از رنگ دکمه‌ی فعال/غیرفعال ارث می‌برند).
 */
import type { CSSProperties } from 'react'

const common = {
  viewBox: '0 0 24 24',
  fill: 'none' as const,
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

const paths: Record<string, JSX.Element> = {
  home: (
    <>
      <path d="M4 11.5 12 4l8 7.5" />
      <path d="M6 10v8a1.3 1.3 0 0 0 1.3 1.3h9.4A1.3 1.3 0 0 0 18 18v-8" />
      <path d="M10 19.3v-5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5" />
    </>
  ),
  cart: (
    <>
      <path d="M3.5 4h2l2.3 12.1a2 2 0 0 0 2 1.65h7.3a2 2 0 0 0 1.96-1.6L20.5 8H6.1" />
      <circle cx="9.3" cy="20.2" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="17" cy="20.2" r="1.3" fill="currentColor" stroke="none" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8.2" r="3.4" />
      <path d="M5 19.5c0-4 3.3-6.6 7-6.6s7 2.6 7 6.6" />
    </>
  ),
}

export function NavIcon({ name, size = 22 }: { name: keyof typeof paths; size?: number }) {
  const style: CSSProperties = { display: 'inline-block', verticalAlign: 'middle' }
  return (
    <svg {...common} width={size} height={size} style={style} aria-hidden="true">
      {paths[name]}
    </svg>
  )
}
