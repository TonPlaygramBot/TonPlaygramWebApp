// Original two-ink silhouettes. No chess font, emoji or network dependency.
export default function TacticsPiece({ piece: { t, w } }) {
  const ink = w ? '#192739' : '#ffe3b1';
  const shapes = {
    P: <path d="M15 36c0-7 6-8 6-13-10-5-6-18 3-18s13 13 3 18c0 5 6 6 6 13Z" />,
    R: (
      <path d="M10 6h6v6h5V6h6v6h5V6h6v13l-6 4v7l3 6H13l3-6v-7l-6-4ZM11 18h26M16 23h16" />
    ),
    B: (
      <>
        <path d="M11 35q13-5 6-10Q6 15 24 6l2 1-5 10 8-8q11 10 2 16-7 5 6 10ZM17 26h14m-15 4h16" />
        <circle cx="24" cy="5" r="2.6" />
      </>
    ),
    N: (
      <>
        <path d="M10 36c0-9 12-9 13-17-5 0-8 6-13 6l-3-6 9-12 1-5 6 4C33 6 39 17 37 36ZM25 11q9 6 7 19" />
        <circle cx="17" cy="13" r="1.8" fill={ink} stroke="none" />
      </>
    ),
    Q: (
      <>
        <path d="m13 35-1-9L5 13l11 7-2-12 7 11 3-14 4 14 6-11-2 12 11-7-7 13-1 9ZM12 26q12-4 24 0M13 31q11-4 22 0" />
        {[
          [5, 12],
          [14, 7],
          [24, 5],
          [34, 7],
          [43, 12]
        ].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="2.3" />
        ))}
      </>
    ),
    K: (
      <>
        <path d="M21 13V9h-4V5h4V2h6v3h4v4h-4v4q3 5-3 10-6-5-3-10ZM12 35l-1-7c-15-16 6-19 13-5 7-14 28-11 13 5l-1 7ZM11 28q13-6 26 0M12 32q12-5 24 0" />
      </>
    )
  };
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      fill={w ? '#fffbec' : '#152236'}
      stroke={ink}
      strokeWidth={w ? 2.1 : 1.65}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {shapes[t]}
      <path
        d={t === 'P' ? 'M14 36q10-3 20 0l3 6H11Z' : 'M11 35q13-3 26 0l3 7H8Z'}
      />
    </svg>
  );
}
