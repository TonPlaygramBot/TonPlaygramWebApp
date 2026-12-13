# Four in a Row match review

When the final chip has landed and the result appears, choose **Review match**. The view opens on the result. A white dot marks the last drop, gold rings mark the winning line and dashed rings mark open winning squares. The player is red and the rival is blue in both board sizes.

Use **Replay** to watch from the beginning, or pause and scrub to any recorded move. The explanation checks legal drops using the original gravity and four-in-a-row rules. It points out immediate wins, misses, replies, blocks and double threats. It does not rate a move against a deep search.

Choose **Try a different move** to return to the position immediately before the selected drop. Tap a column to play the replacement and take turns for both sides. A win or a draw closes further drops. **Undo** revises the practice line. **Back to review** discards it and restores the selected match position. The close button, Escape and in-app Back return to the same result.

## Match integrity

The game records confirmed positions in memory. AI games record each accepted move. Network games record only accepted server boards after revision and seat validation. Repeated states add no moves. A changed board size, a correction or several missing moves after a reconnect restart the timeline from the confirmed position. The counter counts occupied cells so it keeps the actual move number. If the client receives only a final position, no review button is offered.

The review component reads cloned boards and has no access to the socket, turn setter, scoring, or live renderer. Practice builds a fresh branch of board copies, never rewrites a finished match and sends no network actions. Leaving review cancels playback. A new table, layout change or rematch clears the local recording. Review is shared by the WebGL and fallback views.

Run `npm run test:fourinrow --prefix webapp -- --maxWorkers=1 --minWorkers=1` to exercise moves, online results, history, controls, practice isolation and reset.
