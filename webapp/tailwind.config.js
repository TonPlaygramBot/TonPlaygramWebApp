export default {
  content: {relative: true, files: [
    './index.html',
    './src/**/*.{js,jsx,ts,tsx}',
    // These generated modules contain only packed meshes, textures and audio.
    // Parsing their long numeric arrays as possible utility classes stalls builds.
    '!./src/pages/Games/shared/cueReachMeshes.ts',
    '!./src/games/tirana-regional-detail/kitData.ts',
    '!./src/pages/Games/poolRoyaleShowoodSamples.js',
    '!./src/games/tabletennis/preview/packed.ts',
    '!./src/games/tennis/assets.ts',
    '!./src/assets/{coreSoundData,giftLaughBombSound,soundData}.js'
  ]},
  theme: {
      extend: {
        colors: {
          // Futuristic neon theme
          background: '#050f1a',        // Dark navy background
          surface: '#050f1a',           // Panels use same dark tone
          border: '#00f7ff',            // Glowing cyan borders
          primary: '#00f7ff',           // Button base in electric blue
          'primary-hover': '#66fcff',   // Lighter hover effect
          text: '#facc15',              // Gold price-style text
          subtext: '#fde047',           // Slightly dimmed gold
          accent: '#00f7ff',            // Accent color
          brand: {
            gold: '#facc15',            // Yellow highlight
            black: '#000000'
          }
        },
        fontFamily: {
          sans: ['"Luckiest Guy"', '"Comic Sans MS"', 'cursive']
        }
      }
    },
    plugins: []
  };
