import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
    title: 'MyPowerPoint — Modern Presentation Maker',
    description: 'A sleek, web-based presentation editor with dark mode and rich canvas editing.',
}

export default function RootLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <html lang="en" className="dark">
            <head>
                {/* Google Fonts — all weights needed for the font picker */}
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
                <link
                    href="https://fonts.googleapis.com/css2?family=Roboto:ital,wght@0,400;0,700;1,400&family=Open+Sans:ital,wght@0,400;0,700;1,400&family=Lato:ital,wght@0,400;0,700;1,400&family=Montserrat:ital,wght@0,400;0,700;1,400&family=Nunito:ital,wght@0,400;0,700;1,400&family=Poppins:ital,wght@0,400;0,700;1,400&family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&family=Playfair+Display:ital,wght@0,400;0,700;1,400&family=Raleway:ital,wght@0,400;0,700;1,400&family=Bebas+Neue&display=swap"
                    rel="stylesheet"
                />
            </head>
            <body className="bg-surface text-gray-100 h-screen overflow-hidden">
                {children}
            </body>
        </html>
    )
}
