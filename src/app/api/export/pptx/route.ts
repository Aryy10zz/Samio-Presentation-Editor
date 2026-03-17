/**
 * app/api/export/pptx/route.ts
 *
 * Next.js App Router API route — server-side PPTX export endpoint.
 *
 * POST /api/export/pptx
 *   Body (JSON): { presentation: Presentation }
 *   Response:    PPTX binary with appropriate Content-Type / Content-Disposition headers
 *
 * This runs exclusively on the server, so pptxgenjs can use its Node.js
 * code path without any browser-compat shims.
 */

export const runtime = 'nodejs'   // explicit: never run on the Edge runtime

import { NextRequest, NextResponse } from 'next/server'
import { exportPresentationToPptx } from '@/services/export/pptxExporter'
import type { Presentation } from '@/document/presentationSchema'

export async function POST(req: NextRequest) {
    let presentation: Presentation

    try {
        const body = await req.json()
        presentation = body.presentation as Presentation

        if (!presentation || !Array.isArray(presentation.slides)) {
            return NextResponse.json(
                { error: 'Invalid presentation payload.' },
                { status: 400 }
            )
        }
    } catch {
        return NextResponse.json(
            { error: 'Failed to parse request body.' },
            { status: 400 }
        )
    }

    try {
        const arrayBuffer = await exportPresentationToPptx(presentation)

        // Derive a safe filename from the presentation title
        const rawTitle = (presentation.title ?? 'presentation').trim()
        const safeFilename = rawTitle.replace(/[^\w\s-]/g, '').replace(/\s+/g, '_') || 'presentation'

        return new NextResponse(arrayBuffer, {
            status: 200,
            headers: {
                'Content-Type':
                    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
                'Content-Disposition': `attachment; filename="${safeFilename}.pptx"`,
                'Content-Length': String(arrayBuffer.byteLength),
            },
        })
    } catch (err) {
        console.error('[/api/export/pptx] Export failed:', err)
        return NextResponse.json(
            { error: 'PPTX generation failed on the server.' },
            { status: 500 }
        )
    }
}
