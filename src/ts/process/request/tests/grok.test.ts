import { describe, expect, it, vi, beforeEach } from 'vitest'
import { GrokModels } from 'src/ts/model/providers/grok'
import { LLMFormat, LLMProvider, ProviderNames } from 'src/ts/model/types'

const mocks = vi.hoisted(() => ({
    db: {
        reasoningEffort: 2,
        seperateParametersEnabled: false,
        seperateParametersByModel: false,
        seperateParameters: {},
        applyAdditionalParamsToAll: false,
        additionalParams: [],
        characters: [],
    },
    recordedUsage: null as any,
}))

vi.mock('src/ts/storage/database.svelte', () => ({
    getDatabase: () => mocks.db,
}))

vi.mock('src/ts/stores.svelte', () => ({
    DBState: { get db() { return mocks.db } },
    selectedCharID: { subscribe: (fn: any) => { fn(0); return () => {} } },
}))

vi.mock('../openrouterExtras', () => ({
    recordOpenRouterUsage: (chatId: string, usage: any) => {
        mocks.recordedUsage = { chatId, usage }
    },
}))

vi.mock('../../stringlize', () => ({
    unstringlizeChat: (text: string) => text,
}))

import { requestGrok } from '../grok'
// @ts-ignore
import { buildGrokHistoryAndPrompt } from '../../../../../server/grokAgent.cjs'

describe('Grok provider and agent bridge', () => {
    beforeEach(() => {
        mocks.db.reasoningEffort = 2
        mocks.recordedUsage = null
        vi.restoreAllMocks()
    })

    it('registers Grok provider and models without requiring an API key', () => {
        expect(ProviderNames.get(LLMProvider.Grok)).toBe('Grok')
        expect(GrokModels.map((m) => m.id)).toEqual([
            'grok-4.7',
            'grok-4.7-build-fast',
            'grok-4.6',
            'grok-4.5',
        ])
        for (const model of GrokModels) {
            expect(model.provider).toBe(LLMProvider.Grok)
            expect(model.format).toBe(LLMFormat.Grok)
            expect(model.keyIdentifier).toBeUndefined()
        }
    })

    it('formats multi-turn messages, system instructions, and images for the Grok ACP session', () => {
        const { historyLines, finalPromptBlocks } = buildGrokHistoryAndPrompt(
            [
                { role: 'system', content: 'You are Aria.' },
                { role: 'user', content: 'Hello!' },
                { role: 'assistant', content: 'Welcome to the tavern!' },
                {
                    role: 'user',
                    content: 'What is in this picture?',
                    multimodals: [{ type: 'image', base64: 'data:image/jpeg;base64,AAAA' }],
                },
                { role: 'system', content: 'Stay in character.' },
            ],
            false
        )

        expect(historyLines).toHaveLength(3)
        expect(JSON.parse(historyLines[0])).toEqual({
            type: 'user',
            content: [{ type: 'text', text: '<system_instructions>\nYou are Aria.\n</system_instructions>' }],
            prompt_index: 0,
        })
        expect(JSON.parse(historyLines[1])).toEqual({
            type: 'user',
            content: [{ type: 'text', text: 'Hello!' }],
            prompt_index: 1,
        })
        expect(JSON.parse(historyLines[2])).toEqual({
            type: 'assistant',
            content: 'Welcome to the tavern!',
        })

        expect(finalPromptBlocks).toEqual([
            {
                type: 'text',
                text: 'What is in this picture?\n\n<system_instructions>\nStay in character.\n</system_instructions>',
            },
            {
                type: 'image',
                mimeType: 'image/jpeg',
                data: 'AAAA',
            },
        ])
    })

    it('streams thought and text chunks and records usage in requestGrok', async () => {
        const ndjson = [
            JSON.stringify({ type: 'thought', delta: 'Thinking step 1.' }),
            JSON.stringify({ type: 'text', delta: 'Hello ' }),
            JSON.stringify({ type: 'text', delta: 'world!' }),
            JSON.stringify({
                type: 'end',
                stopReason: 'end_turn',
                model: 'grok-4.7',
                usage: {
                    promptTokens: 100,
                    completionTokens: 20,
                    reasoningTokens: 10,
                    cachedTokens: 50,
                    cost: 0.0012,
                    finishReason: 'end_turn',
                },
            }),
        ].join('\n') + '\n'

        const encoder = new TextEncoder()
        const stream = new ReadableStream({
            start(controller) {
                controller.enqueue(encoder.encode(ndjson))
                controller.close()
            },
        })

        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            new Response(stream, { status: 200 })
        )

        const res = await requestGrok({
            aiModel: 'grok-4.7',
            modelInfo: GrokModels[0],
            formated: [{ role: 'user', content: 'Hi' }],
            bias: {},
            useStreaming: true,
            chatId: 'chat-123',
            mode: 'model',
        })

        expect(res.type).toBe('streaming')
        if (res.type === 'streaming') {
            const reader = res.result.getReader()
            const chunks: string[] = []
            while (true) {
                const { done, value } = await reader.read()
                if (done) break
                chunks.push(value['0'])
            }
            expect(chunks.at(-1)).toBe('<Thoughts>\nThinking step 1.\n</Thoughts>\n\nHello world!')
        }
        expect(mocks.recordedUsage).toEqual({
            chatId: 'chat-123',
            usage: {
                promptTokens: 100,
                completionTokens: 20,
                reasoningTokens: 10,
                cachedTokens: 50,
                cost: 0.0012,
                finishReason: 'end_turn',
            },
        })
    })
})
