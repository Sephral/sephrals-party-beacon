/**
 * Constants and small helpers shared by the scripts of the module. The module runs on Foundry 13 and 14, so it uses
 * game.i18n instead of the v14 global _loc.
 */

/** The id of this module. */
export const MODULE_ID = "sephrals-party-beacon";

/** The flag scope on the marker tiles: flags[FLAG_SCOPE] = {partyId}. */
export const FLAG_SCOPE = MODULE_ID;

/**
 * The picture glyphs of the module, drawn for the markers (white badge, dark glyph, so the tile tint colors the badge).
 * The files lie in styles/icons because a release ships the folders scripts, styles, templates and lang only.
 */
export const GLYPHS = ["flag", "campfire", "tent", "swords", "shield", "compass", "wagon", "ship"];

/**
 * The path of a glyph picture.
 * @param {string} name
 * @returns {string}
 */
export function glyphPath(name) {
  return `modules/${MODULE_ID}/styles/icons/${name}.svg`;
}

/** The icon a party starts with and a marker falls back to. */
export const DEFAULT_ICON = glyphPath("flag");

/** The colors a party can wear, the tint of its marker and the accent of its window. */
export const PARTY_COLORS = ["#e0a526", "#c0392b", "#2f7fd1", "#2e9b5e", "#8e5bc9", "#e67e22", "#1fa3a3", "#d9558d"];

/** The size of a new marker in pixels, the GM can change it natively afterwards. */
export const DEFAULT_MARKER_SIZE = 120;

/** The id of the Loot Ledger module, read for the party inventory and the treasury. */
export const LEDGER_ID = "sephrals-loot-ledger";

/** The Foundry and system versions the module was verified against (see the self-test). */
export const TESTED_VERSIONS = {core: "14.371", dnd5e: "6.1.2", pf2e: "8.7.2", swade: "6.0.4", daggerheart: "2.13.4",
  crucible: "0.12.0", "dsa-41": "14.0.0", pf1: "11.11", sf2e: "1.7.2", tormenta20: "1.6.7"};

/**
 * Read a setting of this module.
 * @param {string} key
 * @returns {*}
 */
export function setting(key) {
  return game.settings.get(MODULE_ID, key);
}

/**
 * Localize a key, with optional data.
 * @param {string} key
 * @param {object} [data]
 * @returns {string}
 */
export function t(key, data) {
  return data ? game.i18n.format(key, data) : game.i18n.localize(key);
}

/**
 * "1 member" or "3 members".
 * @param {number} count
 * @returns {string}
 */
export function memberLabel(count) {
  return t(count === 1 ? "SPB.Manage.memberOne" : "SPB.Manage.memberMany", {count});
}

/**
 * "no markers", "1 marker" or "3 markers".
 * @param {number} count
 * @returns {string}
 */
export function markerLabel(count) {
  return t(count === 0 ? "SPB.Manage.markerNone" : (count === 1 ? "SPB.Manage.markerOne" : "SPB.Manage.markerMany"), {count});
}

/**
 * Escape a value for HTML.
 * @param {*} value
 * @returns {string}
 */
export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;",
    "'": "&#39;"}[ch]));
}

/**
 * Is a tile one of our party markers?
 * @param {TileDocument} tile
 * @returns {boolean}
 */
export function isPartyTile(tile) {
  return !!tile && !!tile.getFlag(FLAG_SCOPE, "partyId");
}

/**
 * The party a marker tile belongs to.
 * @param {TileDocument} tile
 * @returns {string|null}
 */
export function partyIdOf(tile) {
  return tile?.getFlag(FLAG_SCOPE, "partyId") ?? null;
}

/**
 * Open Foundry's settings on the tab of this module.
 */
export async function openSettings() {
  const sheet = game.settings.sheet;
  await sheet.render({force: true});
  try {
    sheet.changeTab(MODULE_ID, "categories");
  } catch(err) {
    console.warn(`${MODULE_ID} | The settings have no tab for this module`, err);
  }
  sheet.bringToFront?.();
}

/**
 * Put a gear into the title bar of a window that opens the settings of this module.
 * @param {HTMLElement} frame   The window frame
 */
export function addSettingsGear(frame) {
  const header = frame?.querySelector(".window-header");
  if ( !header || header.querySelector(".spb-settings") ) return;
  const gear = document.createElement("button");
  gear.type = "button";
  gear.className = "header-control icon fa-solid fa-gear spb-settings";
  gear.dataset.tooltip = t("SPB.Gear");
  gear.setAttribute("aria-label", t("SPB.Gear"));
  gear.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    openSettings();
  });
  const anchor = header.querySelector("[data-action=toggleControls]") ?? header.querySelector("[data-action=close]");
  if ( anchor ) anchor.before(gear);
  else header.append(gear);
}