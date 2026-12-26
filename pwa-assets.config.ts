import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Wie "minimal-2023", aber iPhone- und Android-Symbol ohne Rand: Die Geräte runden die Ecken selbst ab.
const fullSize = { padding: 0, resizeOptions: { background: '#050d22' } };

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, ...fullSize },
    apple: { ...minimal2023Preset.apple, ...fullSize },
  },
  images: ['public/logo.svg'],
});
