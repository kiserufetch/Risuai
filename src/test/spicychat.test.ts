import { beforeEach, describe, expect, it, vi } from 'vitest'

// spicychat.ts pulls the app's data/UI layers for the import handoff; mock
// them so the pure parser and translation pipeline can be tested hermetically.
const mocks = vi.hoisted(() => ({
    alertConfirm: vi.fn(),
    alertError: vi.fn(),
    alertStoreSet: vi.fn(),
    importCharacterCardSpec: vi.fn(),
    changeChar: vi.fn(),
    checkCharOrder: vi.fn(),
    fetchNative: vi.fn(),
    requestChatData: vi.fn(),
    db: {
        characters: [] as any[],
        maxResponse: 300,
        goCharacterOnImport: false,
    },
}))

vi.mock('src/ts/alert', () => ({
    alertConfirm: mocks.alertConfirm,
    alertError: mocks.alertError,
    alertStore: { set: mocks.alertStoreSet },
}))
vi.mock('src/ts/characterCards', () => ({
    importCharacterCardSpec: mocks.importCharacterCardSpec,
}))
vi.mock('src/ts/characters', () => ({
    changeChar: mocks.changeChar,
}))
vi.mock('src/ts/globalApi.svelte', () => ({
    checkCharOrder: mocks.checkCharOrder,
    fetchNative: mocks.fetchNative,
}))
vi.mock('src/ts/storage/database.svelte', () => ({
    getDatabase: () => mocks.db,
}))
vi.mock('src/ts/stores.svelte', () => ({
    DBState: { db: mocks.db },
}))
vi.mock('src/ts/platform', () => ({
    isTauri: false,
    isNodeServer: false,
}))
vi.mock('src/ts/process/request/request', () => ({
    requestChatData: mocks.requestChatData,
}))

import {
    buildSpicyChatTranslationMessages,
    downloadSpicyChatCharacter,
    findImportedSpicyChatCharacter,
    parseSpicyChatDetailToCard,
    parseSpicyChatTranslationResponse,
    stripThinkingBlocks,
    translateSpicyChatDetailToRussian,
    type SpicyChatCharacterDetail,
    type SpicyChatListResponse,
} from 'src/ts/spicychat'
import detailFixture from './fixtures/spicychat/detail.json'
import listFixture from './fixtures/spicychat/list.json'

describe('parseSpicyChatDetailToCard', () => {
    it('maps the real detail fixture per the Step 1 Field Mapping Matrix', () => {
        const detail = detailFixture as SpicyChatCharacterDetail
        const card = parseSpicyChatDetailToCard(detail)

        expect(card.spec).toBe('chara_card_v3')
        expect(card.spec_version).toBe('3.0')
        expect(card.data.name).toBe('Noa Watanabe')
        expect(card.data.description).toBe(detail.persona)
        expect(card.data.first_mes).toBe(detail.greeting)
        expect(card.data.scenario).toBe('')
        expect(card.data.mes_example).toBe(detail.dialogue)
        expect(card.data.creator).toBe('nickachu')
        expect(card.data.creator_notes).toBe('Tsundere roommate who rejects everyone!!!')
        expect(card.data.tags).toContain('Tsundere')
        expect(card.data.extensions.spicychatImportId).toBe('0c5aa3b9-d132-4215-b0e0-6b5c6d0b5dab')
        expect(card.data.extensions.spicychat.language).toBe('en')
        expect(card.data.extensions.spicychat.token_count).toBe(431)
        expect(card.data.extensions.spicychat.definition_visible).toBe(true)
    })

    it('keeps an existing NSFW tag without duplicating it', () => {
        // fixture has is_nsfw=true and an "NSFW" tag already
        const card = parseSpicyChatDetailToCard(detailFixture as SpicyChatCharacterDetail)
        const nsfwTags = card.data.tags.filter((t) => t.toLowerCase() === 'nsfw')
        expect(nsfwTags.length).toBe(1)
    })

    it('adds an nsfw tag when is_nsfw is set but the tag is missing', () => {
        const card = parseSpicyChatDetailToCard({ name: 'x', is_nsfw: true, tags: ['Anime'] })
        expect(card.data.tags).toEqual(['Anime', 'nsfw'])
    })

    it('defaults every missing field defensively', () => {
        const card = parseSpicyChatDetailToCard({})
        expect(card.data.name).toBe('')
        expect(card.data.description).toBe('')
        expect(card.data.first_mes).toBe('')
        expect(card.data.scenario).toBe('')
        expect(card.data.mes_example).toBe('')
        expect(card.data.tags).toEqual([])
        expect(card.data.creator).toBe('')
        expect(card.data.creator_notes).toBe('')
        expect(card.data.source).toEqual([])
        expect(card.data.extensions.spicychatImportId).toBe('')
    })
})

describe('SpicyChat list fixture shape', () => {
    it('exposes hit documents with the fields the browse UI renders', () => {
        const list = listFixture as SpicyChatListResponse
        expect(Array.isArray(list.hits)).toBe(true)
        const documents = list.hits.map((h) => h.document)
        expect(documents.length).toBeGreaterThan(0)
        for (const doc of documents) {
            expect(typeof doc.id).toBe('string')
            expect(typeof doc.name).toBe('string')
            expect(typeof doc.avatar_url).toBe('string')
            expect(Array.isArray(doc.tags)).toBe(true)
            expect(typeof doc.is_nsfw).toBe('boolean')
        }
        expect(typeof list.found).toBe('number')
        expect(typeof list.page).toBe('number')
    })
})

describe('SpicyChat Russian translation', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.db.characters = []
        mocks.db.maxResponse = 300
        mocks.db.goCharacterOnImport = false
    })

    it('strips <Thoughts> and <think> reasoning blocks', () => {
        const raw = '<Thoughts>\nplan\n</Thoughts>\n\n<think>more</think><sc_field name="name">Ноа</sc_field>'
        expect(stripThinkingBlocks(raw)).toBe('<sc_field name="name">Ноа</sc_field>')
    })

    it('builds translation messages only for non-empty fields', () => {
        const detail = detailFixture as SpicyChatCharacterDetail
        const { fields, messages } = buildSpicyChatTranslationMessages(detail)
        expect(Object.keys(fields)).toEqual(['name', 'title', 'persona', 'dialogue', 'greeting'])
        expect(fields.scenario).toBeUndefined()
        expect(messages).toHaveLength(2)
        expect(messages[0].role).toBe('system')
        expect(messages[1].content).toContain('<sc_field name="persona">')
        expect(messages[1].content).not.toContain('<sc_field name="scenario">')
    })

    it('parses XML sc_field tags even with thinking tags, quotes, newlines and macros', () => {
        const raw = [
            '<Thoughts>Translating carefully...</Thoughts>',
            '<sc_field name="name">Ноа Ватанабэ</sc_field>',
            '<sc_field name="persona">Она говорит: "Мне всё равно", глядя на {{user}}.\nВторая строка.</sc_field>',
            '<sc_field name="greeting">*{{user}} возвращается в комнату.*</sc_field>',
        ].join('\n')
        const parsed = parseSpicyChatTranslationResponse(raw, ['name', 'persona', 'greeting'])
        expect(parsed).toEqual({
            name: 'Ноа Ватанабэ',
            persona: 'Она говорит: "Мне всё равно", глядя на {{user}}.\nВторая строка.',
            greeting: '*{{user}} возвращается в комнату.*',
        })
    })

    it('falls back to parsing fenced JSON if the model outputs JSON', () => {
        const raw = '```json\n{"name": "Ноа", "greeting": "Привет, {{user}}!"}\n```'
        const parsed = parseSpicyChatTranslationResponse(raw, ['name', 'greeting'])
        expect(parsed).toEqual({
            name: 'Ноа',
            greeting: 'Привет, {{user}}!',
        })
    })

    it('translates detail and retries once for any missing field', async () => {
        const requester = vi.fn()
            .mockResolvedValueOnce({
                type: 'success',
                result: [
                    '<sc_field name="name">Ноа Ватанабэ</sc_field>',
                    '<sc_field name="persona">Описание на русском для {{user}}.</sc_field>',
                ].join('\n'),
            })
            .mockResolvedValueOnce({
                type: 'success',
                result: '<sc_field name="greeting">Приветствие на русском для {{user}}.</sc_field>',
            })

        const res = await translateSpicyChatDetailToRussian(
            { id: 'char-1', name: 'Noa Watanabe', persona: 'English desc', scenario: '', greeting: 'Hello {{user}}', tags: ['Anime'] },
            requester,
        )

        expect(res.ok).toBe(true)
        if (res.ok) {
            expect(res.detail.name).toBe('Ноа Ватанабэ')
            expect(res.detail.persona).toBe('Описание на русском для {{user}}.')
            expect(res.detail.greeting).toBe('Приветствие на русском для {{user}}.')
            expect(res.detail.scenario).toBe('')
            expect(res.detail.tags).toEqual(['Anime'])
            expect(res.detail.id).toBe('char-1')
        }
        expect(requester).toHaveBeenCalledTimes(2)
        expect(requester.mock.calls[0][1]).toBe(4096)
    })

    it('supports streaming responses from providers that ignore useStreaming=false', async () => {
        const stream = new ReadableStream({
            start(controller) {
                controller.enqueue({ '0': '<sc_field name="name">Ноа' })
                controller.enqueue({ '0': '<sc_field name="name">Ноа</sc_field>' })
                controller.close()
            },
        })
        const requester = vi.fn().mockResolvedValue({ type: 'streaming', result: stream })
        const res = await translateSpicyChatDetailToRussian({ name: 'Noa' }, requester)
        expect(res.ok).toBe(true)
        if (res.ok) {
            expect(res.detail.name).toBe('Ноа')
        }
    })

    it('returns error when model request fails', async () => {
        const requester = vi.fn().mockResolvedValue({ type: 'fail', result: 'Missing API key' })
        const res = await translateSpicyChatDetailToRussian({ name: 'Noa', greeting: 'Hi' }, requester)
        expect(res).toEqual({ ok: false, error: 'Missing API key' })
    })

    it('ignores trashed characters when checking already-imported ids', () => {
        mocks.db.characters = [
            { type: 'character', trashTime: 123456, extentions: { spicychatImportId: 'char-1' } },
        ]
        expect(findImportedSpicyChatCharacter('char-1')).toBe(-1)
        mocks.db.characters.push({ type: 'character', extentions: { spicychatImportId: 'char-1' } })
        expect(findImportedSpicyChatCharacter('char-1')).toBe(1)
    })

    it('translates before importing when downloadSpicyChatCharacter is called with translateToRussian', async () => {
        mocks.requestChatData.mockResolvedValue({
            type: 'success',
            result: [
                '<sc_field name="name">Ноа</sc_field>',
                '<sc_field name="title">Соседка цундэрэ</sc_field>',
                '<sc_field name="persona">Описание</sc_field>',
                '<sc_field name="scenario">Сценарий</sc_field>',
                '<sc_field name="dialogue">Пример диалога</sc_field>',
                '<sc_field name="greeting">Привет, {{user}}!</sc_field>',
            ].join('\n'),
        })
        mocks.importCharacterCardSpec.mockResolvedValue(true)

        await downloadSpicyChatCharacter('char-1', {
            translateToRussian: true,
            detail: {
                id: 'char-1',
                name: 'Noa',
                title: 'Tsundere roommate',
                persona: 'Desc',
                scenario: 'Scenario',
                dialogue: 'Dialogue',
                greeting: 'Hi {{user}}!',
            },
        })

        expect(mocks.requestChatData).toHaveBeenCalledTimes(1)
        expect(mocks.requestChatData.mock.calls[0][1]).toBe('model')
        expect(mocks.importCharacterCardSpec).toHaveBeenCalledTimes(1)
        const importedCard = mocks.importCharacterCardSpec.mock.calls[0][0]
        expect(importedCard.data.name).toBe('Ноа')
        expect(importedCard.data.creator_notes).toBe('Соседка цундэрэ')
        expect(importedCard.data.description).toBe('Описание')
        expect(importedCard.data.scenario).toBe('Сценарий')
        expect(importedCard.data.mes_example).toBe('Пример диалога')
        expect(importedCard.data.first_mes).toBe('Привет, {{user}}!')
    })

    it('aborts import and shows an error when AI translation fails', async () => {
        mocks.requestChatData.mockResolvedValue({ type: 'fail', result: 'Unauthorized' })

        await downloadSpicyChatCharacter('char-1', {
            translateToRussian: true,
            detail: { id: 'char-1', name: 'Noa', greeting: 'Hi' },
        })

        expect(mocks.importCharacterCardSpec).not.toHaveBeenCalled()
        expect(mocks.alertError).toHaveBeenCalledTimes(1)
        expect(mocks.alertError.mock.calls[0][0]).toContain('Unauthorized')
    })
})
