import {
    ChatMessagePF2e,
    createHTMLElement,
    createHTMLElementContent,
    htmlQuery,
    registerUpstreamHook,
} from "foundry-helpers";
import {
    addTargetsHeaders,
    createRollNPCSavesBtn,
    createSetTargetsBtn,
    getSaveLinkData,
    isMessageOwner,
    mergeDamageRollIntoOrigin,
    onChatMessageDrop,
    TargetHelperTool,
} from ".";
import { TargetHelper, TargetsData, TargetsDataSource } from "..";

const SAVE_LINK_REGEX = /<a class="inline-check.+?".+?data-pf2-check="(?:reflex|will|fortitude)".+?<\/a>/g;

function prepareActionMessage(
    this: TargetHelperTool,
    message: ChatMessagePF2e,
    updates: DeepPartial<TargetsDataSource>,
): boolean {
    updates.type = "action";

    const match = message.content.match(SAVE_LINK_REGEX);
    if (!match || match.length !== 1) return true;

    const link = createHTMLElementContent({ content: match[0] });
    const linkData = getSaveLinkData(link);

    if (linkData) {
        linkData.author ??= message.actor?.uuid;
        foundry.utils.mergeObject(updates, linkData, { inplace: true });
    }

    return true;
}

async function renderActionMessage(
    this: TargetHelperTool,
    message: ChatMessagePF2e,
    html: HTMLElement,
    data: TargetsData,
) {
    const msgContent = htmlQuery(html, ".message-content");
    if (!msgContent) return;

    const targetHelper = new TargetHelper(data, null, this.settings.unlimitedReroll);
    const hasSave = targetHelper.hasSave;

    if (hasSave) {
        await addTargetsHeaders.call(this, message, targetHelper, msgContent, ["pf2e-toolbelt-target-actionRows"]);
    }

    if (!isMessageOwner(message)) return;

    html.addEventListener("drop", onChatMessageDrop.bind(this));

    if (!hasSave) return;

    return addActionCardButtons.call(this, message, msgContent, targetHelper, data);
}

/**
 * once a damage roll has been merged into this message (mergeDamage
 * setting), its flagged type flips to "damage" so the per-target apply-
 * damage rendering (renderDamageMessage) takes over - but that leaves the
 * origin card's own footer buttons (Set Targets, Roll NPC Saves) and the
 * inline damage-link listener, added below, never reattached on subsequent
 * re-renders (e.g. toggling the dice breakdown), since renderActionMessage
 * no longer runs for a "damage"-typed message. This re-applies that same
 * logic to the flavor-hosted card instead of message-content.
 */
async function renderMergedActionButtons(
    this: TargetHelperTool,
    message: ChatMessagePF2e,
    html: HTMLElement,
    data: TargetsData,
) {
    const flavorCard = htmlQuery(html, ".message-header .flavor-text");
    if (!flavorCard || !isMessageOwner(message)) return;

    const targetHelper = new TargetHelper(data, null, this.settings.unlimitedReroll);

    return addActionCardButtons.call(this, message, flavorCard, targetHelper, data);
}

async function addActionCardButtons(
    this: TargetHelperTool,
    message: ChatMessagePF2e,
    msgContent: HTMLElement,
    targetHelper: TargetHelper,
    data: TargetsData,
) {
    const chatCard = htmlQuery(msgContent, ".chat-card");
    if (!chatCard) return;

    const footer = (() => {
        const exist = htmlQuery(chatCard, "footer");
        if (exist) return exist;

        const label = game.i18n.localize("TYPES.Item.action");
        const added = createHTMLElement("footer", { content: `<span>${label}</span>` });

        chatCard.append(added);
        return added;
    })();

    const buttonsWrapper = createHTMLElement("div", { classes: ["pf2e-toolbelt-target-buttons"] });
    const setTargetsBtn = createSetTargetsBtn.call(this, message, targetHelper);

    const rollSavesBtn = createRollNPCSavesBtn.call(this, message, targetHelper);
    if (rollSavesBtn) {
        buttonsWrapper.append(rollSavesBtn);
    }

    buttonsWrapper.append(setTargetsBtn);

    footer.append(buttonsWrapper);

    const damageLinks = msgContent.querySelectorAll<HTMLElement>(".inline-roll[data-formula][data-damage-roll]");

    for (const link of damageLinks) {
        link.addEventListener(
            "click",
            (_event) => {
                // we cache the data & change its type
                const cached = targetHelper.encode({
                    type: "damage",
                    mergedType: this.settings.mergeDamage ? "action" : null,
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

                // we clean the message save related data
                this.setMessageData(message, data, { saveVariants: _del });
            },
            true,
        );
    }
}

export { prepareActionMessage, renderActionMessage, renderMergedActionButtons };
