import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
    alertConfirm: vi.fn(),
    checkCharOrder: vi.fn(),
    selectedCharIDSet: vi.fn(),
    requiresFullEncoderReload: { state: false },
    db: {
        characters: [] as any[],
    },
}))

vi.mock('src/ts/storage/database.svelte', () => ({
    getDatabase: () => mocks.db,
    saveImage: vi.fn(),
    defaultSdDataFunc: vi.fn(),
    getCharacterByIndex: vi.fn(),
    setCharacterByIndex: vi.fn(),
}))
vi.mock('src/ts/alert', () => ({
    alertAddCharacter: vi.fn(),
    alertConfirm: mocks.alertConfirm,
    alertError: vi.fn(),
    alertNormal: vi.fn(),
    alertSelect: vi.fn(),
    alertStore: { set: vi.fn() },
    alertWait: vi.fn(),
}))
vi.mock('src/ts/util', () => ({
    checkNullish: (v: unknown) => v === null || v === undefined,
    findCharacterbyId: vi.fn(),
    findCharacterIndexbyId: (id: string) => mocks.db.characters.findIndex((c) => c?.chaId === id),
    getUserName: vi.fn(),
    selectMultipleFile: vi.fn(),
    selectSingleFile: vi.fn(),
}))
vi.mock('src/ts/stores.svelte', () => ({
    DBState: { db: mocks.db },
    MobileGUIStack: { set: vi.fn() },
    OpenRealmStore: { set: vi.fn() },
    OpenSpicyChatStore: { set: vi.fn() },
    selectedCharID: { set: mocks.selectedCharIDSet },
}))
vi.mock('src/ts/globalApi.svelte', () => ({
    AppendableBuffer: class {},
    changeChatTo: vi.fn(),
    checkCharOrder: mocks.checkCharOrder,
    downloadFile: vi.fn(),
    getFileSrc: vi.fn(),
    requiresFullEncoderReload: mocks.requiresFullEncoderReload,
}))
vi.mock('src/ts/process/inlayScreen', () => ({ updateInlayScreen: vi.fn() }))
vi.mock('src/ts/parser/parser.svelte', () => ({ parseMarkdownSafe: vi.fn() }))
vi.mock('src/ts/translator/translator', () => ({ translateHTML: vi.fn() }))
vi.mock('src/ts/process/index.svelte', () => ({ doingChat: { subscribe: vi.fn() } }))
vi.mock('src/ts/characterCards', () => ({ importCharacter: vi.fn() }))
vi.mock('src/ts/pngChunk', () => ({ PngChunk: {} }))
vi.mock('src/ts/process/coldstorage.svelte', () => ({ getColdStorageItem: vi.fn() }))

import { removeChar } from 'src/ts/characters'

describe('removeChar', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.alertConfirm.mockResolvedValue(true)
        mocks.requiresFullEncoderReload.state = false
        mocks.db.characters = [
            { chaId: 'c1', name: 'Alice' },
            { chaId: 'c2', name: 'Bob' },
        ]
    })

    it('moves character to trash by numeric index or chaId', async () => {
        await removeChar(1, 'Bob', 'normal')
        expect(typeof mocks.db.characters[1].trashTime).toBe('number')
        expect(mocks.db.characters[0].trashTime).toBeUndefined()

        await removeChar('c1', 'Alice', 'normal')
        expect(typeof mocks.db.characters[0].trashTime).toBe('number')
    })

    it('does not throw when identifier is null, undefined, negative, NaN or out of bounds', async () => {
        for (const bad of [null, undefined, -1, -5, Number.NaN, 1.5, 99, 'missing-id']) {
            await expect(removeChar(bad as any, 'Ghost', 'normal')).resolves.toBeUndefined()
        }
        expect(mocks.db.characters[0].trashTime).toBeUndefined()
        expect(mocks.db.characters[1].trashTime).toBeUndefined()
        expect(mocks.checkCharOrder).not.toHaveBeenCalled()
    })
})
