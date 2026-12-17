<script lang="ts">
    import { onMount } from 'svelte'
    import { XIcon, ZoomInIcon, ZoomOutIcon } from '@lucide/svelte'
    import { language } from 'src/lang'
    import { pushBackHandler } from 'src/ts/chatCore/backStack'
    import { avatarLightboxState, closeAvatarLightbox } from 'src/ts/gui/avatarLightbox.svelte'

    let zoomed = $state(false)
    let zoomWidth = $state(0)
    let imgEl: HTMLImageElement | null = $state(null)

    function toggleZoom() {
        if (!zoomed && imgEl) {
            const fitWidth = imgEl.clientWidth || 320
            zoomWidth = Math.max(Math.round(fitWidth * 2), imgEl.naturalWidth || 0)
        }
        zoomed = !zoomed
    }

    function onKeyDown(event: KeyboardEvent) {
        if (event.key === 'Escape') {
            event.preventDefault()
            closeAvatarLightbox()
        }
    }

    onMount(() => {
        const releaseBack = pushBackHandler(closeAvatarLightbox)
        window.addEventListener('keydown', onKeyDown)
        return () => {
            releaseBack()
            window.removeEventListener('keydown', onKeyDown)
        }
    })
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    aria-label={avatarLightboxState.name || language.mobileChat.viewPortrait}
    class="risu-avatar-lightbox fixed inset-0 z-[999] flex flex-col bg-black/92 text-white backdrop-blur-md"
    onclick={(e) => {
        if (e.target === e.currentTarget) {
            closeAvatarLightbox()
        }
    }}
>
    <header
        class="flex shrink-0 items-center justify-between gap-3 px-4 py-3"
        style="padding-top: max(12px, var(--safe-top, 0px)); padding-left: max(16px, var(--safe-left, 0px)); padding-right: max(16px, var(--safe-right, 0px));"
    >
        <span class="min-w-0 flex-1 truncate text-[16px] font-semibold text-white/95">
            {avatarLightboxState.name}
        </span>
        <div class="flex shrink-0 items-center gap-2">
            <button
                type="button"
                class="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/22 active:scale-95"
                aria-label={zoomed ? language.mobileChat.zoomOut : language.mobileChat.zoomIn}
                onclick={toggleZoom}
            >
                {#if zoomed}
                    <ZoomOutIcon size={20} />
                {:else}
                    <ZoomInIcon size={20} />
                {/if}
            </button>
            <button
                type="button"
                class="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/22 active:scale-95"
                aria-label={language.mobileCatalog.close}
                onclick={closeAvatarLightbox}
            >
                <XIcon size={22} />
            </button>
        </div>
    </header>

    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
        class="min-h-0 flex-1 overflow-auto p-4"
        class:flex={!zoomed}
        class:items-center={!zoomed}
        class:justify-center={!zoomed}
        style="padding-bottom: max(16px, var(--safe-bottom, 0px));"
        onclick={(e) => {
            if (e.target === e.currentTarget) {
                closeAvatarLightbox()
            }
        }}
    >
        {#if zoomed}
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div
                class="flex min-h-full min-w-full items-center justify-center"
                onclick={(e) => {
                    if (e.target === e.currentTarget) {
                        closeAvatarLightbox()
                    }
                }}
            >
                <!-- svelte-ignore a11y_click_events_have_key_events -->
                <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
                <img
                    bind:this={imgEl}
                    src={avatarLightboxState.src}
                    alt={avatarLightboxState.name || language.mobileChat.viewPortrait}
                    class="max-h-none max-w-none cursor-zoom-out select-none rounded-xl shadow-2xl"
                    style={zoomWidth > 0 ? `width: ${zoomWidth}px; height: auto;` : ''}
                    onclick={toggleZoom}
                />
            </div>
        {:else}
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
            <img
                bind:this={imgEl}
                src={avatarLightboxState.src}
                alt={avatarLightboxState.name || language.mobileChat.viewPortrait}
                class="max-h-full max-w-full cursor-zoom-in select-none rounded-xl object-contain shadow-2xl"
                onclick={toggleZoom}
            />
        {/if}
    </div>
</div>

<style>
    .risu-avatar-lightbox {
        animation: risu-avatar-lightbox-in 150ms ease-out;
    }

    @keyframes risu-avatar-lightbox-in {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }
</style>
