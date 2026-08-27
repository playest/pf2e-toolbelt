import { ChatMessagePF2e, SYSTEM } from "foundry-helpers";
import { TargetsDataSource } from "..";
import { TargetHelperTool } from "./tool";

/**
 * Folds a just-rolled damage message into the message that produced it (a
 * spell card's "Roll Damage" button, or an action card's inline damage
 * link) instead of letting it exist as its own separate chat message.
 * Called from a `preCreateChatMessage` hook that has already cancelled the
 * damage message's creation (returned `false` synchronously) - `damageMessage`
 * here is the pending, never-persisted document, so its `content`/`rolls`/
 * flags are read as final values but nothing on it needs to be cleaned up.
 *
 * `content` is replaced wholesale with the damage message's own content -
 * never concatenated - because core's ChatMessage#renderHTML only
 * regenerates the dice-roll widget from `rolls` when the stored `content`
 * has zero HTML element children; concatenating breaks that check silently.
 * The origin's own card (name, traits, description, Save/Roll Damage
 * buttons) is preserved by moving it into `flavor` instead, but only on the
 * first merge - a reroll finds the same origin again with its flavor
 * already set, and its current `content` would be the *previous* damage
 * roll, not the card. The one exception is a Strike (`cached.mergedType ===
 * "strike"`): a check-roll message already keeps its descriptive card in
 * `flavor` natively (`content` there is just the bare roll total), so that
 * rescue step is skipped entirely for strikes.
 */
function mergeDamageRollIntoOrigin(
    this: TargetHelperTool,
    origin: ChatMessagePF2e,
    damageMessage: ChatMessagePF2e,
    cached: TargetsDataSource,
) {
    const alreadyMerged = this.getMessageData(origin)?.type === "damage";
    const pf2eFlags = damageMessage.flags[SYSTEM.id];

    const updateData: Record<string, unknown> = {
        content: damageMessage.content,
        rolls: damageMessage.rolls.map((roll) => roll.toJSON()),
        [`flags.${SYSTEM.id}.context`]: pf2eFlags?.context ?? null,
        [`flags.${SYSTEM.id}.origin`]: pf2eFlags?.origin ?? null,
    };

    // a Strike (check-roll) message already keeps its own descriptive card
    // in flavor natively - content there is just the bare roll total, not a
    // card - so only spells/actions need their content rescued into flavor
    // before it gets overwritten below.
    if (!alreadyMerged && cached.mergedType !== "strike") {
        updateData.flavor = origin.content;
    }

    this.setFlagProperty(updateData, cached);

    origin.update(updateData);
}

export { mergeDamageRollIntoOrigin };
