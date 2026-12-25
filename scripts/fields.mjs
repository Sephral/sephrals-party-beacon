/**
 * What the party window shows about each member, for any game system, without Foundry so the unit tests can run it.
 *
 * A field is one thing about a member: hit points, mana, armor class, hero points, a condition list. Every game system
 * has a preset, a list of fields with the paths where that system keeps the values. The GM switches fields on and off,
 * reorders them, decides who sees each one and adds own fields from a data path. The setup is stored as a small object,
 * this file turns it and the preset into the fields to show and reads their values from an actor.
 *
 * Kinds of fields:
 *   bar     a value out of a maximum as a bar (hit points, mana), tone "health" colors it by how hurt the member is
 *   pips    a few counted points as dots (hero points, wounds), also for values that count up ("inverse")
 *   number  one number as a chip (armor class), optionally with a sign
 *   text    any short text as a chip (the speed, "+7")
 *   flag    a chip that only shows while it is true (inspiration)
 *   status  the condition icons of the actor
 *   subtitle  (a text with `subtitle: true`) the line under the name, for example "Cleric 5"
 */

/** The kinds a custom field may have. */
export const CUSTOM_KINDS = ["bar", "pips", "number", "text"];

/** The groups of people a field can be shown to. */
export const AUDIENCES = ["all", "owners", "gm"];

/* -------------------------------------------- */
/*  Reading values                              */
/* -------------------------------------------- */

/**
 * Read a property by a dotted path.
 * @param {object} object
 * @param {string} path
 * @returns {*}
 */
export function getPath(object, path) {
  let current = object;
  for ( const key of String(path).split(".") ) {
    if ( current === null || current === undefined ) return undefined;
    current = current[key];
  }
  return current;
}

/**
 * The first of several paths that holds a value.
 * @param {object} actor
 * @param {string[]} paths
 * @returns {*}
 */
function firstAt(actor, paths) {
  for ( const path of paths ) {
    const value = getPath(actor, path);
    if ( value !== undefined && value !== null && value !== "" ) return value;
  }
  return undefined;
}

/**
 * A finite number or null.
 * @param {*} value
 * @returns {number|null}
 */
function num(value) {
  if ( value === null || value === undefined || value === "" || typeof value === "boolean" ) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Shares of the health some systems tie penalties to, from the first to the worst. */
export const HEALTH_STEPS = {half: 1 / 2, third: 1 / 3, quarter: 1 / 4};

/**
 * A bar from a value and a maximum. Health bars say how hurt the member is, "inverse" counts the other way round
 * (a value that is marked, where more is worse). In a system with penalties below certain shares of the health
 * ("steps") those shares decide how hurt the member is, and the bar names the worst one it is below.
 * @param {number} value
 * @param {number} max
 * @param {{temp?: number, inverse?: boolean, health?: boolean, steps?: string[]}} [options]
 * @returns {{kind: "bar", value: number, max: number, temp: number, percent: number, state: string, text: string,
 *   step?: string}}
 */
export function makeBar(value, max, {temp = 0, inverse = false, health = false, steps = null} = {}) {
  const left = inverse ? max - value : value;
  const percent = Math.min(Math.max(Math.round(left / max * 100), 0), 100);
  const bar = {kind: "bar", value, max, temp, percent, state: "plain", text: `${value} / ${max}`};
  if ( !health ) return bar;
  if ( steps ) {
    const below = steps.filter(step => left / max < HEALTH_STEPS[step]);
    bar.step = below.at(-1) ?? "";
    bar.state = (left <= 0) ? "down" : (below.length === steps.length) ? "critical" : below.length ? "hurt" : "healthy";
  }
  else bar.state = (left <= 0) ? "down" : (percent <= 25) ? "critical" : (percent <= 60) ? "hurt" : "healthy";
  return bar;
}

/**
 * A reader for a bar at a path: an object with a value and a maximum. It reads nothing for a maximum of zero, so a
 * creature without mana shows no mana bar.
 * @param {string} path
 * @param {object} [options]
 * @param {boolean} [options.health]
 * @param {boolean} [options.inverse]
 * @param {string[]} [options.steps]   Names from HEALTH_STEPS
 * @returns {Function}
 */
export function barAt(path, {health = false, inverse = false, steps = null} = {}) {
  return actor => {
    const data = getPath(actor, path);
    if ( !data || (typeof data !== "object") ) return null;
    const max = num(data.effectiveMax ?? data.max);
    const value = num(data.value);
    if ( (max === null) || (value === null) || (max <= 0) ) return null;
    return makeBar(value, max, {temp: Math.max(num(data.temp) ?? 0, 0), inverse, health, steps});
  };
}

/**
 * A reader for counted points at a path, shown as dots when there are few of them.
 * @param {string} path
 * @param {{inverse?: boolean}} [options]
 * @returns {Function}
 */
export function pipsAt(path, {inverse = false} = {}) {
  return actor => {
    const data = getPath(actor, path);
    if ( !data || (typeof data !== "object") ) return null;
    const max = num(data.max);
    const value = num(data.value);
    if ( (max === null) || (value === null) || (max <= 0) ) return null;
    const dots = max <= 12;
    return {kind: "pips", value, max, inverse, dots, text: `${value} / ${max}`,
      pips: dots ? Array.from({length: max}, (_, i) => i < value) : []};
  };
}

/**
 * A reader for one number at a path. A modifier shows its sign. Zero stays out when hideZero is set.
 * @param {string|string[]} paths
 * @param {{signed?: boolean, hideZero?: boolean}} [options]
 * @returns {Function}
 */
export function numberAt(paths, {signed = false, hideZero = false} = {}) {
  const list = Array.isArray(paths) ? paths : [paths];
  return actor => {
    const value = num(firstAt(actor, list));
    if ( value === null || (hideZero && value === 0) ) return null;
    return {kind: "number", value, text: (signed && value > 0) ? `+${value}` : String(value)};
  };
}

/**
 * A reader for a short text at a path.
 * @param {string} path
 * @returns {Function}
 */
export function textAt(path) {
  return actor => {
    const value = getPath(actor, path);
    return (typeof value === "string" || typeof value === "number") && String(value).trim()
      ? {kind: "text", text: String(value).trim()} : null;
  };
}

/**
 * A reader for a chip that shows while a path is true.
 * @param {string} path
 * @returns {Function}
 */
export function flagAt(path) {
  return actor => (getPath(actor, path) ? {kind: "flag", text: ""} : null);
}

/**
 * The level line of a member: "Cleric 5" or "Cleric 5 / Rogue 2" where the system lists classes, else "Level 5".
 * @param {string[]} paths   Where the system keeps the level.
 * @returns {Function}
 */
function levelText(paths) {
  return (actor, ctx) => {
    const classes = Object.values(actor?.classes ?? {}).filter(item => item?.name);
    if ( classes.length ) {
      // D&D 5e: class items with system.levels, Pathfinder 1e: class entries with level
      return {kind: "text", text: classes.map(item => `${item.name} ${num(item.system?.levels ?? item.level) ?? ""}`.trim()).join(" / ")};
    }
    const level = num(firstAt(actor, paths));
    return level ? {kind: "text", text: ctx.t("SPB.Field.levelText", {level})} : null;
  };
}

/**
 * The conditions of an actor as {name, img}, the ones the token shows. A broken effect is skipped.
 * @param {object} actor
 * @param {number} [limit]
 * @returns {{name: string, img: string}[]}
 */
export function readStatuses(actor, limit = 8) {
  let list;
  try {
    list = actor?.temporaryEffects ?? [...(actor?.effects ?? [])].filter(effect => !effect.disabled);
  } catch {
    list = [];
  }
  const out = [];
  for ( const effect of list ) {
    const img = effect?.img ?? effect?.icon;
    if ( !img ) continue;
    out.push({name: String(effect.name ?? effect.label ?? ""), img});
    if ( out.length >= limit ) break;
  }
  return out;
}

/* -------------------------------------------- */
/*  System specific readers                     */
/* -------------------------------------------- */

/**
 * The spell slots of a D&D 5e character as one bar: slots left out of all slots, pact slots included.
 * @param {object} actor
 * @returns {object|null}
 */
export function dnd5eSlots(actor) {
  const spells = getPath(actor, "system.spells");
  if ( !spells || (typeof spells !== "object") ) return null;
  let value = 0;
  let max = 0;
  for ( const [key, slot] of Object.entries(spells) ) {
    if ( !/^(spell\d|pact)$/.test(key) ) continue;
    const m = num(slot?.max);
    if ( !m || (m <= 0) ) continue;
    max += m;
    value += Math.min(num(slot.value) ?? 0, m);
  }
  return (max > 0) ? makeBar(value, max) : null;
}

/**
 * The death saves of a D&D 5e character, only while it lies at 0 hit points.
 * @param {object} actor
 * @returns {object|null}
 */
export function dnd5eDeathSaves(actor) {
  const hp = num(getPath(actor, "system.attributes.hp.value"));
  const death = getPath(actor, "system.attributes.death");
  if ( (hp === null) || (hp > 0) || !death ) return null;
  return {kind: "text", text: `${num(death.success) ?? 0}✓ ${num(death.failure) ?? 0}✗`};
}

/**
 * The speed of a D&D 5e creature: the walking speed with its unit.
 * @param {object} actor
 * @returns {object|null}
 */
export function dnd5eSpeed(actor) {
  const movement = getPath(actor, "system.attributes.movement");
  const walk = num(movement?.walk);
  return walk ? {kind: "text", text: `${walk} ${movement.units ?? "ft"}`} : null;
}

/**
 * The wounds of a DSA 4.1 actor: what the system counts, else the wound effects.
 * @param {object} actor
 * @returns {object|null}
 */
export function dsaWounds(actor) {
  let count = null;
  if ( typeof actor?.countWounds === "function" ) count = Number(actor.countWounds());
  else count = Array.from(actor?.effects ?? []).filter(e => ["simpleWound", "zoneWound"].includes(e.flags?.["dsa-41"]?.effectId)).length;
  return count > 0 ? {kind: "number", value: count, text: String(count)} : null;
}

/**
 * Hunger or thirst of a DSA 4.1 character, from -6 (starving) to 6 (overfed). Only while the optional rule is on, and
 * only for the characters it counts: the players' heroes and others whose pools the GM has moved.
 * @param {"hunger"|"thirst"} pool
 * @returns {Function}
 */
export function dsaNeed(pool) {
  return actor => {
    if ( actor?.type !== "character" || !globalThis.game?.settings?.get("dsa-41", "hunger-thirst") ) return null;
    const needs = getPath(actor, "system.special.needs");
    const value = num(needs?.[pool]);
    if ( value === null || !(actor.hasPlayerOwner || needs.hunger || needs.thirst) ) return null;
    // from 5 on, in both directions, it makes checks harder
    return {kind: "number", value, warn: Math.abs(value) >= 5, text: value > 0 ? `+${value}` : String(value).replace("-", "\u2212")};
  };
}

/**
 * The first resource bar of the actor's token, for systems without a preset.
 * @param {"bar1"|"bar2"} bar
 * @returns {Function}
 */
function tokenBar(bar) {
  return actor => {
    const attribute = actor?.prototypeToken?.[bar]?.attribute;
    if ( typeof attribute !== "string" || !attribute ) return null;
    const data = getPath(actor, `system.${attribute}`);
    const max = num(data?.max);
    const value = num(data?.value);
    return (max > 0 && value !== null) ? makeBar(value, max, {health: bar === "bar1"}) : null;
  };
}

/* -------------------------------------------- */
/*  Presets                                     */
/* -------------------------------------------- */

/**
 * A field of a preset.
 * @param {string} id
 * @param {string} icon     A Font Awesome class
 * @param {string} kind     bar, pips, number, text, flag or status
 * @param {Function|null} read
 * @param {object} [more]   tone, subtitle, on (default true), who (default "all")
 * @returns {object}
 */
function field(id, icon, kind, read, more = {}) {
  return {id, label: `SPB.Field.${id}`, icon: `fa-solid fa-${icon}`, kind, read, tone: "plain", on: true, who: "all", ...more};
}

const HP = (path = "system.attributes.hp") => field("hp", "heart", "bar", barAt(path, {health: true}), {tone: "health"});
const CONDITIONS = () => field("conditions", "bolt", "status", null);

const DND5E = [
  HP(),
  field("level", "star", "text", levelText(["system.details.level"]), {subtitle: true}),
  field("ac", "shield-halved", "number", numberAt("system.attributes.ac.value")),
  field("spellSlots", "wand-sparkles", "bar", dnd5eSlots, {tone: "mana"}),
  CONDITIONS(),
  field("deathSaves", "skull", "text", dnd5eDeathSaves, {who: "owners"}),
  field("inspiration", "sun", "flag", flagAt("system.attributes.inspiration")),
  field("exhaustion", "bed", "number", numberAt("system.attributes.exhaustion", {hideZero: true})),
  field("passive", "eye", "number", numberAt("system.skills.prc.passive"), {on: false, who: "owners"}),
  field("speed", "person-running", "text", dnd5eSpeed, {on: false}),
  field("spellDc", "bullseye", "number", numberAt("system.attributes.spell.dc"), {on: false, who: "owners"}),
  field("hitDice", "dice-d20", "bar", barAt("system.attributes.hd"), {tone: "stamina", on: false, who: "owners"})
];

const PF2E = [
  HP(),
  field("level", "star", "text", levelText(["system.details.level.value"]), {subtitle: true}),
  field("ac", "shield-halved", "number", numberAt("system.attributes.ac.value")),
  CONDITIONS(),
  field("heroPoints", "medal", "pips", pipsAt("system.resources.heroPoints")),
  field("focusPoints", "hand-sparkles", "pips", pipsAt("system.resources.focus"), {tone: "mana"}),
  field("perception", "eye", "number", numberAt(["perception.mod", "system.perception.value", "system.perception.mod"], {signed: true}),
    {on: false, who: "owners"}),
  field("fortitude", "dumbbell", "number", numberAt(["saves.fortitude.mod", "system.saves.fortitude.value"], {signed: true}), {on: false, who: "owners"}),
  field("reflex", "person-running", "number", numberAt(["saves.reflex.mod", "system.saves.reflex.value"], {signed: true}), {on: false, who: "owners"}),
  field("will", "brain", "number", numberAt(["saves.will.mod", "system.saves.will.value"], {signed: true}), {on: false, who: "owners"}),
  field("classDc", "bullseye", "number", numberAt("system.attributes.classDC.value"), {on: false, who: "owners"})
];

const PF1 = [
  HP(),
  field("level", "star", "text", levelText(["system.details.level.value"]), {subtitle: true}),
  field("ac", "shield-halved", "number", numberAt(["system.attributes.ac.normal.total", "system.attributes.ac.total"])),
  CONDITIONS(),
  field("nonlethal", "hand-fist", "number", numberAt("system.attributes.hp.nonlethal", {hideZero: true})),
  field("perception", "eye", "number", numberAt("system.skills.per.mod", {signed: true}), {on: false, who: "owners"}),
  field("cmd", "hand-back-fist", "number", numberAt("system.attributes.cmd.total"), {on: false, who: "owners"}),
  field("fortitude", "dumbbell", "number", numberAt("system.attributes.savingThrows.fort.total", {signed: true}), {on: false, who: "owners"}),
  field("reflex", "person-running", "number", numberAt("system.attributes.savingThrows.ref.total", {signed: true}), {on: false, who: "owners"}),
  field("will", "brain", "number", numberAt("system.attributes.savingThrows.will.total", {signed: true}), {on: false, who: "owners"})
];

const SWADE = [
  field("wounds", "droplet", "pips", pipsAt("system.wounds", {inverse: true}), {tone: "health"}),
  field("fatigue", "bed", "pips", pipsAt("system.fatigue", {inverse: true})),
  field("bennies", "coins", "pips", pipsAt("system.bennies")),
  field("parry", "shield-halved", "number", numberAt("system.stats.parry.value")),
  field("toughness", "shield", "number", numberAt("system.stats.toughness.value")),
  CONDITIONS(),
  field("powerPoints", "wand-magic-sparkles", "bar", barAt("system.powerPoints.general"), {tone: "mana", on: false}),
  field("rank", "ranking-star", "text", textAt("system.advances.rank"), {subtitle: true, on: false})
];

const CRUCIBLE = [
  field("health", "heart", "bar", barAt("system.resources.health", {health: true}), {tone: "health"}),
  field("level", "star", "text", levelText(["system.advancement.level"]), {subtitle: true}),
  field("physical", "shield-halved", "number", numberAt("system.defenses.physical.total")),
  CONDITIONS(),
  field("morale", "brain", "bar", barAt("system.resources.morale")),
  field("wounds", "droplet", "pips", pipsAt("system.resources.wounds", {inverse: true}), {tone: "health"}),
  field("action", "bolt", "pips", pipsAt("system.resources.action"), {on: false}),
  field("focus", "hand-sparkles", "pips", pipsAt("system.resources.focus"), {tone: "mana", on: false}),
  field("heroism", "medal", "pips", pipsAt("system.resources.heroism"), {on: false}),
  field("madness", "hurricane", "pips", pipsAt("system.resources.madness", {inverse: true}), {on: false})
];

const DAGGERHEART = [
  field("hp", "heart", "pips", pipsAt("system.resources.hitPoints", {inverse: true}), {tone: "health"}),
  field("stress", "bolt-lightning", "pips", pipsAt("system.resources.stress", {inverse: true})),
  field("hope", "sun", "pips", pipsAt("system.resources.hope")),
  field("armor", "shield-halved", "pips", pipsAt("system.resources.armor")),
  field("evasion", "person-running", "number", numberAt("system.evasion")),
  field("level", "star", "text", levelText(["system.levelData.level.current"]), {subtitle: true}),
  CONDITIONS()
];

// Tormenta20 keeps life in "pv" and mana in "pm"; initiative and perception are skills
const TORMENTA20 = [
  HP("system.attributes.pv"),
  field("level", "star", "text", levelText(["system.attributes.nivel.value"]), {subtitle: true}),
  field("defense", "shield-halved", "number", numberAt("system.attributes.defesa.value")),
  field("mana", "wand-sparkles", "bar", barAt("system.attributes.pm"), {tone: "mana"}),
  CONDITIONS(),
  field("initiative", "person-running", "number", numberAt("system.pericias.inic.value", {signed: true}), {on: false, who: "owners"}),
  field("perception", "eye", "number", numberAt("system.pericias.perc.value", {signed: true}), {on: false, who: "owners"})
];

const COC7 = [
  HP("system.attribs.hp"),
  field("mp", "brain", "bar", barAt("system.attribs.mp"), {tone: "mana"}),
  field("san", "face-dizzy", "bar", barAt("system.attribs.san")),
  field("luck", "clover", "number", numberAt("system.attribs.lck.value")),
  CONDITIONS()
];

const SHADOWDARK = [
  HP(),
  field("level", "star", "text", levelText(["system.level.value"]), {subtitle: true}),
  field("ac", "shield-halved", "number", numberAt("system.attributes.ac.value")),
  field("luck", "clover", "flag", flagAt("system.luck.available")),
  CONDITIONS()
];

const PROJECTFU = [
  HP("system.resources.hp"),
  field("mp", "brain", "bar", barAt("system.resources.mp"), {tone: "mana"}),
  field("level", "ranking-star", "text", levelText(["system.level.value"]), {subtitle: true}),
  field("def", "shield-halved", "number", numberAt("system.derived.def.value")),
  field("mdef", "shield", "number", numberAt("system.derived.mdef.value")),
  field("fp", "star", "number", numberAt("system.resources.fp.value")),
  CONDITIONS(),
  field("ip", "suitcase", "bar", barAt("system.resources.ip"), {on: false}),
  field("zenit", "coins", "number", numberAt("system.resources.zenit.value"), {on: false})
];

const DSA41 = [
  field("lep", "heart", "bar", barAt("system.base.resources.vitality", {health: true, steps: ["half", "third", "quarter"]}), {tone: "health"}),
  field("aup", "wind", "bar", barAt("system.base.resources.endurance"), {tone: "stamina"}),
  field("asp", "wand-sparkles", "bar", barAt("system.base.resources.astralEnergy"), {tone: "mana"}),
  field("kap", "hands-praying", "bar", barAt("system.base.resources.karmicEnergy"), {tone: "faith"}),
  field("wounds", "droplet", "number", dsaWounds),
  field("hunger", "utensils", "number", dsaNeed("hunger")),
  field("thirst", "glass-water", "number", dsaNeed("thirst")),
  CONDITIONS()
];

const GENERIC = [
  field("bar1", "heart", "bar", tokenBar("bar1"), {tone: "health"}),
  field("bar2", "circle-half-stroke", "bar", tokenBar("bar2"), {tone: "mana"}),
  CONDITIONS()
];

/** The presets by game system id. */
export const PRESETS = {
  dnd5e: DND5E, pf2e: PF2E, sf2e: PF2E, pf1: PF1, swade: SWADE, crucible: CRUCIBLE, daggerheart: DAGGERHEART, CoC7: COC7,
  shadowdark: SHADOWDARK, projectfu: PROJECTFU, "dsa-41": DSA41, tormenta20: TORMENTA20
};

/**
 * The preset of a game system. Systems without one get the two resource bars of their tokens and the conditions.
 * @param {string} systemId
 * @returns {object[]}
 */
export function presetFor(systemId) {
  return PRESETS[systemId] ?? GENERIC;
}

/* -------------------------------------------- */
/*  The GM's setup                              */
/* -------------------------------------------- */

/**
 * Clean text: a string, trimmed, length limited.
 * @param {*} value
 * @param {number} max
 * @returns {string}
 */
function clean(value, max) {
  return (typeof value === "string") ? value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
}

/**
 * The setup of the GM, cleaned: the order of the fields with their switches and audiences, and the own fields.
 * @param {*} value
 * @returns {{fields: {id: string, on?: boolean, who?: string}[], custom: object[]}}
 */
export function normalizeSetup(value) {
  const custom = [];
  const seenCustom = new Set();
  for ( const entry of Array.isArray(value?.custom) ? value.custom : [] ) {
    const id = clean(entry?.id, 40).replace(/[^\w-]/g, "");
    const path = clean(entry?.path, 200);
    const label = clean(entry?.label, 40);
    if ( !id || !path || !label || seenCustom.has(id) ) continue;
    seenCustom.add(id);
    custom.push({id, label, path, icon: /^[\w -]{1,60}$/.test(entry.icon ?? "") ? entry.icon : "fa-solid fa-circle",
      kind: CUSTOM_KINDS.includes(entry.kind) ? entry.kind : "number",
      on: entry.on !== false, who: AUDIENCES.includes(entry.who) ? entry.who : "all"});
  }
  const fields = [];
  const seen = new Set();
  for ( const entry of Array.isArray(value?.fields) ? value.fields : [] ) {
    const id = clean(entry?.id, 40);
    if ( !id || seen.has(id) ) continue;
    seen.add(id);
    const item = {id};
    if ( typeof entry.on === "boolean" ) item.on = entry.on;
    if ( AUDIENCES.includes(entry.who) ) item.who = entry.who;
    fields.push(item);
  }
  return {fields, custom};
}

/**
 * The definition of an own field: a reader by its kind.
 * @param {{id: string, label: string, path: string, icon: string, kind: string, on: boolean, who: string}} entry
 * @returns {object}
 */
export function customField(entry) {
  const readers = {bar: barAt(entry.path), pips: pipsAt(entry.path), number: numberAt(entry.path), text: textAt(entry.path)};
  return {id: entry.id, label: entry.label, icon: entry.icon, kind: entry.kind, read: readers[entry.kind] ?? readers.number,
    tone: "plain", on: entry.on, who: entry.who, custom: true, path: entry.path};
}

/**
 * The fields to show, in order, with their switches and audiences resolved: the order of the setup first, fields the
 * setup does not know yet (a preset gained one) after it, own fields last.
 * @param {*} setup
 * @param {object[]} preset
 * @returns {object[]}
 */
export function resolveFields(setup, preset) {
  const normal = normalizeSetup(setup);
  const defs = new Map(preset.map(def => [def.id, def]));
  for ( const entry of normal.custom ) defs.set(entry.id, customField(entry));
  const order = normal.fields.filter(item => defs.has(item.id));
  const known = new Set(order.map(item => item.id));
  for ( const id of defs.keys() ) if ( !known.has(id) ) order.push({id});
  return order.map(item => {
    const def = defs.get(item.id);
    return {...def, on: item.on ?? def.on, who: item.who ?? def.who};
  });
}

/**
 * The setup with every field spelled out, so a move or a switch has something to change.
 * @param {*} setup
 * @param {object[]} preset
 * @returns {{fields: object[], custom: object[]}}
 */
export function materialize(setup, preset) {
  const resolved = resolveFields(setup, preset);
  return {fields: resolved.map(def => ({id: def.id, on: def.on, who: def.who})), custom: normalizeSetup(setup).custom};
}

/**
 * Change one field of a setup: its switch or its audience.
 * @param {*} setup
 * @param {object[]} preset
 * @param {string} id
 * @param {{on?: boolean, who?: string}} patch
 * @returns {object}
 */
export function setField(setup, preset, id, patch) {
  const full = materialize(setup, preset);
  const item = full.fields.find(entry => entry.id === id);
  if ( !item ) return full;
  if ( typeof patch.on === "boolean" ) item.on = patch.on;
  if ( AUDIENCES.includes(patch.who) ) item.who = patch.who;
  const own = full.custom.find(entry => entry.id === id);
  if ( own ) Object.assign(own, {on: item.on, who: item.who});
  return full;
}

/**
 * Move a field one place up or down.
 * @param {*} setup
 * @param {object[]} preset
 * @param {string} id
 * @param {-1|1} direction
 * @returns {object}
 */
export function moveField(setup, preset, id, direction) {
  const full = materialize(setup, preset);
  const index = full.fields.findIndex(entry => entry.id === id);
  const target = index + direction;
  if ( index < 0 || target < 0 || target >= full.fields.length ) return full;
  [full.fields[index], full.fields[target]] = [full.fields[target], full.fields[index]];
  return full;
}

/**
 * Add an own field at the end.
 * @param {*} setup
 * @param {object[]} preset
 * @param {{label: string, path: string, icon?: string, kind?: string}} input
 * @returns {object}
 */
export function addCustomField(setup, preset, input) {
  const full = materialize(setup, preset);
  const base = clean(input.label, 40).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "field";
  let id = `custom-${base}`;
  for ( let n = 2; full.fields.some(entry => entry.id === id); n++ ) id = `custom-${base}-${n}`;
  const next = normalizeSetup({fields: [...full.fields, {id}], custom: [...full.custom, {...input, id, on: true, who: "all"}]});
  return next.custom.some(entry => entry.id === id) ? next : full;
}

/**
 * Remove an own field.
 * @param {*} setup
 * @param {object[]} preset
 * @param {string} id
 * @returns {object}
 */
export function removeCustomField(setup, preset, id) {
  const full = materialize(setup, preset);
  return {fields: full.fields.filter(entry => entry.id !== id), custom: full.custom.filter(entry => entry.id !== id)};
}

/* -------------------------------------------- */
/*  Reading a member                            */
/* -------------------------------------------- */

/**
 * May a user see a field of a member? The GM always, everyone for "all", the owners of the character for "owners".
 * @param {"all"|"owners"|"gm"} who
 * @param {{isGM: boolean, isOwner: boolean}} viewer
 * @returns {boolean}
 */
export function mayShow(who, {isGM, isOwner}) {
  if ( isGM ) return true;
  if ( who === "all" ) return true;
  if ( who === "owners" ) return !!isOwner;
  return false;
}

/**
 * What the window shows of one member: the subtitle, the bars, the dots, the chips and the conditions, only the fields
 * the viewer may see and the actor has.
 * @param {object} actor
 * @param {object[]} fields   From resolveFields.
 * @param {{isGM: boolean, isOwner: boolean}} viewer
 * @param {{t: Function}} ctx
 * @returns {{subtitle: string, bars: object[], pips: object[], chips: object[], statuses: object[], health: object|null}}
 */
export function readMember(actor, fields, viewer, ctx) {
  const out = {subtitle: "", bars: [], pips: [], chips: [], statuses: [], health: null};
  for ( const def of fields ) {
    if ( !def.on || !mayShow(def.who, viewer) ) continue;
    let value = null;
    try {
      if ( def.kind === "status" ) {
        out.statuses = readStatuses(actor);
        continue;
      }
      value = def.read?.(actor, ctx) ?? null;
    } catch {
      value = null;
    }
    if ( !value ) continue;
    const item = {...value, id: def.id, label: def.label, icon: def.icon, tone: def.tone, custom: !!def.custom};
    if ( def.subtitle && item.kind === "text" ) out.subtitle = item.text;
    else if ( item.kind === "bar" ) out.bars.push(item);
    else if ( item.kind === "pips" ) out.pips.push(item);
    else out.chips.push(item);
    if ( (def.tone === "health") && !out.health && (item.kind === "bar") ) out.health = item;
  }
  return out;
}

/**
 * The party in one glance: how healthy it is as a whole and who needs attention.
 * @param {{name: string, member: object}[]} members   Each with the result of readMember.
 * @returns {{percent: number, state: string, down: string[], critical: string[], hurt: string[],
 *   steps: {step: string, names: string[]}[], conditions: number}|null}   A member of a system with steps is listed
 *   under the worst step it is below, the worst step first, and not under critical or hurt.
 */
export function summarize(members) {
  const withHealth = members.filter(entry => entry.member.health);
  if ( !withHealth.length ) return null;
  const total = withHealth.reduce((sum, entry) => sum + entry.member.health.max, 0);
  const left = withHealth.reduce((sum, entry) => sum + Math.max(entry.member.health.value, 0), 0);
  const percent = total > 0 ? Math.min(Math.round(left / total * 100), 100) : 0;
  const named = test => withHealth.filter(entry => test(entry.member.health)).map(entry => entry.name);
  return {
    percent,
    state: (percent <= 25) ? "critical" : (percent <= 60) ? "hurt" : "healthy",
    down: named(health => health.state === "down"),
    critical: named(health => !("step" in health) && health.state === "critical"),
    hurt: named(health => !("step" in health) && health.state === "hurt"),
    steps: Object.keys(HEALTH_STEPS).reverse().map(step => ({step, names: named(health => health.step === step && health.state !== "down")}))
      .filter(entry => entry.names.length),
    conditions: members.reduce((sum, entry) => sum + entry.member.statuses.length, 0)
  };
}

/**
 * Data paths worth offering for an own field: every number, text or value/max pair of the actor's system data, a few
 * levels deep. The window offers them while the GM types a path.
 * @param {object} system   The system data of an actor.
 * @param {number} [limit]
 * @returns {string[]}
 */
export function suggestPaths(system, limit = 400) {
  const out = [];
  const walk = (value, path, depth) => {
    if ( out.length >= limit || depth > 4 || value === null || typeof value !== "object" ) return;
    if ( Array.isArray(value) ) return;
    for ( const [key, child] of Object.entries(value) ) {
      if ( key.startsWith("_") ) continue;
      const next = `${path}.${key}`;
      if ( child !== null && typeof child === "object" && !Array.isArray(child) ) {
        if ( "value" in child && "max" in child ) out.push(next);
        walk(child, next, depth + 1);
      } else if ( typeof child === "number" || (typeof child === "string" && child.length > 0 && child.length < 40) ) {
        out.push(next);
      }
    }
  };
  walk(system, "system", 0);
  return out;
}
