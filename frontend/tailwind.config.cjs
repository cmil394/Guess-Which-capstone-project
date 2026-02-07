/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  corePlugins: { preflight: false }, // keep Bootstrap defaults; optional
  theme: { extend: {
    borderRadius: {
        '5xl': '3rem',   // makes `rounded-5xl` available
      },
    fontFamily: {
        inter: ['Inter', 'sans-serif'],
        andika: ['Andika', 'sans-serif'],
      },
      keyframes: {
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%': { transform: 'translateX(-4px)' },
          '40%': { transform: 'translateX(4px)' },
          '60%': { transform: 'translateX(-3px)' },
          '80%': { transform: 'translateX(3px)' },
        },
      },
      animation: {
        shake: 'shake 0.24s ease-in-out',
      },
            
  } },
  plugins: [],
};