import { LLMFlags, LLMFormat, LLMProvider, LLMTokenizer, GrokParameters, GrokXHighParameters, type LLMModel } from './types'
import { LLMModels } from './modellist'
import { GrokModels } from './providers/grok'

export interface GrokAgentModelInfo {
    id: string
    name: string
    description: string | null
    contextWindow: number
    contextWindows: number[]
    supportsReasoningEffort: boolean
    defaultReasoningEffort: string
    reasoningEfforts: string[]
}

export interface GrokAgentStatus {
    available: boolean
    authenticated: boolean
    version: string | null
    email: string | null
    subscriptionTier: string | null
    authMode: string | null
    defaultModel: string
    models: GrokAgentModelInfo[]
    error: string | null
}

const FALLBACK_GROK_MODELS: GrokAgentModelInfo[] = [
    {
        id: 'grok-4.7',
        name: 'Grok 4.7',
        description: "xAI's latest frontier model",
        contextWindow: 256000,
        contextWindows: [256000, 500000],
        supportsReasoningEffort: true,
        defaultReasoningEffort: 'high',
        reasoningEfforts: ['low', 'medium', 'high', 'xhigh'],
    },
    {
        id: 'grok-4.7-build-fast',
        name: 'Grok 4.7 Fast',
        description: 'Fast variant. 2x the price.',
        contextWindow: 256000,
        contextWindows: [256000, 500000],
        supportsReasoningEffort: true,
        defaultReasoningEffort: 'high',
        reasoningEfforts: ['low', 'medium', 'high', 'xhigh'],
    },
    {
        id: 'grok-4.6',
        name: 'Grok 4.6',
        description: null,
        contextWindow: 256000,
        contextWindows: [256000, 500000],
        supportsReasoningEffort: true,
        defaultReasoningEffort: 'high',
        reasoningEfforts: ['low', 'medium', 'high', 'xhigh'],
    },
    {
        id: 'grok-4.5',
        name: 'Grok 4.5',
        description: null,
        contextWindow: 256000,
        contextWindows: [256000, 500000],
        supportsReasoningEffort: true,
        defaultReasoningEffort: 'high',
        reasoningEfforts: ['low', 'medium', 'high'],
    },
]

let cachedStatus: GrokAgentStatus | null = null
let pendingStatus: Promise<GrokAgentStatus> | null = null

function syncDynamicGrokModels(models: GrokAgentModelInfo[]) {
    for (const m of models) {
        const existing = LLMModels.find((item) => item.id === m.id || item.internalID === m.id)
        if (!existing) {
            const hasXHigh = m.reasoningEfforts?.includes('xhigh')
            const newModel: LLMModel = {
                id: m.id,
                internalID: m.id,
                name: m.name || m.id,
                shortName: m.name || m.id,
                fullName: m.name || m.id,
                provider: LLMProvider.Grok,
                format: LLMFormat.Grok,
                flags: [
                    LLMFlags.hasFullSystemPrompt,
                    LLMFlags.hasImageInput,
                    LLMFlags.hasStreaming,
                    LLMFlags.hasPrefill,
                ],
                parameters: hasXHigh ? GrokXHighParameters : GrokParameters,
                tokenizer: LLMTokenizer.tiktokenO200Base,
                recommended: true,
            }
            LLMModels.push(newModel)
        }
    }
}

export async function getGrokAgentStatus(force = false): Promise<GrokAgentStatus> {
    if (!force && cachedStatus) {
        return cachedStatus
    }
    if (!force && pendingStatus) {
        return pendingStatus
    }

    pendingStatus = (async () => {
        try {
            const res = await fetch('/grok-agent/status', {
                method: 'GET',
                headers: { Accept: 'application/json' },
            })
            if (!res.ok) {
                throw new Error(`HTTP ${res.status}`)
            }
            const data: GrokAgentStatus = await res.json()
            if (Array.isArray(data.models) && data.models.length > 0) {
                syncDynamicGrokModels(data.models)
            } else {
                data.models = FALLBACK_GROK_MODELS
            }
            cachedStatus = data
            return data
        } catch (err: any) {
            const fallback: GrokAgentStatus = {
                available: false,
                authenticated: false,
                version: null,
                email: null,
                subscriptionTier: null,
                authMode: null,
                defaultModel: GrokModels[0].id,
                models: FALLBACK_GROK_MODELS,
                error: err?.message || 'Failed to reach Grok system agent',
            }
            cachedStatus = fallback
            return fallback
        } finally {
            pendingStatus = null
        }
    })()

    return pendingStatus
}

export function getGrokModelMeta(modelId?: string): GrokAgentModelInfo | undefined {
    if (!modelId) return undefined
    const list = cachedStatus?.models ?? FALLBACK_GROK_MODELS
    return list.find((m) => m.id === modelId)
}
