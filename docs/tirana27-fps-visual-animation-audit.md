# Tirana 27: FPS display motion

Scope: local Battle Royale only. All 17 selectable first-person visual props use their existing per-item sight, hand sockets and dimensions. This pass blends the displayed hold-to-aim transition and calibrates the amplitude of the existing reload-hand envelope to prop size. The other actors share the same presentation timing function; their held mesh and skeleton receive the same visual pose. An existing arcade cooldown is given a small cosmetic settling beat, not a new gameplay reload system. This does not update game timers, aim rays, hit detection, animations of the underlying mechanical operation, audio, or camera.

## Asset and reference audit

- [Critical Strike, official Vertigo trailer](https://www.youtube.com/watch?v=8YE3txMAi4s): visual benchmark only (center readability and animation cadence), no extracted assets.
- [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html): CC0 humanoid motion candidate. It is not 17 independently verified first-person clips. Use on the original Turi rig only after testing right/left contact, motion labels, transition boundaries, first-person clipping and third-person silhouette for each original game mesh.
- [WRAD Arms](https://github.com/wwwriks/wrad-arms): CC0 rigged retro arms. Not adopted: it replaces the look and does not prove clip support for our catalogue.
- No new download in this pass. Reused TonPlayGram's existing held-item animation envelope, sizing and skeleton. The bundled motion is not treated as a source of real handling instructions.

Device acceptance still outstanding: portrait FOV clipping across standing/running and each view, per-model retarget verification for a new authored clip, full-match WebGL, and a real S25 Ultra playthrough.
