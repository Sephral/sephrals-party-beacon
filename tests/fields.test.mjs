/**
 * Unit tests for the member fields: the readers, the presets, the setup of the GM and the summary. They run with
 * `npm test` and need no Foundry.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {AUDIENCES, PRESETS, addCustomField, barAt, dnd5eDeathSaves, dnd5eSlots, getPath, makeBar, materialize, mayShow, moveField,
  normalizeSetup, numberAt, pipsAt, presetFor, readMember, readStatuses, removeCustomField, resolveFields, setField,
  suggestPaths, summarize} from "../scripts/fields.mjs";

const ctx = {t: (key, data) => `${key}:${data?.level ?? ""}`};
const viewer = {isGM: false, isOwner: false};
const gm = {isGM: true, isOwner: true};

const hero = {
  name: "Ari",
  system: {
    attributes: {hp: {value: 12, max: 40, temp: 3}, ac: {value: 17}, exhaustion: 0, inspiration: true,
      movement: {walk: 30, units: "ft"}, death: {success: 1, failure: 0}},
    spells: {spell1: {value: 2, max: 4}, spell2: {value: 1, max: 2}, spell3: {value: 0, max: 0}, pact: {value: 0, max: 0}},
    details: {level: 5}
  },
  temporaryEffects: [{name: "Prone", img: "prone.svg"}]
};

test("getPath reads dotted paths and survives gaps", () => {
  assert.equal(getPath({a: {b: 3}}, "a.b"), 3);
  assert.equal(getPath({a: null}, "a.b"), undefined);
  assert.equal(getPath(null, "a"), undefined);
});

test("makeBar: health bars say how hurt, inverse bars count the other way", () => {
  assert.equal(makeBar(20, 20, {health: true}).state, "healthy");
  assert.equal(makeBar(12, 20, {health: true}).state, "hurt");
  assert.equal(makeBar(5, 20, {health: true}).state, "critical");
  assert.equal(makeBar(0, 20, {health: true}).state, "down");
  assert.equal(makeBar(30, 20, {health: true}).percent, 100);
  assert.equal(makeBar(3, 20).state, "plain");
  const marked = makeBar(5, 6, {inverse: true, health: true});
  assert.equal(marked.state, "critical");
  assert.equal(makeBar(6, 6, {inverse: true, health: true}).state, "down");
});

test("barAt reads value, maximum and temporary points and hides what is not a resource", () => {
  const read = barAt("system.attributes.hp", {health: true});
  const bar = read(hero);
  assert.deepEqual([bar.value, bar.max, bar.temp, bar.percent, bar.text], [12, 40, 3, 30, "12 / 40"]);
  assert.equal(barAt("system.attributes.hp")({system: {attributes: {hp: {value: 5, max: 20, effectiveMax: 10}}}}).percent, 50);
  assert.equal(read({system: {attributes: {hp: {value: 0, max: 0}}}}), null);
  assert.equal(read({system: {attributes: {hp: 7}}}), null);
  assert.equal(read({system: {}}), null);
  assert.equal(read(null), null);
});

test("pipsAt makes dots for a few points and none for many", () => {
  const few = pipsAt("system.p")({system: {p: {value: 2, max: 3}}});
  assert.deepEqual(few.pips, [true, true, false]);
  assert.equal(few.dots, true);
  const many = pipsAt("system.p")({system: {p: {value: 20, max: 40}}});
  assert.equal(many.dots, false);
  assert.equal(pipsAt("system.p")({system: {p: {value: 0, max: 0}}}), null);
});

test("numberAt signs modifiers, hides zero on request and tries several paths", () => {
  assert.equal(numberAt("system.a", {signed: true})({system: {a: 7}}).text, "+7");
  assert.equal(numberAt("system.a", {signed: true})({system: {a: -1}}).text, "-1");
  assert.equal(numberAt("system.a", {hideZero: true})({system: {a: 0}}), null);
  assert.equal(numberAt(["system.x", "system.a"])({system: {a: 4}}).value, 4);
  assert.equal(numberAt("system.a")({system: {a: true}}), null);
  assert.equal(numberAt("system.a")({system: {a: "abc"}}), null);
});

test("dnd5eSlots adds up all slots, dnd5eDeathSaves only show at 0 hit points", () => {
  const slots = dnd5eSlots(hero);
  assert.deepEqual([slots.value, slots.max], [3, 6]);
  assert.equal(dnd5eSlots({system: {spells: {spell1: {value: 0, max: 0}}}}), null);
  assert.equal(dnd5eDeathSaves(hero), null);
  const down = {system: {attributes: {hp: {value: 0, max: 10}, death: {success: 2, failure: 1}}}};
  assert.equal(dnd5eDeathSaves(down).text, "2✓ 1✗");
});

test("readStatuses lists the temporary effects with a picture and survives a broken actor", () => {
  const actor = {temporaryEffects: [{name: "Prone", img: "a.svg"}, {name: "No picture"}, {name: "Poisoned", img: "b.svg"}]};
  assert.deepEqual(readStatuses(actor), [{name: "Prone", img: "a.svg"}, {name: "Poisoned", img: "b.svg"}]);
  assert.equal(readStatuses(actor, 1).length, 1);
  assert.deepEqual(readStatuses({effects: [{name: "Off", img: "x.svg", disabled: true}, {name: "On", img: "y.svg"}]}), [{name: "On", img: "y.svg"}]);
  assert.deepEqual(readStatuses(null), []);
  assert.deepEqual(readStatuses({get temporaryEffects() { throw new Error("boom"); }, effects: []}), []);
});

test("every preset has unique field ids, labels and icons", () => {
  for ( const [system, fields] of Object.entries({...PRESETS, generic: presetFor("homebrew")}) ) {
    const ids = fields.map(def => def.id);
    assert.equal(new Set(ids).size, ids.length, `${system} ids`);
    for ( const def of fields ) {
      assert.match(def.label, /^SPB\.Field\./, `${system} ${def.id} label`);
      assert.match(def.icon, /^fa-solid fa-/, `${system} ${def.id} icon`);
      assert.ok(["bar", "pips", "number", "text", "flag", "status"].includes(def.kind), `${system} ${def.id} kind`);
      if ( def.kind !== "status" ) assert.equal(typeof def.read, "function", `${system} ${def.id} reader`);
    }
  }
});

test("presetFor: known systems, the generic token bars for the rest", () => {
  assert.equal(presetFor("dnd5e"), PRESETS.dnd5e);
  assert.equal(presetFor("sf2e"), PRESETS.pf2e);
  assert.deepEqual(presetFor("homebrew").map(def => def.id), ["bar1", "bar2", "conditions"]);
  const actor = {prototypeToken: {bar1: {attribute: "life"}, bar2: {attribute: null}}, system: {life: {value: 3, max: 4}}};
  const bar1 = presetFor("homebrew")[0].read(actor);
  assert.equal(bar1.percent, 75);
  assert.equal(presetFor("homebrew")[1].read(actor), null);
});

test("resolveFields: preset order and defaults, the setup overrides them, new preset fields come after", () => {
  const preset = presetFor("dnd5e");
  const defaults = resolveFields(null, preset);
  assert.deepEqual(defaults.map(def => def.id), preset.map(def => def.id));
  assert.equal(defaults.find(def => def.id === "hp").on, true);
  assert.equal(defaults.find(def => def.id === "passive").on, false);
  const custom = resolveFields({fields: [{id: "ac", on: false}, {id: "hp", who: "owners"}, {id: "gone"}]}, preset);
  assert.deepEqual(custom.slice(0, 2).map(def => def.id), ["ac", "hp"]);
  assert.equal(custom[0].on, false);
  assert.equal(custom[1].who, "owners");
  assert.equal(custom.length, preset.length);
  assert.ok(!custom.some(def => def.id === "gone"));
});

test("setField, moveField and materialize change a setup without touching the preset", () => {
  const preset = presetFor("dnd5e");
  const off = setField(null, preset, "ac", {on: false});
  assert.equal(off.fields.find(item => item.id === "ac").on, false);
  const who = setField(off, preset, "hp", {who: "gm"});
  assert.equal(who.fields.find(item => item.id === "hp").who, "gm");
  assert.equal(setField(who, preset, "hp", {who: "nobody"}).fields.find(item => item.id === "hp").who, "gm");
  const moved = moveField(null, preset, "ac", -1);
  assert.deepEqual(moved.fields.slice(0, 3).map(item => item.id), ["hp", "ac", "level"]);
  assert.deepEqual(moveField(null, preset, "hp", -1).fields[0].id, "hp");
  assert.equal(moveField(null, preset, "nope", 1).fields.length, preset.length);
  assert.equal(materialize(null, preset).fields.length, preset.length);
  assert.equal(preset.find(def => def.id === "ac").on, true);
});

test("own fields: add, read, switch and remove", () => {
  const preset = presetFor("dnd5e");
  const added = addCustomField(null, preset, {label: "Hit dice", path: "system.attributes.hd", kind: "bar", icon: "fa-solid fa-dice"});
  assert.equal(added.custom.length, 1);
  assert.equal(added.custom[0].id, "custom-hit-dice");
  const twice = addCustomField(added, preset, {label: "Hit dice", path: "system.x", kind: "number"});
  assert.deepEqual(twice.custom.map(entry => entry.id), ["custom-hit-dice", "custom-hit-dice-2"]);
  const fields = resolveFields(twice, preset);
  assert.equal(fields.at(-1).id, "custom-hit-dice-2");
  assert.equal(fields.at(-1).custom, true);
  const read = fields.find(def => def.id === "custom-hit-dice").read({system: {attributes: {hd: {value: 3, max: 5}}}});
  assert.equal(read.kind, "bar");
  assert.equal(addCustomField(null, preset, {label: "", path: "system.x"}).custom.length, 0);
  assert.equal(addCustomField(null, preset, {label: "X", path: ""}).custom.length, 0);
  const off = setField(twice, preset, "custom-hit-dice", {on: false});
  assert.equal(off.custom.find(entry => entry.id === "custom-hit-dice").on, false);
  const removed = removeCustomField(twice, preset, "custom-hit-dice");
  assert.deepEqual(removed.custom.map(entry => entry.id), ["custom-hit-dice-2"]);
  assert.ok(!removed.fields.some(entry => entry.id === "custom-hit-dice"));
});

test("normalizeSetup drops what is broken", () => {
  const setup = normalizeSetup({fields: [{id: "hp", on: "yes", who: "bad"}, {id: "hp"}, {id: ""}, null], custom: [
    {id: "a b!", label: "L", path: "system.x", kind: "weird", icon: "<script>"}, {id: "c", label: "", path: "p"}, "x"]});
  assert.deepEqual(setup.fields, [{id: "hp"}]);
  assert.equal(setup.custom.length, 1);
  assert.equal(setup.custom[0].id, "ab");
  assert.equal(setup.custom[0].kind, "number");
  assert.equal(setup.custom[0].icon, "fa-solid fa-circle");
  assert.deepEqual(normalizeSetup(null), {fields: [], custom: []});
});

test("mayShow: the GM always, others by the audience", () => {
  assert.equal(mayShow("gm", gm), true);
  assert.equal(mayShow("all", viewer), true);
  assert.equal(mayShow("owners", {isGM: false, isOwner: true}), true);
  assert.equal(mayShow("owners", viewer), false);
  assert.equal(mayShow("gm", {isGM: false, isOwner: true}), false);
  assert.deepEqual(AUDIENCES, ["all", "owners", "gm"]);
});

test("readMember sorts the values into the subtitle, bars, dots, chips and conditions by the audience", () => {
  const fields = resolveFields(null, presetFor("dnd5e"));
  const seen = readMember(hero, fields, viewer, ctx);
  assert.equal(seen.subtitle, "SPB.Field.levelText:5");
  assert.deepEqual(seen.bars.map(item => item.id), ["hp", "spellSlots"]);
  assert.deepEqual(seen.chips.map(item => item.id), ["ac", "inspiration"]);
  assert.equal(seen.statuses.length, 1);
  assert.equal(seen.health.id, "hp");
  // owners only: a player who does not own the member sees nothing of it
  const owners = resolveFields({fields: [{id: "hp", who: "owners"}, {id: "ac", who: "gm"}]}, presetFor("dnd5e"));
  const hidden = readMember(hero, owners, viewer, ctx);
  assert.deepEqual(hidden.bars.map(item => item.id), ["spellSlots"]);
  assert.ok(!hidden.chips.some(item => item.id === "ac"));
  assert.equal(readMember(hero, owners, {isGM: false, isOwner: true}, ctx).bars[0].id, "hp");
  assert.ok(readMember(hero, owners, gm, ctx).chips.some(item => item.id === "ac"));
  // a switched off field stays out and a broken reader does not break the rest
  const broken = [{id: "x", kind: "number", on: true, who: "all", read() { throw new Error("boom"); }}, ...fields];
  assert.equal(readMember(hero, broken, viewer, ctx).bars.length, 2);
});

test("summarize: a system with penalties below shares of the health names the share", () => {
  const read = (name, value, max = 30) => ({name, member: readMember({system: {base: {resources: {vitality: {value, max}}}}},
    resolveFields(null, presetFor("dsa-41")), gm, ctx)});
  const states = [30, 15, 14, 10, 9, 7, 0].map(value => read("x", value).member.health).map(h => [h.step, h.state]);
  assert.deepEqual(states, [["", "healthy"], ["", "healthy"], ["half", "hurt"], ["half", "hurt"], ["third", "hurt"],
    ["quarter", "critical"], ["quarter", "down"]]);
  const summary = summarize([read("A", 30), read("B", 14), read("C", 9), read("D", 5), read("E", 0), read("F", 12)]);
  assert.deepEqual(summary.steps, [{step: "quarter", names: ["D"]}, {step: "third", names: ["C"]}, {step: "half", names: ["B", "F"]}]);
  assert.deepEqual([summary.down, summary.critical, summary.hurt], [["E"], [], []]);
});

test("hunger and thirst: only with the rule on and for the characters it counts", () => {
  const actor = (needs, more = {}) => ({type: "character", hasPlayerOwner: true, system: {special: {needs}}, ...more});
  const chips = a => readMember(a, resolveFields(null, presetFor("dsa-41")), gm, ctx).chips.map(c => [c.id, c.text]);
  let on = true;
  globalThis.game = {settings: {get: (scope, key) => (scope === "dsa-41" && key === "hunger-thirst") && on}};
  try {
    assert.deepEqual(chips(actor({hunger: -4, thirst: 2})), [["hunger", "\u22124"], ["thirst", "+2"]]);
    assert.deepEqual(chips(actor({hunger: 0, thirst: 0})), [["hunger", "0"], ["thirst", "0"]]);
    assert.deepEqual(chips(actor({hunger: 0, thirst: 0}, {hasPlayerOwner: false})), []);
    assert.deepEqual(chips(actor({hunger: -1, thirst: 0}, {hasPlayerOwner: false})), [["hunger", "\u22121"], ["thirst", "0"]]);
    assert.deepEqual(chips(actor({hunger: -1, thirst: 0}, {type: "creature"})), []);
    const warned = needs => readMember(actor(needs), resolveFields(null, presetFor("dsa-41")), gm, ctx).chips.map(c => c.warn);
    assert.deepEqual(warned({hunger: -5, thirst: -4}), [true, false]);
    assert.deepEqual(warned({hunger: 6, thirst: 4}), [true, false]);
    on = false;
    assert.deepEqual(chips(actor({hunger: -4, thirst: 2})), []);
  } finally {
    delete globalThis.game;
  }
});

test("summarize: the health of the whole party and who needs attention", () => {
  const read = (name, value) => ({name, member: readMember({system: {attributes: {hp: {value, max: 20}}}},
    resolveFields(null, presetFor("dnd5e")), gm, ctx)});
  const members = [read("A", 20), read("B", 4), read("C", 0)];
  members[1].member.statuses = [{name: "x", img: "y"}];
  const summary = summarize(members);
  assert.equal(summary.percent, 40);
  assert.equal(summary.state, "hurt");
  assert.deepEqual(summary.down, ["C"]);
  assert.deepEqual(summary.critical, ["B"]);
  assert.deepEqual(summary.hurt, []);
  assert.deepEqual(summary.steps, []);
  assert.deepEqual(summarize([read("A", 20), read("D", 12)]).hurt, ["D"]);
  assert.equal(summary.conditions, 1);
  assert.equal(summarize([{name: "N", member: readMember({system: {}}, resolveFields(null, presetFor("dnd5e")), gm, ctx)}]), null);
});

test("suggestPaths offers numbers, short texts and value/max pairs", () => {
  const paths = suggestPaths({attributes: {hp: {value: 1, max: 2}, ac: {value: 10}}, name: "x", list: [1], _hidden: 3, deep: {a: {b: {c: {d: {e: 1}}}}}});
  assert.ok(paths.includes("system.attributes.hp"));
  assert.ok(paths.includes("system.attributes.ac.value"));
  assert.ok(paths.includes("system.name"));
  assert.ok(!paths.includes("system.list"));
  assert.ok(!paths.some(path => path.includes("_hidden")));
  assert.ok(!paths.some(path => path.endsWith(".e")));
});

test("Tormenta20 reads life from pv, mana from pm and the initiative skill", () => {
  const actor = {system: {attributes: {pv: {value: 20, max: 35}, pm: {value: 9, max: 15}, defesa: {value: 12}, nivel: {value: 5}},
    pericias: {inic: {value: 4}, perc: {value: 5}}}};
  const fields = resolveFields({fields: [{id: "initiative", on: true}], custom: []}, presetFor("tormenta20"));
  const member = readMember(actor, fields, {isGM: true, isOwner: true}, {t: (key, data) => `Level ${data.level}`});
  assert.equal(member.subtitle, "Level 5");
  assert.deepEqual(member.bars.map(bar => bar.text), ["20 / 35", "9 / 15"]);
  assert.deepEqual(member.chips.map(chip => chip.text), ["+4", "12"]);
});

test("Pathfinder 1e offers CMD and saving throws, off at first", () => {
  const actor = {system: {attributes: {cmd: {total: 18}, savingThrows: {fort: {total: 5}}}}};
  const ids = ["cmd", "fortitude"];
  const preset = presetFor("pf1");
  assert.ok(ids.every(id => preset.find(field => field.id === id)?.on === false));
  const fields = resolveFields({fields: ids.map(id => ({id, on: true})), custom: []}, preset);
  const member = readMember(actor, fields, {isGM: true, isOwner: true}, {t: key => key});
  assert.deepEqual(member.chips.map(chip => chip.text), ["18", "+5"]);
});

test("Pathfinder 1e class entries carry their level", () => {
  const actor = {classes: {fighter: {name: "Fighter", level: 3}}};
  const member = readMember(actor, resolveFields(null, presetFor("pf1")), {isGM: true, isOwner: true}, {t: key => key});
  assert.equal(member.subtitle, "Fighter 3");
});
