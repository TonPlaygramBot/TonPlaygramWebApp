// A pair of chips with the same pale mineral seam as the pooled street props.
export function PebbleIcon({ size = 25 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" strokeLinejoin="round">
    <path d="m2 12 6-6 7-1 5 5-1 6-7 4-8-2Z" fill="#998979" stroke="#f8efdb" strokeWidth="1.4" />
    <path d="m2 12 6-6 7-1-4 6Z" fill="#e7ddc8"/>
    <path d="m11 11 4-6 5 5-1 6Z" fill="#c5b7a7" />
    <path d="m5 14 6-1 3 1 4-1" fill="none" stroke="#fff8e7" strokeWidth="1.2"/>
    <path d="m13 20 2-5 6-2 5 4-1 5-7 1Z" fill="#8b817a" stroke="#f8efdb" strokeWidth="1.4"/>
    <path d="m13 20 2-5 6-2 2 2-5 4Z" fill="#e3dacc" />
  </svg>;
}
