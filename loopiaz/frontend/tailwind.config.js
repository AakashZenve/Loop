/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        loopiaz: {
          blue: '#1d4ed8',      // Royal Blue matching "Join Loopiaz" & "Create your free page"
          blueLight: '#e8f0fe', // Light Ice Blue background
          blueBadge: '#2563eb',
          lime: '#bef264',      // Vibrant Lime button #bef264
          limeDark: '#a3e635',  // Tagline Lime Green
          yellow: '#facc15',    // Logo yellow
          orange: '#ea580c',    // Logo orange-red
          dark: '#0f172a',      // Primary dark text
          grayText: '#64748b',  // Subtle subheadings
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
