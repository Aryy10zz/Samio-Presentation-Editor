// Template definitions for the MyPowerPoint app
// Each template has one or more slides with background colors and pre-built Fabric.js object arrays

export interface TemplateSlide {
    background: string
    objects: object[]
}

export interface Template {
    id: string
    name: string
    category: 'Business Process' | 'Tech Product'
    description: string
    previewColor: string
    slides: TemplateSlide[]
}

// ──── Helpers ────────────────────────────────────────────────────
const txt = (
    text: string,
    left: number,
    top: number,
    opts: Record<string, unknown> = {}
) => ({
    type: 'textbox',
    version: '5.3.0',
    left,
    top,
    width: opts.width ?? 600,
    fontSize: opts.fontSize ?? 18,
    fontFamily: opts.fontFamily ?? 'Inter',
    fontWeight: opts.fontWeight ?? 'normal',
    fill: opts.fill ?? '#F9FAFB',
    text,
    splitByGrapheme: false,
    textAlign: opts.textAlign ?? 'left',
    ...opts,
})

const rect = (
    left: number,
    top: number,
    width: number,
    height: number,
    opts: Record<string, unknown> = {}
) => ({
    type: 'rect',
    version: '5.3.0',
    left,
    top,
    width,
    height,
    fill: opts.fill ?? '#DC2626',
    rx: opts.rx ?? 4,
    ry: opts.ry ?? 4,
    stroke: opts.stroke ?? 'transparent',
    strokeWidth: opts.strokeWidth ?? 0,
    ...opts,
})

const circle = (
    left: number,
    top: number,
    radius: number,
    opts: Record<string, unknown> = {}
) => ({
    type: 'circle',
    version: '5.3.0',
    left,
    top,
    radius,
    fill: opts.fill ?? '#DC2626',
    stroke: opts.stroke ?? 'transparent',
    strokeWidth: opts.strokeWidth ?? 0,
    ...opts,
})

const line = (
    points: [number, number, number, number],
    opts: Record<string, unknown> = {}
) => ({
    type: 'line',
    version: '5.3.0',
    x1: points[0],
    y1: points[1],
    x2: points[2],
    y2: points[3],
    stroke: opts.stroke ?? '#DC2626',
    strokeWidth: opts.strokeWidth ?? 2,
    fill: 'transparent',
    ...opts,
})

// ──── Template 1: Executive Summary ──────────────────────────────
const executiveSummary: Template = {
    id: 'executive-summary',
    name: 'Executive Summary',
    category: 'Business Process',
    description: 'Title slide with 3-column KPI cards for business overviews.',
    previewColor: '#1E293B',
    slides: [
        {
            background: '#0F172A',
            objects: [
                // Red accent bar
                rect(0, 0, 8, 540, { fill: '#DC2626', rx: 0, ry: 0 }),
                // Main title
                txt('Executive Summary', 60, 80, {
                    fontSize: 48,
                    fontWeight: '700',
                    fill: '#F8FAFC',
                    width: 620,
                }),
                // Subtitle
                txt('Q4 2025 Business Performance Review', 60, 155, {
                    fontSize: 20,
                    fill: '#94A3B8',
                    width: 620,
                }),
                // Divider
                rect(60, 210, 400, 2, { fill: '#DC2626', rx: 0 }),
                // KPI Card 1
                rect(60, 250, 200, 120, { fill: '#1E293B', rx: 8 }),
                txt('Revenue', 80, 272, { fontSize: 13, fill: '#94A3B8', width: 160 }),
                txt('$4.2M', 80, 296, { fontSize: 28, fontWeight: '700', fill: '#F8FAFC', width: 160 }),
                txt('↑ 18% YoY', 80, 338, { fontSize: 13, fill: '#4ADE80', width: 160 }),
                // KPI Card 2
                rect(280, 250, 200, 120, { fill: '#1E293B', rx: 8 }),
                txt('New Clients', 300, 272, { fontSize: 13, fill: '#94A3B8', width: 160 }),
                txt('340', 300, 296, { fontSize: 28, fontWeight: '700', fill: '#F8FAFC', width: 160 }),
                txt('↑ 24% YoY', 300, 338, { fontSize: 13, fill: '#4ADE80', width: 160 }),
                // KPI Card 3
                rect(500, 250, 200, 120, { fill: '#1E293B', rx: 8 }),
                txt('NPS Score', 520, 272, { fontSize: 13, fill: '#94A3B8', width: 160 }),
                txt('72', 520, 296, { fontSize: 28, fontWeight: '700', fill: '#F8FAFC', width: 160 }),
                txt('↑ 5 pts', 520, 338, { fontSize: 13, fill: '#4ADE80', width: 160 }),
                // Footer
                txt('Confidential — For Internal Use Only', 60, 480, {
                    fontSize: 11,
                    fill: '#475569',
                    width: 640,
                }),
            ],
        },
    ],
}

// ──── Template 2: Process Flow ────────────────────────────────────
const processFlow: Template = {
    id: 'process-flow',
    name: 'Process Flow',
    category: 'Business Process',
    description: '5-step horizontal swimlane flow with connector arrows.',
    previewColor: '#1E1E2E',
    slides: [
        {
            background: '#111827',
            objects: [
                txt('Business Process Flow', 40, 30, {
                    fontSize: 32,
                    fontWeight: '700',
                    fill: '#F9FAFB',
                    width: 700,
                }),
                txt('End-to-End Workflow Overview', 40, 78, {
                    fontSize: 16,
                    fill: '#6B7280',
                    width: 500,
                }),
                // Step boxes
                ...[
                    ['1', 'Identify', 'Define scope & stakeholders', 60],
                    ['2', 'Plan', 'Set timeline & resources', 200],
                    ['3', 'Execute', 'Implement & coordinate', 340],
                    ['4', 'Review', 'QA & approval process', 480],
                    ['5', 'Deploy', 'Launch & monitor', 620],
                ].flatMap(([num, title, desc, leftPos]) => [
                    rect(Number(leftPos), 140, 120, 80, { fill: '#1F2937', rx: 8 }),
                    rect(Number(leftPos), 140, 120, 6, { fill: '#DC2626', rx: 4 }),
                    txt(String(num), Number(leftPos) + 8, 156, {
                        fontSize: 11,
                        fill: '#DC2626',
                        fontWeight: '700',
                        width: 20,
                    }),
                    txt(String(title), Number(leftPos) + 8, 170, {
                        fontSize: 14,
                        fontWeight: '600',
                        fill: '#F9FAFB',
                        width: 110,
                    }),
                    txt(String(desc), Number(leftPos) + 8, 192, {
                        fontSize: 10,
                        fill: '#9CA3AF',
                        width: 110,
                    }),
                ]),
                // Connector arrows
                ...[180, 320, 460, 600].map((x) =>
                    rect(x, 175, 20, 8, { fill: '#DC2626', rx: 2 })
                ),
                // Description section
                rect(60, 255, 700, 1, { fill: '#374151', rx: 0 }),
                txt(
                    'Each phase includes checkpoints, stakeholder sign-offs, and documented deliverables to ensure quality and accountability throughout the lifecycle.',
                    60,
                    275,
                    { fontSize: 14, fill: '#9CA3AF', width: 700 }
                ),
            ],
        },
    ],
}

// ──── Template 3: SWOT Analysis ───────────────────────────────────
const swotAnalysis: Template = {
    id: 'swot-analysis',
    name: 'SWOT Analysis',
    category: 'Business Process',
    description: '2×2 color-coded SWOT quadrant grid.',
    previewColor: '#111827',
    slides: [
        {
            background: '#111827',
            objects: [
                txt('SWOT Analysis', 40, 20, {
                    fontSize: 32,
                    fontWeight: '700',
                    fill: '#F9FAFB',
                    width: 700,
                }),
                txt('Strategic Assessment Matrix', 40, 65, {
                    fontSize: 16,
                    fill: '#6B7280',
                    width: 500,
                }),
                // Strengths quadrant
                rect(40, 100, 340, 190, { fill: '#14532D', rx: 8 }),
                txt('S  Strengths', 60, 115, { fontSize: 16, fontWeight: '700', fill: '#4ADE80', width: 300 }),
                txt('• Strong brand recognition\n• Experienced leadership\n• Proprietary technology\n• Global distribution network', 60, 145, {
                    fontSize: 13,
                    fill: '#D1FAE5',
                    width: 300,
                }),
                // Weaknesses quadrant
                rect(400, 100, 340, 190, { fill: '#7C2D12', rx: 8 }),
                txt('W  Weaknesses', 420, 115, { fontSize: 16, fontWeight: '700', fill: '#FB923C', width: 300 }),
                txt('• High operational costs\n• Limited mobile presence\n• Slow iteration cycles\n• Talent acquisition gaps', 420, 145, {
                    fontSize: 13,
                    fill: '#FED7AA',
                    width: 300,
                }),
                // Opportunities quadrant
                rect(40, 305, 340, 190, { fill: '#1E3A5F', rx: 8 }),
                txt('O  Opportunities', 60, 320, { fontSize: 16, fontWeight: '700', fill: '#60A5FA', width: 300 }),
                txt('• Emerging markets in APAC\n• AI-driven product expansion\n• Strategic partnerships\n• Regulatory tailwinds', 60, 350, {
                    fontSize: 13,
                    fill: '#BFDBFE',
                    width: 300,
                }),
                // Threats quadrant
                rect(400, 305, 340, 190, { fill: '#3B1A4A', rx: 8 }),
                txt('T  Threats', 420, 320, { fontSize: 16, fontWeight: '700', fill: '#C084FC', width: 300 }),
                txt('• Increased competition\n• Data privacy regulations\n• Economic uncertainty\n• Supply chain disruptions', 420, 350, {
                    fontSize: 13,
                    fill: '#E9D5FF',
                    width: 300,
                }),
            ],
        },
    ],
}

// ──── Template 4: Product Pitch ───────────────────────────────────
const productPitch: Template = {
    id: 'product-pitch',
    name: 'Product Pitch',
    category: 'Tech Product',
    description: 'Hero layout for announcing a new tech product.',
    previewColor: '#0D0D1A',
    slides: [
        {
            background: '#0D0D1A',
            objects: [
                // Background accent rectangle
                rect(500, 0, 300, 540, { fill: '#1A0A22', rx: 0 }),
                rect(500, 0, 4, 540, { fill: '#DC2626', rx: 0 }),
                // Eyebrow tag
                rect(40, 60, 160, 28, { fill: '#DC2626', rx: 4 }),
                txt('NEW PRODUCT LAUNCH', 48, 68, { fontSize: 11, fontWeight: '700', fill: '#fff', width: 150 }),
                // Main headline
                txt('Redefine\nHow Teams\nCollaborate', 40, 110, {
                    fontSize: 48,
                    fontWeight: '800',
                    fill: '#F9FAFB',
                    width: 440,
                    lineHeight: 1.15,
                }),
                // Sub-headline
                txt('An AI-powered workspace that adapts to your team\'s workflow in real time.', 40, 310, {
                    fontSize: 16,
                    fill: '#9CA3AF',
                    width: 420,
                }),
                // Feature bullets
                ...[
                    ['🤖', 'AI-Powered Suggestions'],
                    ['⚡', 'Real-Time Collaboration'],
                    ['🔒', 'Enterprise-Grade Security'],
                ].flatMap(([icon, label], i) => [
                    txt(`${icon}  ${label}`, 40, 370 + i * 34, {
                        fontSize: 14,
                        fill: '#E5E7EB',
                        width: 400,
                    }),
                ]),
                // Mock product window
                rect(520, 80, 220, 160, { fill: '#1F1F2E', rx: 10, stroke: '#333', strokeWidth: 1 }),
                rect(520, 80, 220, 24, { fill: '#252535', rx: 10 }),
                circle(536, 92, 5, { fill: '#EF4444' }),
                circle(552, 92, 5, { fill: '#F59E0B' }),
                circle(568, 92, 5, { fill: '#10B981' }),
                rect(530, 118, 200, 12, { fill: '#374151', rx: 3 }),
                rect(530, 138, 150, 10, { fill: '#1F2937', rx: 3 }),
                rect(530, 156, 180, 10, { fill: '#1F2937', rx: 3 }),
                rect(530, 174, 120, 10, { fill: '#1F2937', rx: 3 }),
                rect(530, 200, 60, 24, { fill: '#DC2626', rx: 4 }),
                txt('Get Started', 535, 208, { fontSize: 10, fill: '#fff', width: 60, fontWeight: '600' }),

                // Stats row
                ...[
                    ['500K+', 'Active Users'],
                    ['99.9%', 'Uptime SLA'],
                    ['< 50ms', 'Latency'],
                ].flatMap(([val, label], i) => [
                    txt(String(val), 520 + i * 80, 310, {
                        fontSize: 20,
                        fontWeight: '700',
                        fill: '#DC2626',
                        width: 75,
                        textAlign: 'center',
                    }),
                    txt(String(label), 520 + i * 80, 336, {
                        fontSize: 10,
                        fill: '#6B7280',
                        width: 75,
                        textAlign: 'center',
                    }),
                ]),
            ],
        },
    ],
}

// ──── Template 5: Tech Roadmap ────────────────────────────────────
const techRoadmap: Template = {
    id: 'tech-roadmap',
    name: 'Tech Roadmap',
    category: 'Tech Product',
    description: 'Horizontal timeline with milestone markers and cards.',
    previewColor: '#0A0A14',
    slides: [
        {
            background: '#0A0A14',
            objects: [
                txt('Product Roadmap 2025', 40, 25, {
                    fontSize: 32,
                    fontWeight: '700',
                    fill: '#F9FAFB',
                    width: 700,
                }),
                txt('Engineering & Feature Delivery Timeline', 40, 68, {
                    fontSize: 16,
                    fill: '#6B7280',
                    width: 600,
                }),
                // Timeline line
                rect(60, 200, 680, 3, { fill: '#DC2626', rx: 2 }),
                // Milestone markers + cards
                ...[
                    { q: 'Q1', title: 'Foundation', items: 'Auth & Infra\nCI/CD Pipeline\nDesign System', left: 60 },
                    { q: 'Q2', title: 'Core MVP', items: 'Canvas Engine\nReal-time Sync\nAPI v1', left: 220 },
                    { q: 'Q3', title: 'Growth', items: 'AI Features\nMobile App\nAnalytics', left: 390 },
                    { q: 'Q4', title: 'Scale', items: 'Enterprise Tier\nIntegrations\nGlobal CDN', left: 560 },
                ].flatMap(({ q, title, items, left }) => [
                    // Milestone circle
                    circle(left + 50, 195, 12, { fill: '#DC2626', stroke: '#FF6B6B', strokeWidth: 2 }),
                    txt(q, left + 42, 189, { fontSize: 10, fill: '#fff', fontWeight: '700', width: 24 }),
                    // Card
                    rect(left, 230, 140, 120, { fill: '#111827', rx: 8, stroke: '#1F2937', strokeWidth: 1 }),
                    txt(title, left + 10, 245, { fontSize: 15, fontWeight: '700', fill: '#F9FAFB', width: 125 }),
                    txt(items, left + 10, 270, { fontSize: 11, fill: '#9CA3AF', width: 125 }),
                    // Connector line
                    rect(left + 50, 207, 2, 23, { fill: '#DC2626', rx: 1 }),
                ]),
                // Legend
                rect(60, 375, 10, 10, { fill: '#DC2626', rx: 2 }),
                txt('Milestone', 77, 375, { fontSize: 12, fill: '#9CA3AF', width: 100 }),
                rect(60, 400, 680, 1, { fill: '#1F2937', rx: 0 }),
                txt('Timeline is subject to change. All dates are target estimates.', 60, 416, {
                    fontSize: 11,
                    fill: '#4B5563',
                    width: 680,
                }),
            ],
        },
    ],
}

export const TEMPLATES: Template[] = [
    executiveSummary,
    processFlow,
    swotAnalysis,
    productPitch,
    techRoadmap,
]
