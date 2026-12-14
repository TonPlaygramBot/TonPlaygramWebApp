# Revolucion camera and session checks

Run `node --test --test-isolation=none test/tirana27-revolucion-{camera-boom,session-camera,city-continuity}.test.mjs webapp/src/games/tiranastreets-november/revolucion/cameraContinuity.test.mjs` from the root in Bash. Run `npm run test:navigation --prefix webapp -- Revolucion.navigation SessionLook ViewControls.navigation` for the React checks.

On a device, try orbit view at a low pitch. Slowly pinch near maximum zoom and repeat beside a building. Check that the camera clears Turi smoothly and turning still tracks the finger. Background the page while moving and return. Resume must require a fresh input after existing momentum fades.

The WebGL loss test uses a simulated canvas event and a replacement renderer. On hardware, check that retry restores the same walk paused, including the current location, or the existing results panel for a finished session. This recovery depends on the page still being alive. It does not persist a walk across a browser reload.
