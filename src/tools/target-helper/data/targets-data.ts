import { R, SYSTEM, TokenDocumentPF2e, z, zClientDocument, zDocumentUUID, zSafeArray } from "foundry-helpers";
import { SAVE_TYPES } from "foundry-helpers/dist";
import { zTargetSaveInstance } from ".";

const AREA_TYPE = ["area-fire", "auto-fire"] as const;
const TARGET_MESSAGE_TYPE = ["area", "damage", "spell", "action", "check", "strike"] as const;

const zSaveVariant = z.object({
    basic: z.boolean().default(false),
    dc: z.number().min(0),
    saves: z.record(z.string(), zTargetSaveInstance).default({}),
    statistic: z.enum(SAVE_TYPES),
});

const zSaveVariants = z.record(z.string(), zSaveVariant).default({});

const zAppliedDamages = z.record(z.union([z.string(), z.number()]), z.boolean()).default({});
const zTargetsAppliedDamages = z.record(z.string(), zAppliedDamages).default({});

/**
 * A single "takes N damage" result captured off pf2e core's own damage-taken
 * announcement message before it's cancelled (see mergeDamage in
 * target-helper/tool/damage.ts). `content`/`flavor` are whatever core already
 * rendered (including its own revert-damage button markup), and
 * `appliedDamage` is exactly the flags.pf2e.appliedDamage payload core's own
 * revertDamage handler expects (fromUuidSync(appliedDamage.uuid).undoDamage(...)).
 * Stored as an array per target - a target can be damaged more than once from
 * the same message (repeated DAMAGE clicks, splash + a regular hit), and each
 * needs its own undo rather than one overwriting the last.
 */
const zAppliedResult = z.object({
    content: z.string(),
    flavor: z.string().default(""),
    appliedDamage: z.record(z.string(), z.unknown()),
    reverted: z.boolean().default(false),
});
const zTargetsAppliedResults = z.record(z.string(), z.array(zAppliedResult).default([])).default({});

const zTokenDocumentArrayDecode = zSafeArray(zDocumentUUID("Token"), true).transform((uuids) => {
    return R.pipe(
        R.isArray(uuids) ? uuids : [],
        R.map((uuid): TokenDocumentPF2e | null => fromUuidSync(uuid, { strict: false })),
        R.filter(R.isTruthy),
        R.uniqueBy((token) => token.flags[SYSTEM.id].troop?.id ?? token.actor?.uuid ?? token.uuid),
    );
});

const zTokenDocumentArrayEncode = z
    .array(zClientDocument("Token"))
    .transform((tokens) => tokens.map((token) => token.uuid));

const zBaseTargetsData = z.object({
    applied: zTargetsAppliedDamages,
    appliedResults: zTargetsAppliedResults,
    area: z.enum(AREA_TYPE).nullish().default(null),
    author: zDocumentUUID("Actor").nullish().default(null),
    expended: z.number().min(0).default(0),
    item: zDocumentUUID("Item").nullish().default(null),
    isRegen: z.boolean().default(false),
    // set only when a "damage" message is the result of mergeDamage folding a
    // roll into its origin spell/action card - lets the render dispatcher
    // know to also re-attach the origin card's own buttons (Set Targets,
    // Roll NPC Saves, the Save DC/Roll Damage wrapping) into the flavor-
    // hosted card on every re-render, since the "damage" type alone only
    // triggers the damage-side (per-target apply) rendering.
    mergedType: z.enum(["spell", "action", "strike"]).nullish().default(null),
    options: z.array(z.string()).default([]),
    private: z.boolean().default(false),
    saveVariants: zSaveVariants,
    splashIndex: z.number().default(-1),
    traits: z.array(z.string()).default([]),
    type: z.enum(TARGET_MESSAGE_TYPE),
});

const zDecodeTargetsData = zBaseTargetsData.extend({
    splashTargets: zTokenDocumentArrayDecode,
    targets: zTokenDocumentArrayDecode,
});

const zEncodeTargetsData = zBaseTargetsData.extend({
    splashTargets: zTokenDocumentArrayEncode,
    targets: zTokenDocumentArrayEncode,
});

const zTargetsData = zDecodeTargetsData;

function encodeTargetsData(data: TargetsData, changes?: TargetsDataUpdates): TargetsDataSource {
    const encoded = zEncodeTargetsData.parse(data);
    return changes ? foundry.utils.mergeObject(encoded, changes, { inplace: true }) : encoded;
}

type TargetsDataSource = z.input<typeof zBaseTargetsData> & z.input<typeof zDecodeTargetsData>;
type TargetsData = z.output<typeof zTargetsData>;

type SaveVariantSource = z.input<typeof zSaveVariant>;
type SaveVariant = z.output<typeof zSaveVariant>;

type SaveVariantsSource = z.input<typeof zSaveVariants>;
type SaveVariants = z.output<typeof zSaveVariants>;

type AppliedDamagesSource = z.input<typeof zAppliedDamages>;
type AppliedDamages = z.output<typeof zAppliedDamages>;

type TargetsAppliedDamagesSources = z.input<typeof zTargetsAppliedDamages>;
type TargetsAppliedDamages = z.output<typeof zTargetsAppliedDamages>;

type TargetAppliedDamage = z.output<typeof zAppliedDamages>;

type AppliedResultSource = z.input<typeof zAppliedResult>;
type AppliedResult = z.output<typeof zAppliedResult>;

type TargetsAppliedResultsSource = z.input<typeof zTargetsAppliedResults>;
type TargetsAppliedResults = z.output<typeof zTargetsAppliedResults>;

type TargetsDataUpdates = {
    [k in keyof TargetsDataSource]?: TargetsDataSource[k] | ForcedReplacement | ForcedDeletion;
};

export { encodeTargetsData, zSaveVariant, zSaveVariants, zTargetsData, zTokenDocumentArrayDecode };
export type {
    AppliedDamages,
    AppliedDamagesSource,
    AppliedResult,
    AppliedResultSource,
    SaveVariant,
    SaveVariants,
    SaveVariantSource,
    SaveVariantsSource,
    TargetAppliedDamage,
    TargetsAppliedDamages,
    TargetsAppliedDamagesSources,
    TargetsAppliedResults,
    TargetsAppliedResultsSource,
    TargetsData,
    TargetsDataSource,
    TargetsDataUpdates,
};
