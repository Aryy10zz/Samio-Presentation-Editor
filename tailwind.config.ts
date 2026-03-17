import type { Config } from 'tailwindcss'

const config: Config = {
    darkMode: 'class',
    content: [
        './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
        './src/components/**/*.{js,ts,jsx,tsx,mdx}',
        './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    ],
    theme: {
        extend: {
            colors: {
                accent: {
                    DEFAULT: '#DC2626',
                    dark: '#B91C1C',
                    light: '#EF4444',
                },
                surface: {
                    DEFAULT: '#141414',
                    panel: '#1A1A1A',
                    element: '#242424',
                    hover: '#2E2E2E',
                    border: '#333333',
                },
                muted: {
                    DEFAULT: '#6B7280',
                    light: '#9CA3AF',
                },
            },
            fontFamily: {
                sans: ['Inter', 'system-ui', 'sans-serif'],
            },
            boxShadow: {
                'accent': '0 0 0 2px #DC2626',
                'panel': '2px 0 8px rgba(0,0,0,0.4)',
            },
            backgroundImage: {
                'canvas-grid': 'radial-gradient(circle, #333 1px, transparent 1px)',
            },
        },
    },
    plugins: [],
}

export default config
