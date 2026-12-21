# Draft: Bowling Royale and Rooftop Royale lobbies

Local Vite entry only. Run the existing webapp dev server, then visit
`/royale-lobbies-review.html?game=bowling-royale` or
`/royale-lobbies-review.html?game=rooftop-royale`. It is deliberately not a
production build input or in the Games catalog or app router. No account,
wallet, matchmaking, gameplay, or production navigation logic is included.

The two lobbies share selection logic and have their own art, copy, and palette.
Pass `adapters={{ ai: Component, career: Component, online: Component }}` to
register implemented modes. Each adapter is a function component receiving
`{ gameId, mode, onExit }`. Wrap object-style lazy, memo or forwardRef
components in a function. The review harness lazy-loads the separate runtime
drafts when present and exposes only those drafts' local AI adapters. No
Online or Career adapter ships with this patch. Unavailable modes are
informational rows, not fake start buttons. Avoid public cards until product QA
and release review explicitly approve the supported modes.
