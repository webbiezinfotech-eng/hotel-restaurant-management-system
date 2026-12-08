/** Brand colours come from CSS variables so they can be changed from Settings (white-label). */
const shade = n => `rgb(var(--brand-${n}) / <alpha-value>)`
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Manrope', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        brand: { 50: shade(50), 100: shade(100), 200: shade(200), 300: shade(300), 400: shade(400), 500: shade(500), 600: shade(600), 700: shade(700), 800: shade(800), 900: shade(900) },
        ink: { 50: '#f7f7f5', 100: '#efefec', 200: '#e3e3df', 300: '#cfcfc9', 400: '#a3a39c', 500: '#76766f', 600: '#57574f', 700: '#3d3d37', 800: '#26261f', 900: '#18181b', 950: '#101012' },
      },
      boxShadow: {
        card: '0 1px 2px rgba(16,16,18,.04), 0 0 0 1px rgba(16,16,18,.05)',
        pop: '0 12px 32px -8px rgba(16,16,18,.18), 0 0 0 1px rgba(16,16,18,.06)',
      },
      borderRadius: { xl: '0.875rem' },
    },
  },
  plugins: [],
}
