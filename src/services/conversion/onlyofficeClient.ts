/**
 * src/services/conversion/onlyofficeClient.ts
 *
 * OnlyOfficeClient — HTTP client for the ONLYOFFICE Document Server conversion API.
 *
 * ONLYOFFICE Document Server exposes a `/ConvertService.ashx` endpoint that
 * accepts PPTX/DOCX/XLSX files and converts them between formats.
 *
 * Setup (local Docker):
 *   docker run -i -t -d -p 8088:80 onlyoffice/documentserver
 *
 * Environment variables (add to .env.local):
 *   ONLYOFFICE_SERVER_URL=http://localhost:8088
 *   ONLYOFFICE_JWT_SECRET=your_jwt_secret   # optional, matches DS config
 *
 * For a detailed API reference see:
 *   https://api.onlyoffice.com/editors/conversionapi
 */

// ─── Types ────────────────────────────────────────────────────────────────────

/** Supported input/output formats understood by ONLYOFFICE ConvertService. */
export type OnlyOfficeFormat =
    | 'pptx' | 'ppt' | 'odp'  // presentations
    | 'docx' | 'doc' | 'odt'  // documents
    | 'xlsx' | 'xls' | 'ods'  // spreadsheets
    | 'pdf'  | 'png' | 'jpg'  // exports

/** Request body shape for the ConvertService.ashx endpoint. */
export interface ConversionRequest {
    /** Full URL where the Document Server can download the source file. */
    url: string
    /** Source file format (e.g. 'pptx'). */
    fromFormat: OnlyOfficeFormat
    /** Target file format (e.g. 'pdf'). */
    toFormat: OnlyOfficeFormat
    /** Unique conversion ID — lets the DS track async jobs. */
    key: string
    /** Set to true when you want to poll for async completion. */
    async?: boolean
}

/** Response shape from the ConvertService.ashx endpoint. */
export interface ConversionResponse {
    /** True when the conversion finished synchronously. */
    endConvert: boolean
    /** 0–100 — conversion progress percentage. */
    percent: number
    /** Download URL for the converted file (available when `endConvert === true`). */
    fileUrl?: string
    /** Human-readable error description when conversion failed. */
    error?: string
    /** Numeric error code from ONLYOFFICE. */
    errorCode?: number
}

/** Result returned to callers after a completed conversion. */
export interface ConversionResult {
    /** Whether the conversion completed successfully. */
    success: boolean
    /** URL from which the converted file can be downloaded. */
    fileUrl?: string
    /** Error message if the conversion failed. */
    error?: string
}

// ─── Client ───────────────────────────────────────────────────────────────────

export class OnlyOfficeClient {
    private readonly serverUrl: string
    private readonly jwtSecret?: string

    /**
     * @param serverUrl  Base URL of the ONLYOFFICE Document Server,
     *                   e.g. `http://localhost:8088`. Falls back to the
     *                   `ONLYOFFICE_SERVER_URL` environment variable.
     */
    constructor(
        serverUrl?: string,
        jwtSecret?: string
    ) {
        this.serverUrl = (
            serverUrl ??
            process.env.ONLYOFFICE_SERVER_URL ??
            'http://localhost:8088'
        ).replace(/\/$/, '') // strip trailing slash

        this.jwtSecret = jwtSecret ?? process.env.ONLYOFFICE_JWT_SECRET
    }

    // ── Health check ──────────────────────────────────────────────────────────

    /**
     * Checks whether the Document Server is reachable.
     * Resolves to `true` on 200 OK, `false` otherwise.
     */
    async isAvailable(): Promise<boolean> {
        try {
            const res = await fetch(`${this.serverUrl}/healthcheck`, {
                method: 'GET',
                signal: AbortSignal.timeout(5000),
            })
            return res.ok
        } catch {
            return false
        }
    }

    // ── Conversion ────────────────────────────────────────────────────────────

    /**
     * Request a synchronous format conversion from the Document Server.
     *
     * The caller is responsible for making the source file available at a
     * publicly reachable `url` (the DS pulls the file itself).
     *
     * @param request  Conversion parameters including source URL and formats.
     * @returns        Result with the converted file URL or an error.
     */
    async convert(request: ConversionRequest): Promise<ConversionResult> {
        const endpoint = `${this.serverUrl}/ConvertService.ashx`

        const body = {
            async: false,
            filetype: request.fromFormat,
            outputtype: request.toFormat,
            key: request.key,
            url: request.url,
        }

        const headers: HeadersInit = {
            'Accept': 'application/json',
            'Content-Type': 'application/json',
        }

        if (this.jwtSecret) {
            // ONLYOFFICE supports JWT auth — token generation is simplified here.
            // In production, use a proper JWT library (e.g. `jose`) to sign the body.
            headers['Authorization'] = `Bearer ${this._buildSimpleToken(body)}`
        }

        let response: Response
        try {
            response = await fetch(endpoint, {
                method: 'POST',
                headers,
                body: JSON.stringify(body),
            })
        } catch (err) {
            return {
                success: false,
                error: `Network error reaching ONLYOFFICE server: ${(err as Error).message}`,
            }
        }

        if (!response.ok) {
            return {
                success: false,
                error: `ONLYOFFICE server returned HTTP ${response.status}`,
            }
        }

        let data: ConversionResponse
        try {
            data = await response.json() as ConversionResponse
        } catch {
            return { success: false, error: 'Failed to parse ONLYOFFICE response JSON' }
        }

        if (data.errorCode !== undefined && data.errorCode !== 0) {
            return {
                success: false,
                error: data.error ?? `ONLYOFFICE error code ${data.errorCode}`,
            }
        }

        if (!data.endConvert || !data.fileUrl) {
            return {
                success: false,
                error: 'Conversion did not complete synchronously',
            }
        }

        return { success: true, fileUrl: data.fileUrl }
    }

    /**
     * Download a file from a URL (e.g. the converted output from ONLYOFFICE)
     * and return its content as an `ArrayBuffer`.
     */
    async downloadFile(url: string): Promise<ArrayBuffer> {
        const res = await fetch(url)
        if (!res.ok) {
            throw new Error(`Failed to download converted file: HTTP ${res.status}`)
        }
        return res.arrayBuffer()
    }

    // ── Private helpers ───────────────────────────────────────────────────────

    /**
     * Build a minimal bearer token.
     * In production replace with a proper JWT signing implementation.
     * ONLYOFFICE expects the payload Base64-encoded as a HS256 JWT.
     */
    private _buildSimpleToken(payload: object): string {
        const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url')
        return `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${encoded}.unsigned`
    }
}

/** Default singleton — reads server URL from environment variables. */
export const onlyOfficeClient = new OnlyOfficeClient()
