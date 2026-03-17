'use client'

import React from 'react'
import { usePresenterStore } from '@/store/slideStore'
import { TEMPLATES } from '@/lib/templates'
import { X } from 'lucide-react'

const CATEGORY_COLORS: Record<string, string> = {
    'Business Process': '#2563EB',
    'Tech Product': '#7C3AED',
}

export default function TemplateModal() {
    const { templateModalOpen, setTemplateModalOpen, loadTemplate } = usePresenterStore()

    if (!templateModalOpen) return null

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center"
            style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }}
            onClick={() => setTemplateModalOpen(false)}
        >
            <div
                className="relative bg-surface-panel border border-surface-border rounded-2xl shadow-2xl w-full max-w-3xl max-h-[85vh] overflow-hidden flex flex-col"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-surface-border">
                    <div>
                        <h2 className="text-lg font-bold text-white">Template Library</h2>
                        <p className="text-sm text-gray-400 mt-0.5">Choose a template to get started quickly</p>
                    </div>
                    <button
                        onClick={() => setTemplateModalOpen(false)}
                        className="p-2 rounded-lg hover:bg-surface-hover text-gray-400 hover:text-white transition-colors"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Template grid */}
                <div className="overflow-y-auto p-6">
                    {/* Business Process */}
                    <div className="mb-6">
                        <div className="flex items-center gap-2 mb-3">
                            <div
                                className="px-2 py-0.5 rounded text-xs font-semibold text-white"
                                style={{ background: CATEGORY_COLORS['Business Process'] }}
                            >
                                Business Process
                            </div>
                            <div className="h-px flex-1 bg-surface-border" />
                        </div>
                        <div className="grid grid-cols-3 gap-4">
                            {TEMPLATES.filter((t) => t.category === 'Business Process').map((tpl) => (
                                <TemplateCard key={tpl.id} template={tpl} onSelect={loadTemplate} />
                            ))}
                        </div>
                    </div>

                    {/* Tech Product */}
                    <div>
                        <div className="flex items-center gap-2 mb-3">
                            <div
                                className="px-2 py-0.5 rounded text-xs font-semibold text-white"
                                style={{ background: CATEGORY_COLORS['Tech Product'] }}
                            >
                                Tech Product
                            </div>
                            <div className="h-px flex-1 bg-surface-border" />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            {TEMPLATES.filter((t) => t.category === 'Tech Product').map((tpl) => (
                                <TemplateCard key={tpl.id} template={tpl} onSelect={loadTemplate} />
                            ))}
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-3 border-t border-surface-border bg-surface/50">
                    <p className="text-xs text-gray-500">
                        Templates will replace your current slides. Make sure to save your work first.
                    </p>
                </div>
            </div>
        </div>
    )
}

function TemplateCard({
    template,
    onSelect,
}: {
    template: (typeof TEMPLATES)[0]
    onSelect: (id: string) => void
}) {
    return (
        <button
            onClick={() => onSelect(template.id)}
            className="template-card text-left rounded-xl border border-surface-border overflow-hidden group"
        >
            {/* Preview */}
            <div
                className="w-full aspect-video flex items-center justify-center relative overflow-hidden"
                style={{ background: template.previewColor }}
            >
                {/* Abstract representation */}
                <div className="w-full h-full p-3 flex flex-col gap-1.5 opacity-60">
                    <div className="h-3 bg-accent rounded w-1/2" />
                    <div className="h-2 bg-gray-600 rounded w-3/4" />
                    <div className="flex-1 flex gap-1.5 mt-1">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="flex-1 bg-gray-700/60 rounded" />
                        ))}
                    </div>
                </div>
                {/* Hover overlay */}
                <div className="absolute inset-0 bg-accent/10 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <span className="text-white font-semibold text-sm bg-accent px-4 py-1.5 rounded-full opacity-0 group-hover:opacity-100 transition-all transform translate-y-1 group-hover:translate-y-0">
                        Use Template
                    </span>
                </div>
            </div>

            {/* Info */}
            <div className="p-3 bg-surface-element group-hover:bg-surface-hover transition-colors">
                <p className="text-sm font-semibold text-white">{template.name}</p>
                <p className="text-xs text-gray-400 mt-0.5 line-clamp-2">{template.description}</p>
            </div>
        </button>
    )
}
