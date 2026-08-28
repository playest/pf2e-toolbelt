import {
    ActorPF2e,
    ChatMessagePF2e,
    getDocumentFromUUID,
    getExtraRollOptions,
    ItemPF2e,
    TokenDocumentPF2e,
} from "foundry-helpers";
import {
    AppliedResult,
    encodeTargetsData,
    SaveVariant,
    TargetAppliedDamage,
    TargetSaveInstance,
    TargetsData,
    TargetsDataSource,
    TargetsDataUpdates,
} from ".";

class TargetHelper {
    #data: TargetsData;
    #isGM: boolean;
    #variantId: string;
    #allowReroll: boolean;

    constructor(data: TargetsData, variantId: string | null = null, allowReroll = false) {
        this.#data = data;
        this.#isGM = game.user.isGM;
        this.#variantId = String(variantId);
        this.#allowReroll = allowReroll;
    }

    get variantId(): string {
        return this.#variantId;
    }

    get type(): toolbelt.targetHelper.TargetMessageType {
        // foundry-helpers's own ambient TargetMessageType (node_modules,
        // can't edit) predates the "strike" type added alongside mergeDamage
        // Strike support.
        return this.#data.type as toolbelt.targetHelper.TargetMessageType;
    }

    get author(): foundry.utils.DocumentUUID | null {
        return this.#data.author;
    }

    get targets(): TokenDocumentPF2e[] {
        return this.#data.targets;
    }

    get splashTargets(): TokenDocumentPF2e[] {
        return this.#data.splashTargets;
    }

    get splashIndex(): number {
        return this.#data.splashIndex;
    }

    get hasSave(): boolean {
        return !!this.saveVariant;
    }

    get hasTargets(): boolean {
        return this.targets.length > 0;
    }

    get hasSplashTargets(): boolean {
        return this.splashTargets.length > 0;
    }

    get hasSplashDamage(): boolean {
        return this.splashIndex > -1;
    }

    get saveVariant(): SaveVariant {
        return this.#data.saveVariants[this.#variantId];
    }

    get expended(): number {
        return this.#data.expended;
    }

    get itemUUID(): foundry.utils.DocumentUUID | null {
        return this.#data.item;
    }

    get isPrivate(): boolean {
        return !!this.#data.private;
    }

    get isBasic(): boolean {
        return !!this.saveVariant?.basic;
    }

    get isAction(): boolean {
        return this.type === "action";
    }

    get isAutoFire(): boolean {
        return this.area === "auto-fire";
    }

    get area(): "area-fire" | "auto-fire" | null {
        return this.#data.area;
    }

    get extraRollOptions(): string[] {
        return getExtraRollOptions(this.#data, this.isBasic);
    }

    get npcListToRoll(): TokenDocumentPF2e[] {
        const statistic = this.saveVariant?.statistic;
        if (!statistic || !this.#isGM) return [];

        return [...this.targets, ...this.splashTargets].filter((target) => {
            const actor = target.actor;
            return (
                actor?.getStatistic(statistic) &&
                !actor.hasPlayerOwner &&
                (this.#allowReroll || !this.saveVariant.saves[target.id])
            );
        });
    }

    get canRollNPCSaves(): boolean {
        return this.npcListToRoll.length > 0;
    }

    async getItem(message: ChatMessagePF2e): Promise<ItemPF2e<ActorPF2e> | null> {
        return (await getDocumentFromUUID("Item", this.itemUUID)) ?? message.item;
    }

    targetSave(id: string): TargetSaveInstance | undefined {
        return this.saveVariant.saves[id];
    }

    targetApplied(id: string): TargetAppliedDamage {
        return this.#data.applied[id] ?? {};
    }

    targetAppliedResults(id: string): AppliedResult[] {
        return this.#data.appliedResults[id] ?? [];
    }

    encode(changes?: TargetsDataUpdates): TargetsDataSource {
        return encodeTargetsData(this.#data, changes);
    }
}

export { TargetHelper };
