// System "back" closes the topmost overlay of the mobile chat (spec §4.3): every open
// sheet or editor owns one history entry, which records how many overlays it covers.
// Opening and closing only change the stack; history follows afterwards in one step.
// history.back() is asynchronous and a pushState issued before it lands is lost to it:
// closing a sheet and opening the editor from it in the same tick used to leave the
// editor without an entry, so its Save then went back past the app.

interface Entry {
    close: () => void
}

const stack: Entry[] = []
/** Our history.go() on its way (0: none); the popstate it causes is not a back press. */
let traveling = 0
let travels = 0
let scheduled = false
let listening = false

function depthOf(state: unknown): number {
    const depth = (state as { risuMobileChatOverlay?: unknown } | null)?.risuMobileChatOverlay
    return typeof depth === 'number' ? depth : 0
}

function sync() {
    scheduled = false
    if (traveling) {
        return
    }
    let depth = depthOf(history.state)
    if (stack.length < depth) {
        const travel = traveling = ++travels
        history.go(stack.length - depth)
        // The browser may drop a traversal (navigation throttling); don't wait on it forever.
        setTimeout(() => {
            if (traveling === travel) {
                traveling = 0
                scheduleSync()
            }
        }, 1000)
        return
    }
    try {
        while (depth < stack.length) {
            depth += 1
            history.pushState({ risuMobileChatOverlay: depth }, '')
        }
    } catch {
        // history unavailable (sandboxed frame): back simply won't close the overlay
    }
}

function scheduleSync() {
    if (!scheduled) {
        scheduled = true
        setTimeout(sync)
    }
}

function onPopState(event: PopStateEvent) {
    if (traveling) {
        traveling = 0
    } else {
        // Back pressed: close what the entry it landed on no longer covers, topmost first.
        // Handlers may register again (a sub-page stepping back); those get fresh entries.
        stack.splice(depthOf(event.state)).reverse().forEach((entry) => entry.close())
    }
    scheduleSync()
}

/** Registers an open overlay; the returned function must run when it closes. */
export function pushBackHandler(close: () => void): () => void {
    if (!listening) {
        window.addEventListener('popstate', onPopState)
        listening = true
    }
    const entry: Entry = { close }
    stack.push(entry)
    scheduleSync()
    return () => {
        const index = stack.indexOf(entry)
        if (index !== -1) {
            stack.splice(index, 1)
            scheduleSync()
        }
    }
}
