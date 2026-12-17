import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
    getCharImage: vi.fn(),
    db: {
        hideAllImages: false,
    },
}))

vi.mock('src/ts/characters', () => ({
    getCharImage: mocks.getCharImage,
}))
vi.mock('src/ts/stores.svelte', () => ({
    DBState: { db: mocks.db },
}))

import {
    avatarLightboxState,
    closeAvatarLightbox,
    extractCssImageUrl,
    openAvatarLightbox,
} from '../avatarLightbox.svelte'

describe('avatarLightbox', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.db.hideAllImages = false
        closeAvatarLightbox()
    })

    it('extracts image urls from CSS background strings', () => {
        expect(extractCssImageUrl('background: url("blob:http://localhost/abc");background-size: cover;')).toBe('blob:http://localhost/abc')
        expect(extractCssImageUrl("background-image: url('https://cdn.example.com/a.png')")).toBe('https://cdn.example.com/a.png')
        expect(extractCssImageUrl('background: url(/assets/icon.webp) center/cover')).toBe('/assets/icon.webp')
        expect(extractCssImageUrl('background: var(--mc-group);')).toBeNull()
        expect(extractCssImageUrl('')).toBeNull()
    })

    it('opens lightbox from a stored character image id', async () => {
        mocks.getCharImage.mockResolvedValue('blob:http://localhost/portrait')

        const opened = await openAvatarLightbox({ image: 'asset-1', name: 'Noa' })

        expect(opened).toBe(true)
        expect(mocks.getCharImage).toHaveBeenCalledWith('asset-1', 'plain')
        expect(avatarLightboxState.open).toBe(true)
        expect(avatarLightboxState.src).toBe('blob:http://localhost/portrait')
        expect(avatarLightboxState.name).toBe('Noa')
    })

    it('opens lightbox from CSS background or direct src', async () => {
        expect(await openAvatarLightbox({ css: 'background: url("https://img.test/p.jpg");', name: 'Alice' })).toBe(true)
        expect(avatarLightboxState.src).toBe('https://img.test/p.jpg')
        expect(avatarLightboxState.name).toBe('Alice')

        closeAvatarLightbox()
        expect(avatarLightboxState.open).toBe(false)
        expect(avatarLightboxState.src).toBe('')

        expect(await openAvatarLightbox({ src: 'blob:http://localhost/direct', name: 'Bob' })).toBe(true)
        expect(avatarLightboxState.src).toBe('blob:http://localhost/direct')
    })

    it('does not open when hideAllImages is enabled or image resolves to placeholder', async () => {
        mocks.db.hideAllImages = true
        expect(await openAvatarLightbox({ src: 'blob:http://localhost/direct', name: 'Noa' })).toBe(false)
        expect(avatarLightboxState.open).toBe(false)

        mocks.db.hideAllImages = false
        mocks.getCharImage.mockResolvedValue('/none.webp')
        expect(await openAvatarLightbox({ image: 'asset-1', name: 'Noa' })).toBe(false)
        expect(avatarLightboxState.open).toBe(false)
    })
})
