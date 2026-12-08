const c = (v) => `rgb(var(${v}) / <alpha-value>)`
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: { brand: c('--brand'), accent: c('--accent'), bg: c('--bg'), surface: c('--surface'), ink: c('--ink'), muted: c('--muted'), line: c('--line') },
      borderRadius: { app: 'var(--radius)' },
      fontFamily: { sans: ['var(--font)', 'system-ui', 'sans-serif'] },
      keyframes: {
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-14px)' } },
        shimmer: { '0%': { backgroundPosition: '0% 50%' }, '100%': { backgroundPosition: '200% 50%' } },
      },
      animation: { float: 'float 6s ease-in-out infinite', shimmer: 'shimmer 6s linear infinite' },
    },
  },
  plugins: [],
}
