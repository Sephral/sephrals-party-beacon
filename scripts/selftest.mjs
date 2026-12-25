/**
 * The self-test: it checks the settings, the party model, the tile helpers and the texts, and reports the result as a
 * whisper to the GM who starts it. It changes nothing. Run it from the settings menu or through the api.
 */

import {GLYPHS, MODULE_ID, TESTED_VERSIONS, glyphPath, isPartyTile, t} from "./config.mjs";
import {markersOf, normalizeParties, normalizeParty, pointInTile, positionForCenter, tileCenter, tilePartyId} from "./party-data.mjs";
import {NOTE_TABS, countNotes, filterNotes, normalizeNote} from "./notes.mjs";
import {PRESETS, barAt, presetFor, readMember, resolveFields} from "./fields.mjs";
import {readParties} from "./store.mjs";
import {isLootLedgerActive} from "./sll-bridge.mjs";

/**
 * Run the self-test and report it.
 * @param {object} [options]
 * @param {boolean} [options.report=true]   Also whisper the report to yourself
 * @returns {Promise<{problems: string[], checks: number, notes: string[]}>}
 */
export async function runSelfTest({report = true} = {}) {
  const result = checkAll();
  const {problems, notes} = result;
  let checks = result.checks;
  const missingIcons = await missingGlyphs();
  checks++;
  if ( missingIcons.length ) problems.push(t("SPB.SELFTEST.iconsMissing", {files: missingIcons.join(", ")}));
  const ok = (problems.length === 0);
  const summary = ok ? t("SPB.SELFTEST.Passed", {checks}) : t("SPB.SELFTEST.Failed", {problems: problems.length, checks});
  if ( ok ) ui.notifications.info(summary);
  else ui.notifications.warn(summary, {permanent: true});
  console.log(`${MODULE_ID} | self-test: ${checks} checks, ${problems.length} problems`);
  if ( !report ) return {problems, checks, notes};
  const lines = [
    `<h3><i class="fa-solid ${ok ? "fa-check" : "fa-triangle-exclamation"}"></i> ${t("SPB.SELFTEST.Report", {checks})}</h3>`,
    ok ? `<p>${t("SPB.SELFTEST.AllGood")}</p>`
      : `<p>${t("SPB.SELFTEST.Problems")}</p><ul>${problems.map(problem => `<li>${problem}</li>`).join("")}</ul>`
  ];
  if ( notes.length ) lines.push(`<ul>${notes.map(note => `<li>${note}</li>`).join("")}</ul>`);
  await ChatMessage.create({
    content: `<div class="spb-selftest">${lines.join("")}</div>`,
    whisper: [game.user.id],
    speaker: {alias: game.modules.get(MODULE_ID)?.title}
  });
  return {problems, checks, notes};
}

/**
 * All checks, as plain data so the unit tests can run them too.
 * @returns {{problems: string[], checks: number, notes: string[]}}
 */
export function checkAll() {
  const problems = [];
  const notes = [];
  let checks = 0;
  const check = (ok, key, data) => {
    checks++;
    if ( !ok ) problems.push(game.i18n.has(key) ? t(key, data) : key);
  };

  // 1. The setting exists and holds a list
  check(game.settings.settings.has(`${MODULE_ID}.parties`), "SPB.SELFTEST.settingMissing", {key: "parties"});
  check(Array.isArray(readParties()), "SPB.SELFTEST.partiesArray");

  // 2. The model cleans and keeps the ids unique
  const sample = normalizeParty({id: " p1 ", name: " Test ", icon: " i.svg ", members: ["a", "a", "b", ""]});
  check((sample.id === "p1") && (sample.name === "Test") && (sample.icon === "i.svg")
    && (sample.members.join() === "a,b"), "SPB.SELFTEST.modelClean");
  check(normalizeParties(null).length === 0, "SPB.SELFTEST.modelNull");
  check(normalizeParties([{id: "x", name: "A"}, {id: "x", name: "B"}, {id: "y", name: "C"}]).length === 2,
    "SPB.SELFTEST.modelUnique");

  // 3. The tile helpers read the flag
  check(tilePartyId({flags: {[MODULE_ID]: {partyId: "p"}}}) === "p", "SPB.SELFTEST.tileFlag");
  check(tilePartyId({getFlag: () => "q"}) === "q", "SPB.SELFTEST.tileGetFlag");
  check(tilePartyId(null) === null, "SPB.SELFTEST.tileNull");
  check(markersOf([{flags: {[MODULE_ID]: {partyId: "p"}}}, {flags: {[MODULE_ID]: {partyId: "q"}}}], "p").length === 1,
    "SPB.SELFTEST.markersOf");
  check(isPartyTile({getFlag: () => "p"}) && !isPartyTile({getFlag: () => ""}), "SPB.SELFTEST.isPartyTile");

  // 4. The beacon geometry holds for both tile position rules and a rotated tile
  const tile = {x: 100, y: 100, width: 120, height: 60, rotation: 90};
  const centers = [13, 14].map(generation => tileCenter(tile, generation));
  const roundTrip = [13, 14].map(generation => {
    const at = positionForCenter({x: 500, y: 400}, tile, generation);
    const center = tileCenter({...tile, ...at}, generation);
    return Math.abs(center.x - 500) < 0.001 && Math.abs(center.y - 400) < 0.001;
  });
  check(centers.every(c => Number.isFinite(c.x) && Number.isFinite(c.y)) && roundTrip.every(Boolean)
    && pointInTile({x: 160, y: 190}, tile, 13) && !pointInTile({x: 220, y: 160}, tile, 13), "SPB.SELFTEST.geometry");

  // 4b. The member fields: every preset reads, and the system preset of this world reads an actor
  const bar = barAt("system.attributes.hp", {health: true})({system: {attributes: {hp: {value: 5, max: 20}}}});
  const fields = resolveFields(null, presetFor(game.system.id));
  const member = game.actors.contents[0] ? readMember(game.actors.contents[0], fields, {isGM: true, isOwner: true}, {t}) : null;
  check(bar?.percent === 25 && bar.state === "critical" && Object.keys(PRESETS).length > 5 && fields.length > 0
    && (member === null || Array.isArray(member.bars)), "SPB.SELFTEST.vitals");

  // 4c. The notes: cleaned, filtered by tab and counted
  const sampleNotes = [normalizeNote({title: "A", status: "next"}), normalizeNote({title: "B", status: "done", tags: "x, X, y"})];
  check(filterNotes(sampleNotes, {tab: "next"}).length === 1 && countNotes(sampleNotes).done === 1 && sampleNotes[1].tags.length === 2
    && Object.keys(NOTE_TABS).length === 4, "SPB.SELFTEST.notes");

  // 5. The texts of the windows exist
  const keys = ["SPB.Window.title", "SPB.Manage.title", "SPB.Members.empty", "SPB.Inventory.emptyStash", "SPB.Treasury.fund",
    "SPB.Notes.title", "SPB.Settings.manage.name", "SPB.Settings.manage.label", "SPB.Marker.placing"];
  const missing = keys.filter(key => !game.i18n.has(key));
  check(missing.length === 0, "SPB.SELFTEST.textsMissing", {keys: missing.join(", ")});

  // 6. Notes, no failures
  notes.push(isLootLedgerActive() ? t("SPB.SELFTEST.sllActive") : t("SPB.SELFTEST.sllInactive"));
  notes.push(t("SPB.SELFTEST.versions", {core: TESTED_VERSIONS.core}));

  return {problems, checks, notes};
}

/**
 * Tell the GM once when Foundry or the game system is newer than the versions the module was verified against.
 */
export function noticeNewVersions() {
  if ( !game.user.isGM ) return;
  const newer = [];
  if ( foundry.utils.isNewerVersion(game.version, TESTED_VERSIONS.core) ) newer.push(`Foundry ${game.version}`);
  const tested = TESTED_VERSIONS[game.system.id];
  if ( tested && foundry.utils.isNewerVersion(game.system.version, tested) ) newer.push(`${game.system.title} ${game.system.version}`);
  if ( !newer.length ) return;
  const signature = newer.join(", ");
  if ( game.settings.get(MODULE_ID, "acknowledgedVersions") === signature ) return;
  game.settings.set(MODULE_ID, "acknowledgedVersions", signature);
  ui.notifications.info(t("SPB.SELFTEST.NewVersions", {versions: signature}), {permanent: true});
}
/**
 * The glyph pictures that cannot be loaded.
 * @returns {Promise<string[]>}
 */
async function missingGlyphs() {
  const missing = [];
  for ( const name of GLYPHS ) {
    try {
      const response = await fetch(glyphPath(name), {method: "HEAD"});
      if ( !response.ok ) missing.push(`${name}.svg`);
    } catch {
      missing.push(`${name}.svg`);
    }
  }
  return missing;
}
