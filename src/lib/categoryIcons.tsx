/**
 * آیکون‌های خطی سفارشی برای دسته‌بندی‌ها — به‌جای استیکر ایموجی.
 * همه یک گرید ۲۴×۲۴، یک ضخامتِ stroke، و رنگ currentColor (از رنگ متن
 * اطراف خودشون ارث می‌برن — مثلاً روی پنل مشکی سفید می‌شن).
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
  dairy: (
    <>
      <path d="M9 3h6l1 4v12.5A1.5 1.5 0 0 1 14.5 21h-5A1.5 1.5 0 0 1 8 19.5V7l1-4Z" />
      <path d="M8 10h8" />
    </>
  ),
  snacks: (
    <>
      <path d="M7 9h10l-1 11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1L7 9Z" />
      <path d="M6 9 7 5h10l1 4" />
      <path d="M12 5V3" />
    </>
  ),
  cosmetics: (
    <>
      <rect x="9" y="9" width="6" height="11" rx="1.5" />
      <path d="M10.5 9V6.5h3V9" />
      <path d="M10 4h4v2.5h-4Z" />
    </>
  ),
  beverages: (
    <>
      <path d="M7 8h10l-1 12a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1L7 8Z" />
      <path d="M6 8h12" />
      <path d="M14.5 8 16.5 3" />
    </>
  ),
  spices: (
    <>
      <path d="M8.5 9h7v11a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V9Z" />
      <path d="M7.5 9h9l-1-4h-7Z" />
      <circle cx="10.5" cy="13" r=".6" fill="currentColor" stroke="none" />
      <circle cx="13" cy="15.2" r=".6" fill="currentColor" stroke="none" />
      <circle cx="10.5" cy="17.4" r=".6" fill="currentColor" stroke="none" />
    </>
  ),
  detergents: (
    <>
      <path d="M9.5 10h5v10a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1V10Z" />
      <path d="M10.5 10V7.5h2V10" />
      <path d="M12.5 6.5h3l2 1.8-1.2 1.2h-2.3" />
    </>
  ),
  canned: (
    <>
      <rect x="6" y="7.5" width="12" height="12.5" rx="1.5" />
      <ellipse cx="12" cy="7.5" rx="6" ry="1.7" />
      <path d="M10 6.2V5" />
    </>
  ),
  grains: (
    <>
      <path d="M12 21V8" />
      <path d="M12 8c-2 0-3.2-1-3.2-3M12 8c2 0 3.2-1 3.2-3" />
      <path d="M12 12.5c-2 0-3.2-1-3.2-3M12 12.5c2 0 3.2-1 3.2-3" />
      <path d="M12 17c-2 0-3.2-1-3.2-3M12 17c2 0 3.2-1 3.2-3" />
    </>
  ),
  pasta: (
    <>
      <path d="M4 12h16a8 7.5 0 0 1-16 0Z" />
      <path d="M8 12c.8-2 2-3 4-3s3.2 1 4 3" />
    </>
  ),
  paper: (
    <>
      <ellipse cx="12" cy="7" rx="5" ry="2.3" />
      <path d="M7 7v9a5 2.3 0 0 0 10 0V7" />
    </>
  ),
  red_meat: (
    <>
      <path d="M6.5 16c-1.8-3-.8-7 2.8-9 3.6-2 7.7.5 7.7 4.5 0 2.8-1.8 4.8-4.5 5.7l-1.7 2.6-2-1 1-1.8c-1.2-.2-2.3-.6-3.3-1Z" />
    </>
  ),
  chicken: (
    <>
      <path d="M9.5 4.2c2.6 0 4.6 1.8 5.4 4.5.9 3 0 5.8-1.9 7.6l-2.6 2.6-1.9-1.9 2.6-2.6c-1.9-1-2.8-2.9-2.8-5.4 0-1.9.2-3.3 1.2-4.8Z" />
      <circle cx="7.3" cy="18.3" r="1.3" />
    </>
  ),
  fish: (
    <>
      <path d="M3 12c3-3.6 8.5-5.5 12-3.6 1.8 1 3.3 2 4 3.6-.7 1.6-2.2 2.6-4 3.6-3.5 1.9-9 0-12-3.6Z" />
      <path d="M15.5 12h.01" />
      <path d="M19 12l2.5-2.8v5.6L19 12Z" />
    </>
  ),
  sausage: (
    <>
      <rect x="4" y="11" width="8" height="4.6" rx="2.3" transform="rotate(-12 8 13.3)" />
      <rect x="11" y="9.5" width="9" height="4.6" rx="2.3" transform="rotate(10 15.5 11.8)" />
    </>
  ),
  burger: (
    <>
      <path d="M4.5 11c0-3 3.4-5 7.5-5s7.5 2 7.5 5" />
      <path d="M4 13.3h16" />
      <path d="M4.8 16h14.4" />
      <path d="M4.5 18.6c0 1 1 1.4 2 1.4h11c1 0 2-.4 2-1.4" />
    </>
  ),
  fingerfood: (
    <>
      <path d="M3 12h18" />
      <rect x="6" y="9" width="4" height="6" rx="1.3" />
      <rect x="12" y="9" width="4" height="6" rx="1.3" />
    </>
  ),
  pickle: (
    <>
      <rect x="7" y="8.5" width="10" height="12" rx="2" />
      <rect x="8.3" y="5" width="7.4" height="3.2" rx="1" />
      <path d="M9 12.5h6M9 15.5h6" />
    </>
  ),
  bread: (
    <>
      <path d="M4 13.5a8 6 0 0 1 16 0v3.8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3.8Z" />
      <path d="M9 13.5v5.8M12 13.5v5.8M15 13.5v5.8" />
    </>
  ),
  flour: (
    <>
      <path d="M8 4.2h8l1 4-2 12.6H9L7 8.2Z" />
      <path d="M8.8 9h6.4" />
      <circle cx="12" cy="13.5" r=".6" fill="currentColor" stroke="none" />
    </>
  ),
  produce: (
    <>
      <path d="M6 13.5c0-6.2 5-10.4 12.3-9.3-1 7.3-5.2 12.4-12.3 9.3Z" />
      <path d="M6 13.5c2-2 4.3-3.2 7.3-4.2" />
    </>
  ),
}

export function CategoryIcon({ cat, size = 20 }: { cat: string; size?: number }) {
  const content = paths[cat] || (
    <>
      <rect x="5" y="7" width="14" height="13" rx="1.6" />
      <path d="M5 11h14" />
    </>
  )
  const style: CSSProperties = { display: 'inline-block', verticalAlign: 'middle' }
  return (
    <svg {...common} width={size} height={size} style={style} aria-hidden="true">
      {content}
    </svg>
  )
}
