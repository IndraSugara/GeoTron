/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Identitas GeoTron: tema gelap geospasial dengan aksen cyan/teal.
        surface: {
          DEFAULT: '#050c15', // latar aplikasi
          deep: '#03080f', // latar terdalam (peta, input)
          raised: '#0a1624', // card / panel
          overlay: '#122032', // panel di atas card
          border: '#1b2c3f', // garis panel
          line: '#22384f', // garis lebih terang (hover, fokus)
        },
        accent: {
          DEFAULT: '#22d3ee', // aksen utama (aksi, tautan aktif)
          300: '#67e8f9',
          200: '#a5f3fc',
          soft: '#0e7490',
        },
      },
      borderRadius: {
        card: '1rem',
        pill: '9999px',
      },
      fontFamily: {
        sans: [
          'Inter',
          'Plus Jakarta Sans',
          'system-ui',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
        mono: ['ui-monospace', 'Consolas', 'monospace'],
      },
      boxShadow: {
        panel: '0 24px 60px -32px rgba(2, 8, 20, 0.9)',
        'glow-sm':
          '0 0 0 1px rgba(34, 211, 238, 0.25), 0 8px 24px -12px rgba(34, 211, 238, 0.55)',
        'glow-md':
          '0 0 0 1px rgba(34, 211, 238, 0.35), 0 14px 34px -14px rgba(34, 211, 238, 0.7)',
        'inset-line': 'inset 0 1px 0 rgba(255, 255, 255, 0.04)',
      },
      keyframes: {
        'pulse-glow': {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.45', transform: 'scale(0.82)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'pulse-glow': 'pulse-glow 2.4s ease-in-out infinite',
        float: 'float 6s ease-in-out infinite',
        'fade-up': 'fade-up 0.35s ease-out both',
      },
    },
  },
  plugins: [],
}
