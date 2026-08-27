import { CheckContextChatFlag, ChatMessagePF2e, htmlQuery, registerUpstreamHook, SYSTEM } from "foundry-helpers";
import { isMessageOwner, mergeDamageRollIntoOrigin, TargetHelperTool } from ".";
import { TargetHelper, TargetsData, TargetsDataSource } from "..";

function isStrikeMessage(message: ChatMessagePF2e): boolean {
    const context = message.flags[SYSTEM.id]?.context as CheckContextChatFlag | undefined;
    return context?.type === "attack-roll" && !!context.target;
}

function prepareStrikeMessage(
    this: TargetHelperTool,
    message: ChatMessagePF2e,
    updates: TargetsDataSource,
): boolean {
    const context = message.flags[SYSTEM.id].context as CheckContextChatFlag;
    const targetUuid = context.target?.token;

    updates.type = "strike";

    if (targetUuid) {
        updates.targets = [targetUuid];
    }

    return true;
}

async function renderStrikeMessage(
    this: TargetHelperTool,
    message: ChatMessagePF2e,
    html: HTMLElement,
    data: TargetsData,
) {
    if (!isMessageOwner(message)) return;

    const msgContent = htmlQuery(html, ".message-content");
    if (!msgContent) return;

    addStrikeCardButtons.call(this, message, msgContent, data);
}

/**
 * once a damage roll has been merged into this message (mergeDamage
 * setting), its flagged type flips to "damage" so the per-target apply-
 * damage rendering (renderDamageMessage) takes over - but that leaves the
 * origin card's own Damage/Critical buttons, attached below, never
 * reattached on subsequent re-renders (eg. toggling the dice breakdown),
 * since renderStrikeMessage no longer runs for a "damage"-typed message.
 * This re-applies that same listener to the flavor-hosted card instead of
 * message-content. A Strike only ever has the one target it was rolled
 * against, so unlike spells/actions there's no Set Targets/Roll NPC Saves
 * row to restore here - renderDamageMessage's own per-target apply/undo
 * rendering (already target-count agnostic) covers the rest for free.
 */
async function renderMergedStrikeButtons(
    this: TargetHelperTool,
    message: ChatMessagePF2e,
    html: HTMLElement,
    data: TargetsData,
) {
    if (!isMessageOwner(message)) return;

    const flavorCard = htmlQuery(html, ".message-header .flavor-text");
    if (!flavorCard) return;

    addStrikeCardButtons.call(this, message, flavorCard, data);
}

function addStrikeCardButtons(
    this: TargetHelperTool,
    message: ChatMessagePF2e,
    msgContent: HTMLElement,
    data: TargetsData,
) {
    const damageBtns = msgContent.querySelectorAll<HTMLButtonElement>(`[data-action="strike-damage"]`);

    for (const btn of damageBtns) {
        btn.addEventListener(
            "click",
            () => {
                const targetHelper = new TargetHelper(data);
                const cached = targetHelper.encode({
                    type: "damage",
                    mergedType: this.settings.mergeDamage ? "strike" : null,
                });

                if (this.settings.mergeDamage) {
                    registerUpstreamHook(
                        "preCreateChatMessage",
                        (damageMessage: ChatMessagePF2e) => {
                            // fold the about-to-be-created damage message
                            // into this one instead of letting it exist on
                            // its own
                            mergeDamageRollIntoOrigin.call(this, message, damageMessage, cached);
                            return false;
                        },
                        true,
                    );

                    return;
                }

                registerUpstreamHook(
                    "preCreateChatMessage",
                    (damageMessage: ChatMessagePF2e) => {
                        // we feed all the data to the damage message
                        this.updateSourceFlag(damageMessage, cached);
                    },
                    true,
                );
            },
            true,
        );
    }
}

export { isStrikeMessage, prepareStrikeMessage, renderMergedStrikeButtons, renderStrikeMessage };
