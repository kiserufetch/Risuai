import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// History as Chromium behaves: pushState is synchronous, go()/back() resolve their target
// when called and land later, with one popstate. A pushState issued in between is lost to
// that traversal (checked in the browser: back() + pushState() in one task ends on the
// entry before both).
class FakeHistory {
    entries: unknown[] = [{ page: 'app' }]
    index = 0
    /** Set when a traversal tried to go before the app's own entry (the page would close). */
    leftApp = false
    /** The next traversal is dropped, as navigation throttling does. */
    dropNext = false

    get state() {
        return this.entries[this.index]
    }

    get length() {
        return this.entries.length
    }

    pushState(state: unknown) {
        this.entries = this.entries.slice(0, this.index + 1)
        this.entries.push(state)
        this.index += 1
    }

    replaceState(state: unknown) {
        this.entries[this.index] = state
    }

    back() {
        this.go(-1)
    }

    go(delta: number) {
        const target = this.index + delta
        if (this.dropNext) {
            this.dropNext = false
            return
        }
        setTimeout(() => {
            if (target < 0) {
                this.leftApp = true
                return
            }
            this.index = target
            const event = new Event('popstate')
            Object.defineProperty(event, 'state', { value: this.entries[target] })
            window.dispatchEvent(event)
        })
    }
}

let history: FakeHistory
let pushBackHandler: typeof import('../backStack').pushBackHandler
/** Each test imports a fresh module; the popstate listeners of earlier ones must go. */
const listeners: EventListenerOrEventListenerObject[] = []

/** The system back button. */
async function pressBack() {
    history.back()
    await settle()
}

async function settle() {
    await vi.runAllTimersAsync()
}

beforeEach(async () => {
    vi.useFakeTimers()
    history = new FakeHistory()
    vi.stubGlobal('history', history)
    const add = window.addEventListener.bind(window)
    vi.spyOn(window, 'addEventListener').mockImplementation((type, listener, options) => {
        if (type === 'popstate') {
            listeners.push(listener)
        }
        add(type, listener, options)
    })
    vi.resetModules()
    ;({ pushBackHandler } = await import('../backStack'))
})

afterEach(() => {
    listeners.splice(0).forEach((listener) => window.removeEventListener('popstate', listener))
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
})

describe('backStack', () => {
    it('back closes the topmost overlay', async () => {
        const close = vi.fn()
        pushBackHandler(close)
        await settle()
        expect(history.index).toBe(1)
        await pressBack()
        expect(close).toHaveBeenCalledTimes(1)
        expect(history.index).toBe(0)
    })

    it('closing an overlay in-app drops its entry without closing anything', async () => {
        const close = vi.fn()
        const release = pushBackHandler(close)
        await settle()
        release()
        await settle()
        expect(close).not.toHaveBeenCalled()
        expect(history.index).toBe(0)
        expect(history.leftApp).toBe(false)
    })

    // Long-press sheet → Edit: the sheet closes and the editor opens in the same tick,
    // then Save closes the editor. That Save used to go back past the app.
    it('an overlay opened as another closes keeps its entry, and closing it stays in the app', async () => {
        const releaseSheet = pushBackHandler(vi.fn())
        await settle()

        releaseSheet()
        const closeEditor = vi.fn()
        const releaseEditor = pushBackHandler(closeEditor)
        await settle()
        expect(history.index).toBe(1)

        releaseEditor()
        await settle()
        expect(history.index).toBe(0)
        expect(history.leftApp).toBe(false)
    })

    it('back still closes an overlay opened as another closed', async () => {
        const releaseSheet = pushBackHandler(vi.fn())
        await settle()
        releaseSheet()
        const closeEditor = vi.fn()
        pushBackHandler(closeEditor)
        await settle()

        await pressBack()
        expect(closeEditor).toHaveBeenCalledTimes(1)
        expect(history.index).toBe(0)
        expect(history.leftApp).toBe(false)
    })

    it('an overlay that re-registers from its back handler (sub-page step) gets a new entry', async () => {
        const steps = vi.fn()
        let release: (() => void) | null = null
        let depth = 2
        const onBack = () => {
            steps()
            depth -= 1
            if (depth > 0) {
                release = pushBackHandler(onBack)
            }
        }
        release = pushBackHandler(onBack)
        await settle()

        await pressBack()
        expect(steps).toHaveBeenCalledTimes(1)
        expect(history.index).toBe(1)

        await pressBack()
        expect(steps).toHaveBeenCalledTimes(2)
        expect(history.index).toBe(0)
        void release
        expect(history.leftApp).toBe(false)
    })

    it("an overlay opened while its predecessor's entry is still being dropped gets one", async () => {
        const releaseSheet = pushBackHandler(vi.fn())
        await settle()
        releaseSheet()
        vi.runOnlyPendingTimers() // history.go(-1) is issued, its popstate not yet delivered
        const closeEditor = vi.fn()
        const releaseEditor = pushBackHandler(closeEditor)
        await settle()
        expect(history.index).toBe(1)

        await pressBack()
        expect(closeEditor).toHaveBeenCalledTimes(1)
        expect(history.index).toBe(0)
        releaseEditor()
        await settle()
        expect(history.leftApp).toBe(false)
    })

    it('a dropped traversal does not swallow later back presses', async () => {
        const releaseSheet = pushBackHandler(vi.fn())
        await settle()
        history.dropNext = true
        releaseSheet()
        await settle()
        const closeEditor = vi.fn()
        pushBackHandler(closeEditor)
        await settle()

        await pressBack()
        expect(closeEditor).toHaveBeenCalledTimes(1)
        expect(history.index).toBe(0)
    })

    it("landing on the app's own entry closes every overlay", async () => {
        const closeFirst = vi.fn()
        const closeSecond = vi.fn()
        pushBackHandler(closeFirst)
        pushBackHandler(closeSecond)
        await settle()
        history.go(-2)
        await settle()
        expect(closeSecond).toHaveBeenCalledTimes(1)
        expect(closeFirst).toHaveBeenCalledTimes(1)
        expect(closeSecond.mock.invocationCallOrder[0]).toBeLessThan(closeFirst.mock.invocationCallOrder[0])
        expect(history.index).toBe(0)
    })

    it('stacked overlays close one per back press', async () => {
        const closeFirst = vi.fn()
        const closeSecond = vi.fn()
        pushBackHandler(closeFirst)
        pushBackHandler(closeSecond)
        await settle()
        expect(history.index).toBe(2)

        await pressBack()
        expect(closeSecond).toHaveBeenCalledTimes(1)
        expect(closeFirst).not.toHaveBeenCalled()

        await pressBack()
        expect(closeFirst).toHaveBeenCalledTimes(1)
        expect(history.index).toBe(0)
    })
})
