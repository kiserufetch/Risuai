import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../haptics', () => ({ haptic: vi.fn() }))

import { longpress } from '../longtouch'

/** `others`: fingers still down besides this one (they come first in `touches`). */
function touch(type: string, target: EventTarget, x: number, y: number, others: { clientX: number, clientY: number }[] = []) {
    const event = new Event(type, { bubbles: true, cancelable: true })
    const point = { clientX: x, clientY: y }
    Object.defineProperty(event, 'touches', { value: type === 'touchend' || type === 'touchcancel' ? others : [...others, point] })
    target.dispatchEvent(event)
    return event
}

describe('longpress (touch)', () => {
    let node: HTMLElement
    let inner: HTMLElement
    let callback: ReturnType<typeof vi.fn<(e: MouseEvent | TouchEvent) => void>>
    let action: { destroy: () => void }

    beforeEach(() => {
        vi.useFakeTimers()
        node = document.createElement('div')
        node.innerHTML = '<p><span>streamed text</span></p>'
        document.body.appendChild(node)
        inner = node.querySelector('span')!
        callback = vi.fn()
        action = longpress(node, callback)
    })

    afterEach(() => {
        action.destroy()
        vi.useRealTimers()
        document.body.replaceChildren()
    })

    it('fires when the finger stays put', () => {
        touch('touchstart', inner, 100, 100)
        vi.advanceTimersByTime(600)
        expect(callback).toHaveBeenCalledTimes(1)
    })

    it('does not fire when the finger scrolls away', () => {
        touch('touchstart', inner, 100, 100)
        touch('touchmove', inner, 100, 160)
        vi.advanceTimersByTime(600)
        expect(callback).not.toHaveBeenCalled()
    })

    it('does not fire on a quick tap', () => {
        touch('touchstart', inner, 100, 100)
        touch('touchend', inner, 100, 100)
        vi.advanceTimersByTime(600)
        expect(callback).not.toHaveBeenCalled()
    })

    // A streaming reply replaces its markup under the finger. Touch events keep going to
    // the element the touch started on, which is now detached and no longer bubbles to `node`.
    it('does not fire when the finger scrolls away after the markup under it was re-rendered', () => {
        touch('touchstart', inner, 100, 100)
        node.innerHTML = '<p><span>streamed text, more</span></p>'
        touch('touchmove', inner, 100, 160)
        vi.advanceTimersByTime(600)
        expect(callback).not.toHaveBeenCalled()
    })

    it('does not fire when the finger lifts after the markup under it was re-rendered', () => {
        touch('touchstart', inner, 100, 100)
        node.innerHTML = '<p><span>streamed text, more</span></p>'
        touch('touchend', inner, 100, 100)
        vi.advanceTimersByTime(600)
        expect(callback).not.toHaveBeenCalled()
    })

    it('swallows the click after a long press even if the markup was re-rendered', () => {
        touch('touchstart', inner, 100, 100)
        vi.advanceTimersByTime(600)
        node.innerHTML = '<p><span>streamed text, more</span></p>'
        const end = touch('touchend', inner, 100, 100)
        expect(end.defaultPrevented).toBe(true)
    })

    it('does not fire when the first finger scrolls while a second one rests elsewhere on the message', () => {
        node.innerHTML = '<p><span>one</span><span>two</span></p>'
        const [first, second] = Array.from(node.querySelectorAll('span'))
        const firstFinger = { clientX: 100, clientY: 100 }
        touch('touchstart', first, 100, 100)
        touch('touchstart', second, 200, 100, [firstFinger])
        touch('touchmove', first, 100, 160, [{ clientX: 200, clientY: 100 }])
        vi.advanceTimersByTime(600)
        expect(callback).not.toHaveBeenCalled()
    })

    it('stops listening once destroyed mid-press', () => {
        touch('touchstart', inner, 100, 100)
        node.innerHTML = '<p><span>streamed text, more</span></p>'
        const remove = vi.spyOn(inner, 'removeEventListener')
        action.destroy()
        vi.advanceTimersByTime(600)
        expect(callback).not.toHaveBeenCalled()
        expect(remove.mock.calls.map(([type]) => type).sort()).toEqual(['touchcancel', 'touchend', 'touchmove'])
    })
})
