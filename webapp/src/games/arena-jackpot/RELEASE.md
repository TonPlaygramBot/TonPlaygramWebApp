# Arena Jackpot publication opt-in

This patch leaves `VITE_ENABLE_ARENA_JACKPOT` off by default. The opt-in
controls both the Games card and the lazy route from one constant, so users
cannot expose it through a direct URL or query parameter. Public route:
`/games/arena-jackpot` (the matching /lobby alias redirects to the same game).
It requires the separate Arena Jackpot and Bowling core/scene drafts.

Arena Jackpot is a free, single-player arcade game. Its non-transferable points
have no monetary value, purchased replays, balances, wallets, wagering, rewards
or account service. The cover is original SVG artwork. The game is not added
to the invitation list or CPU/GPU-probed APK content. Capacitor native is
explicitly excluded even when the build flag is true.
Bowling and Rooftop are not published by this patch.

To test: run the webapp with `VITE_ENABLE_ARENA_JACKPOT=true` in a private
build, find the Games card, launch it, spin, use Back, launch the direct URL,
and repeat after forcing WebGL context loss. Verify cards remain absent and
both direct URLs route to Games if the flag is omitted or false. Confirm real
mobile WebView scroll/toolbars and companion gameplay gates before enabling
the production build flag.
