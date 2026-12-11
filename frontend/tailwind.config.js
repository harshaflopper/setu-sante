/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}', './lib/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: { 50: '#EEF2FB', 100: '#D9E1F5', 200: '#B3C3EB', 300: '#839CDB', 400: '#5373C6', 500: '#2F54B3', 600: '#1F44A0', 700: '#183889', 800: '#132D6F', 900: '#0F2459', 950: '#0A183D' },
        paper: { DEFAULT: '#F5F2EB', 2: '#EDE8DD', line: '#E2DCCF' },
        // Expressive light system (2026-12-10). Token names kept from the dark build so every screen follows:
        // d = surfaces (bg, then containers 1..4), fg = text, hot = urgent red, pr = the one brand colour.
        d: { bg: '#F1F6FB', 1: '#FFFFFF', 2: '#E6EFF7', 3: '#D5E4F1', 4: '#B4CCE0' },
        fg: { DEFAULT: '#0B1F3A', 2: '#3D5068', 3: '#6F8197' },
        hot: { DEFAULT: '#6B7B8F', soft: '#ECF0F4' }, // 'not available': slate, never red (the user ruled red out, 2026-12-11)
        ok: { DEFAULT: '#0B1F3A', 2: '#06152A', soft: '#C6DEF1', ink: '#0B1F3A' }, // was neem green; the user asked for no green (2026-12-10)
        // saffron = "tap here" (2026-12-11: the user asked for colour; black made it unclear what is a button)
        pr: { DEFAULT: '#0B1F3A', 2: '#06152A', soft: '#C6DEF1', ink: '#0B1F3A' },
        // Monsoon Sky (chosen by the user 2026-12-11): cotton sky + monsoon morning for the top bands and marks, ocean night for buttons
        sky: { DEFAULT: '#9AC5E6', light: '#C6DEF1', pale: '#E7F1FA', deep: '#3D7CB8' },
        news: { DEFAULT: '#F2EEE4', ink: '#141414', red: '#C8102E', rule: '#D9D2C2' },
        ink: { DEFAULT: '#17181B', 900: '#17181B', 800: '#24262B', 700: '#383B42', 600: '#52555D', 500: '#6E7179', 400: '#9A9CA3', 300: '#C8C8CB', 200: '#E3E1DC', 100: '#F0EEE9', 50: '#F8F7F3' },
        warn: { DEFAULT: '#A8382B', soft: '#F7E9E6' },
        bad: { DEFAULT: '#C42B1F', soft: '#FBE8E6' },
        night: { DEFAULT: '#070D18', 800: '#0D1626', 700: '#14203A' },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'var(--font-kn)', 'system-ui', 'sans-serif'],
        kn: ['var(--font-kn)', 'var(--font-inter)', 'sans-serif'],
        serifkn: ['var(--font-knserif)', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 1px 0 rgba(23,24,27,.04)',
        lift: '0 8px 30px rgba(16,24,40,.12)',
        glow: '0 0 0 3px rgba(35,70,200,.22)',
        e1: '0 1px 2px rgba(17,19,24,.06), 0 1px 3px rgba(17,19,24,.04)',
        e2: '0 4px 14px rgba(17,19,24,.08), 0 1px 3px rgba(17,19,24,.05)',
        e3: '0 18px 50px rgba(17,19,24,.16), 0 4px 12px rgba(17,19,24,.06)',
        pr: '0 10px 28px rgba(11,31,58,.26)',
      },
      borderRadius: { xl2: '20px', '4xl': '32px' },
      keyframes: {
        shimmer: { '0%': { backgroundPosition: '-400px 0' }, '100%': { backgroundPosition: '400px 0' } },
        ping2: { '0%': { transform: 'scale(.6)', opacity: '.9' }, '100%': { transform: 'scale(2.6)', opacity: '0' } },
        breathe: { '0%,100%': { transform: 'scale(1)' }, '50%': { transform: 'scale(1.06)' } },
        halo: { '0%': { transform: 'scale(1)', opacity: '.55' }, '100%': { transform: 'scale(1.55)', opacity: '0' } },
        eq: { '0%,100%': { transform: 'scaleY(.3)' }, '50%': { transform: 'scaleY(1)' } },
      },
      animation: { halo: 'halo 2.2s cubic-bezier(.2,.6,.3,1) infinite', eq: 'eq 1.1s ease-in-out infinite', breathe: 'breathe 2.4s ease-in-out infinite', shimmer: 'shimmer 1.4s linear infinite', ping2: 'ping2 1.8s cubic-bezier(0,0,.2,1) infinite' },
    },
  },
  plugins: [],
};
