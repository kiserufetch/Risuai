<script lang="ts">
    import { CopyIcon, FolderIcon, ListIcon, SquarePenIcon, Trash2Icon, UserIcon } from '@lucide/svelte'
    import { language } from 'src/lang'
    import { getCharImage, removeChar } from 'src/ts/characters'
    import { openAvatarLightbox } from 'src/ts/gui/avatarLightbox.svelte'
    import { DBState } from 'src/ts/stores.svelte'
    import { duplicateCharacter, getFolders, moveToFolder, openWithDrawer, openWithNewChat } from 'src/ts/dialogsActions.svelte'
    import Sheet from '../../MobileChat/Sheet.svelte'
    import SheetRow from '../../MobileChat/SheetRow.svelte'
    import SheetGroup from '../../MobileChat/SheetGroup.svelte'

    // Long press on a dialog (mockup "Долгое нажатие на диалог").

    let { index, onclose }: { index: number; onclose: () => void } = $props()

    let char = $derived(DBState.db.characters[index])
    let chatCount = $derived(char?.chats?.length ?? 0)
    let hasFolders = $derived(getFolders().length > 0)

    function run(action: (targetIndex: number, targetChar: typeof char) => unknown) {
        // Capture reactive props before closing: `onclose()` clears `actionsFor` in the
        // parent synchronously, which turns Svelte 5 prop getters (`index`, `char`) into
        // `null` / `undefined` before `action` executes.
        const targetIndex = index
        const targetChar = char
        onclose()
        action(targetIndex, targetChar)
    }
</script>

<Sheet open={true} label={char?.name ?? ''} {onclose}>
    <div class="flex items-center gap-3 px-1">
        {#await getCharImage(char?.image ?? '', 'css') then css}
            {#if css && char?.image}
                <button
                    type="button"
                    class="h-[52px] w-[52px] shrink-0 rounded-full bg-cover bg-center border-0 p-0 active:scale-95 transition-transform"
                    style={css}
                    aria-label={language.mobileChat.viewPortrait}
                    onclick={() => openAvatarLightbox({ image: char.image, name: char.name })}
                ></button>
            {:else}
                <span class="h-[52px] w-[52px] shrink-0 rounded-full bg-cover bg-center" style="background: var(--mc-group);"></span>
            {/if}
        {/await}
        <span class="flex min-w-0 flex-col gap-0.5">
            <span class="truncate text-[16px] font-semibold">{char?.name || 'Unnamed'}</span>
            <span class="text-[13px] text-(--mc-text2)">{language.mobileDialogs.chatsCount.replace('{}', String(chatCount))}</span>
        </span>
    </div>
    <SheetGroup>
        <SheetRow label={language.mobileDialogs.newChat} onclick={() => run((i) => openWithNewChat(i))}><SquarePenIcon size={19} /></SheetRow>
        <SheetRow label={language.mobileDialogs.allChats} trailing={String(chatCount)} onclick={() => run((i) => openWithDrawer(i, 1))}><ListIcon size={19} /></SheetRow>
        <SheetRow label={language.mobileDialogs.settings} onclick={() => run((i) => openWithDrawer(i, 2))}><UserIcon size={19} /></SheetRow>
        {#if hasFolders}
            <SheetRow label={language.mobileDialogs.moveToFolder} onclick={() => run((i) => moveToFolder(i))}><FolderIcon size={19} /></SheetRow>
        {/if}
        <SheetRow label={language.mobileDialogs.duplicate} onclick={() => run((i) => duplicateCharacter(i))}><CopyIcon size={19} /></SheetRow>
    </SheetGroup>
    <SheetGroup>
        <SheetRow label={language.mobileDialogs.trash} danger onclick={() => run((i, c) => removeChar(c?.chaId ?? i, c?.name ?? '', 'normal'))}><Trash2Icon size={19} /></SheetRow>
    </SheetGroup>
</Sheet>
