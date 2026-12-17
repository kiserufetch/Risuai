import { getCharImage } from 'src/ts/characters'
import { DBState } from 'src/ts/stores.svelte'

export interface AvatarLightboxState {
    open: boolean
    src: string
    name: string
}

export const avatarLightboxState: AvatarLightboxState = $state({
    open: false,
    src: '',
    name: '',
})

export interface OpenAvatarLightboxOptions {
    /** Stored character asset id resolved via `getCharImage(image, 'plain')`. */
    image?: string | null
    /** Direct image URL (e.g. blob URL or resolved asset URL). */
    src?: string | null
    /** CSS background string such as `background: url("...");background-size: cover;`. */
    css?: string | null
    /** Optional display name shown in the viewer header and used as image alt text. */
    name?: string | null
}

let requestSeq = 0

/** Extracts the image URL from a CSS `url(...)` background string, if present. */
export function extractCssImageUrl(css: string | null | undefined): string | null {
    if (!css) {
        return null
    }
    const match = /url\(\s*(?:"([^"]+)"|'([^']+)'|([^)"'\s]+))\s*\)/i.exec(css)
    const url = (match?.[1] ?? match?.[2] ?? match?.[3] ?? '').trim()
    return url || null
}

export async function openAvatarLightbox(options: OpenAvatarLightboxOptions): Promise<boolean> {
    if (DBState.db?.hideAllImages) {
        return false
    }
    const seq = ++requestSeq
    let resolved: string | null = null

    if (options.src && options.src.trim() !== '') {
        resolved = options.src.trim()
    } else if (options.css) {
        resolved = extractCssImageUrl(options.css)
    } else if (options.image && options.image.trim() !== '') {
        resolved = await getCharImage(options.image, 'plain')
    }

    if (seq !== requestSeq) {
        return false
    }
    if (!resolved || resolved === '/none.webp') {
        return false
    }

    avatarLightboxState.src = resolved
    avatarLightboxState.name = options.name?.trim() ?? ''
    avatarLightboxState.open = true
    return true
}

export function closeAvatarLightbox(): void {
    requestSeq += 1
    avatarLightboxState.open = false
    avatarLightboxState.src = ''
    avatarLightboxState.name = ''
}
