import { language } from 'src/lang'
import { unstringlizeChat } from '../stringlize'
import { recordOpenRouterUsage } from './openrouterExtras'
import type { RequestDataArgumentExtended, requestDataResponse, StreamResponseChunk } from './request'
import { applyAdditionalParameters, applyParameters, getAdditionalParameters } from './shared'

function formatThinkingOutput(thinking: string, content: string): string {
    return thinking ? `<Thoughts>\n${thinking}\n</Thoughts>\n\n${content}` : content
}

export async function requestGrok(arg: RequestDataArgumentExtended): Promise<requestDataResponse> {
    const formated = arg.formated
    const aiModel = arg.aiModel
    const modelId = arg.modelInfo.internalID || aiModel || 'grok-4.7'

    const params = applyParameters(
        {},
        arg.modelInfo.parameters,
        { reasoning_effort: 'reasoningEffort' },
        arg.mode,
        { modelId: aiModel }
    )

    const rawEffort = params.reasoningEffort
    const reasoningEffort = ['low', 'medium', 'high', 'xhigh'].includes(rawEffort)
        ? rawEffort
        : rawEffort === 'minimal' || rawEffort === 'none'
          ? 'low'
          : 'high'

    let headers: Record<string, string> = {
        'Content-Type': 'application/json',
    }

    let requestBody: Record<string, any> = {
        model: modelId,
        messages: formated,
        reasoningEffort,
        stream: Boolean(arg.useStreaming),
        continue: Boolean(arg.continue),
    }

    requestBody = applyAdditionalParameters(requestBody, headers, getAdditionalParameters(aiModel))

    if (arg.previewBody) {
        return {
            type: 'success',
            result: JSON.stringify({
                url: '/grok-agent/chat',
                headers,
                body: requestBody,
            }),
        }
    }

    if (!arg.useStreaming) {
        requestBody.stream = false
        try {
            const response = await fetch('/grok-agent/chat', {
                method: 'POST',
                headers,
                body: JSON.stringify(requestBody),
                signal: arg.abortSignal,
            })

            const data = await response.json().catch(() => null)
            if (!response.ok || !data?.ok) {
                return {
                    type: 'fail',
                    result: `${language.errors.httpError}${data?.error || response.statusText || response.status}`,
                }
            }

            if (data.usage) {
                recordOpenRouterUsage(arg.chatId, data.usage)
            }

            const combined = formatThinkingOutput(data.thought ?? '', data.text ?? '')
            return {
                type: 'success',
                result: unstringlizeChat(combined, formated, arg.currentChar?.name ?? ''),
                model: aiModel,
            }
        } catch (err: any) {
            if (arg.abortSignal?.aborted) {
                return {
                    type: 'fail',
                    result: 'Aborted',
                }
            }
            return {
                type: 'fail',
                result: `${language.errors.httpError}${err?.message || String(err)}`,
            }
        }
    }

    requestBody.stream = true
    let response: Response
    try {
        response = await fetch('/grok-agent/chat', {
            method: 'POST',
            headers,
            body: JSON.stringify(requestBody),
            signal: arg.abortSignal,
        })
    } catch (err: any) {
        if (arg.abortSignal?.aborted) {
            return {
                type: 'fail',
                result: 'Aborted',
            }
        }
        return {
            type: 'fail',
            result: `${language.errors.httpError}${err?.message || String(err)}`,
        }
    }

    if (!response.ok || !response.body) {
        const text = await response.text().catch(() => '')
        return {
            type: 'fail',
            result: `${language.errors.httpError}${text || response.statusText || response.status}`,
        }
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()

    const readableStream = new ReadableStream<StreamResponseChunk>({
        async start(controller) {
            let buffer = ''
            let thinking = ''
            let content = ''

            const processLine = (line: string) => {
                const trimmed = line.trim()
                if (!trimmed) return
                let event: any
                try {
                    event = JSON.parse(trimmed)
                } catch {
                    return
                }
                if (event.type === 'thought' && typeof event.delta === 'string') {
                    thinking += event.delta
                    controller.enqueue({
                        '0': formatThinkingOutput(thinking, content),
                    })
                } else if (event.type === 'text' && typeof event.delta === 'string') {
                    content += event.delta
                    controller.enqueue({
                        '0': formatThinkingOutput(thinking, content),
                    })
                } else if (event.type === 'end') {
                    if (event.usage) {
                        recordOpenRouterUsage(arg.chatId, event.usage)
                    }
                } else if (event.type === 'error' && event.error) {
                    if (!content && !thinking) {
                        content = `[Grok Agent Error: ${event.error}]`
                        controller.enqueue({
                            '0': content,
                        })
                    }
                }
            }

            try {
                while (true) {
                    const { done, value } = await reader.read()
                    if (done) break
                    buffer += decoder.decode(value, { stream: true })
                    let newlineIdx = buffer.indexOf('\n')
                    while (newlineIdx !== -1) {
                        const line = buffer.slice(0, newlineIdx)
                        buffer = buffer.slice(newlineIdx + 1)
                        processLine(line)
                        newlineIdx = buffer.indexOf('\n')
                    }
                }
                buffer += decoder.decode()
                if (buffer.trim()) {
                    processLine(buffer)
                }
            } catch (err) {
                if (!arg.abortSignal?.aborted) {
                    console.error('[Grok Stream Error]', err)
                }
            } finally {
                controller.close()
            }
        },
        cancel() {
            void reader.cancel().catch(() => {})
        },
    })

    return {
        type: 'streaming',
        result: readableStream,
        model: aiModel,
    }
}
