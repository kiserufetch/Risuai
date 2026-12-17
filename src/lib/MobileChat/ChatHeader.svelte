<script lang="ts">
    import { ArrowLeftIcon, ImageIcon, ImageOffIcon, MenuIcon, SquarePenIcon } from '@lucide/svelte'
    import { language } from 'src/lang'
    import { getCharImage } from 'src/ts/characters'
    import { DBState, selectedCharID } from 'src/ts/stores.svelte'
    import * as session from 'src/ts/chatCore/session.svelte'
    import { createNewChat } from 'src/ts/chatCore/newChat'
    import { generationStatus } from 'src/ts/chatCore/generationStatus.svelte'
    import { portraitState } from 'src/ts/chatCore/portrait.svelte'
    import { chatOverlay } from 'src/ts/chatCore/chatList.svelte'
    import { openAvatarLightbox } from 'src/ts/gui/avatarLightbox.svelte'
    import McIconButton from './McIconButton.svelte'

    // Glass header over the feed (spec §4.2).

    let { height = $bindable(0), immersive = false, canHidePortrait = false }: { height?: number; immersive?: boolean; canHidePortrait?: boolean } = $props()

    let headerStyle = $derived(immersive
        ? 'background: linear-gradient(to bottom, rgb(0 0 0 / 0.55), transparent); border-color: transparent;'
        : 'background: var(--mc-glass); -webkit-backdrop-filter: blur(18px); backdrop-filter: blur(18px); border-color: color-mix(in oklab, var(--mc-line) 60%, transparent);')

    let char = $derived(session.getCharacter())
    let chatName = $derived(session.getChat()?.name ?? '')
    let group = $derived(char?.type === 'group' ? char : null)
    /** Group header (spec §5.8): the first two members stacked, active members as subtitle. */
    let members = $derived(group
        ? group.characters.map((id) => DBState.db.characters.find((c) => c.chaId === id)).filter((c) => !!c)
        : [])
    let activeNames = $derived(group
        ? group.characters
            .map((id, i) => (group.characterActive?.[i] ?? true) ? DBState.db.characters.find((c) => c.chaId === id)?.name : null)
            .filter((name) => !!name)
            .join(', ')
        : '')
    let typing = $derived(generationStatus.running && generationStatus.charIndex === session.getCharacterIndex())
</script>

<header
    bind:clientHeight={height}
    class="risu-mc-header absolute inset-x-0 top-0 z-20 border-b"
    style="{headerStyle} padding-top: var(--safe-top, 0px); padding-left: var(--safe-left, 0px); padding-right: var(--safe-right, 0px);"
>
    <div class="flex h-14 items-center gap-1 px-1.5">
        <McIconButton label={language.goback} class="text-(--mc-text)" onclick={() => selectedCharID.set(-1)}>
            <ArrowLeftIcon size={22} />
        </McIconButton>
        <div class="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 px-1">
            {#if group && members.length > 0}
                <button type="button" class="relative h-9 w-11 shrink-0 active:opacity-70" aria-label={char?.name || 'Unnamed'} onclick={() => {
                    if (group.image && !DBState.db.hideAllImages) {
                        openAvatarLightbox({ image: group.image, name: group.name })
                    } else {
                        chatOverlay.view = 'profile'
                    }
                }}>
                    {#each members.slice(0, 2) as member, i (member.chaId)}
                        {#await getCharImage(member.image ?? '', 'css') then css}
                            <span class="absolute top-0 h-8 w-8 rounded-full border-2 bg-cover bg-center" style="{css || 'background: var(--mc-group);'}left:{i * 12}px;top:{i * 4}px;border-color: var(--mc-bg);"></span>
                        {/await}
                    {/each}
                </button>
            {:else}
                {#await getCharImage(char?.image ?? '', 'css')}
                    <span class="h-9 w-9 shrink-0 rounded-full" style="background: var(--mc-group);"></span>
                {:then css}
                    {#if css && char?.image}
                        <button
                            type="button"
                            class="h-9 w-9 shrink-0 rounded-full bg-cover bg-center active:scale-95 transition-transform"
                            style={css}
                            aria-label={language.mobileChat.viewPortrait}
                            onclick={() => openAvatarLightbox({ image: char.image, name: char.name })}
                        ></button>
                    {:else}
                        <button
                            type="button"
                            class="h-9 w-9 shrink-0 rounded-full"
                            style="background: var(--mc-group);"
                            aria-label={char?.name || 'Unnamed'}
                            onclick={() => { chatOverlay.view = 'profile' }}
                        ></button>
                    {/if}
                {/await}
            {/if}
            <button type="button" class="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-xl text-left active:opacity-70" onclick={() => { chatOverlay.view = 'profile' }}>
                <span class="truncate text-[16px] font-semibold leading-tight" style="color: var(--mc-text);">{char?.name || 'Unnamed'}</span>
                {#if typing}
                    <span class="truncate text-[13px] leading-tight" style="color: var(--mc-accent);">{language.mobileChat.typing}</span>
                {:else if group && activeNames}
                    <span class="truncate text-[13px] leading-tight text-(--mc-text2)">{activeNames}</span>
                {:else if chatName}
                    <span class="truncate text-[13px] leading-tight text-(--mc-text2)">{chatName}</span>
                {/if}
            </button>
        </div>
        {#if canHidePortrait}
            <McIconButton label={portraitState.hidden ? language.mobileChat.showPortrait : language.mobileChat.hidePortrait} pressed={portraitState.hidden} class="text-(--mc-text)" onclick={() => { portraitState.hidden = !portraitState.hidden }}>
                {#if portraitState.hidden}<ImageIcon size={21} />{:else}<ImageOffIcon size={21} />{/if}
            </McIconButton>
        {/if}
        <McIconButton label={language.newChat} class="text-(--mc-text)" onclick={createNewChat}>
            <SquarePenIcon size={21} />
        </McIconButton>
        <McIconButton label={language.menu} class="text-(--mc-text)" onclick={() => { chatOverlay.view = 'chats' }}>
            <MenuIcon size={22} />
        </McIconButton>
    </div>
</header>
