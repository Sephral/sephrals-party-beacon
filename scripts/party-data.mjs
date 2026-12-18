/**
 * The party model and its rules without Foundry: pure functions the unit tests run. A party lives in the world setting
 * "parties" as a list, a marker is a tile whose flag names its party. Nothing here touches the game.
 */

import {DEFAULT_ICON, FLAG_SCOPE, MODULE_ID, PARTY_COLORS} from "./config.mjs";
import {normalizeNotes} from "./notes.mjs";

/**
 * A fresh id for a party.
 * @returns {string}
 */
export function newPartyId() {
  const uuid = globalThis.crypto?.randomUUID?.();
  return uuid ? uuid.replaceAll("-", "").slice(0, 16) : `party-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * One party, cleaned: a name, an icon path, a color, whether players see it, a list of unique member ids and its notes.
 * @param {object} [input]
 * @returns {{id: string, name: string, icon: string, color: string, visible: boolean, members: string[], notes: object[]}}
 */
export function normalizeParty(input = {}) {
  return {
    id: cleanText(input.id, 64) || newPartyId(),
    name: cleanText(input.name, 128),
    icon: cleanText(input.icon, 500),
    color: cleanColor(input.color),
    visible: input.visible !== false,
    members: cleanIds(input.members),
    notes: normalizeNotes(input.notes)
  };
}

/**
 * The party list of the setting, cleaned, with unique ids and in order.
 * @param {*} value
 * @returns {object[]}
 */
export function normalizeParties(value) {
  const list = Array.isArray(value) ? value : [];
  const seen = new Set();
  const out = [];
  for ( const entry of list ) {
    const party = normalizeParty(entry);
    if ( seen.has(party.id) ) continue;
    seen.add(party.id);
    out.push(party);
  }
  return out;
}

/**
 * The party with an id, or null.
 * @param {object[]} parties
 * @param {string} id
 * @returns {object|null}
 */
export function partyById(parties, id) {
  return (parties ?? []).find(party => party.id === id) ?? null;
}

/**
 * The color a new party starts with: the first of the palette that no party uses yet, else round robin.
 * @param {object[]} parties
 * @returns {string}
 */
export function nextColor(parties) {
  const used = new Set((parties ?? []).map(party => String(party.color).toLowerCase()));
  return PARTY_COLORS.find(color => !used.has(color)) ?? PARTY_COLORS[(parties ?? []).length % PARTY_COLORS.length];
}

/**
 * The picture a marker shows: the party icon, or the default glyph.
 * @param {{icon?: string}} party
 * @returns {string}
 */
export function markerIcon(party) {
  return party?.icon || DEFAULT_ICON;
}

/**
 * Is an icon one of the module's own glyphs? Only those take the color of the party, a picture of the GM stays as it is.
 * @param {string} path
 * @returns {boolean}
 */
export function isGlyphIcon(path) {
  return (typeof path === "string") && path.startsWith(`modules/${MODULE_ID}/styles/icons/`);
}

/**
 * The tint of a party's marker: its color on a glyph, nothing on a picture of the GM.
 * @param {{icon?: string, color?: string}} party
 * @returns {string|null}
 */
export function markerTint(party) {
  return (isGlyphIcon(markerIcon(party)) && party?.color) ? party.color : null;
}

/**
 * The party id a tile names through its flag, from the flags or a getFlag method.
 * @param {object} tile
 * @returns {string|null}
 */
export function tilePartyId(tile) {
  if ( !tile ) return null;
  const fromFlags = tile.flags?.[FLAG_SCOPE]?.partyId;
  if ( fromFlags ) return String(fromFlags);
  const fromMethod = (typeof tile.getFlag === "function") ? tile.getFlag(FLAG_SCOPE, "partyId") : null;
  return fromMethod ? String(fromMethod) : null;
}

/**
 * The tiles of a list that mark a party.
 * @param {object[]} tiles
 * @param {string} partyId
 * @returns {object[]}
 */
export function markersOf(tiles, partyId) {
  return (tiles ?? []).filter(tile => tilePartyId(tile) === partyId);
}

/* -------------------------------------------- */
/*  Tile geometry                               */
/* -------------------------------------------- */

/**
 * Rotate a vector by an angle in degrees.
 * @param {number} x
 * @param {number} y
 * @param {number} degrees
 * @returns {{x: number, y: number}}
 */
export function rotate(x, y, degrees) {
  const radians = (Number(degrees) || 0) * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {x: x * cos - y * sin, y: x * sin + y * cos};
}

/**
 * The center of a tile in canvas coordinates. v13 positions a tile by its top left corner and turns it around its
 * center. v14 positions it by its anchor (the center by default) and turns it around the anchor.
 * @param {{x: number, y: number, width: number, height: number, rotation?: number, texture?: {anchorX?: number, anchorY?: number}}} tile
 * @param {number} generation   The Foundry generation (13 or 14).
 * @returns {{x: number, y: number}}
 */
export function tileCenter(tile, generation) {
  const x = Number(tile.x) || 0;
  const y = Number(tile.y) || 0;
  const width = Number(tile.width) || 0;
  const height = Number(tile.height) || 0;
  if ( generation < 14 ) return {x: x + width / 2, y: y + height / 2};
  const ax = Number.isFinite(tile.texture?.anchorX) ? tile.texture.anchorX : 0.5;
  const ay = Number.isFinite(tile.texture?.anchorY) ? tile.texture.anchorY : 0.5;
  const offset = rotate((0.5 - ax) * width, (0.5 - ay) * height, tile.rotation);
  return {x: x + offset.x, y: y + offset.y};
}

/**
 * The x/y a tile needs so its center lies on a canvas point, the inverse of tileCenter.
 * @param {{x: number, y: number}} center
 * @param {{width: number, height: number, rotation?: number, texture?: object}} tile
 * @param {number} generation
 * @returns {{x: number, y: number}}
 */
export function positionForCenter(center, tile, generation) {
  const probe = tileCenter({x: 0, y: 0, width: tile.width, height: tile.height, rotation: tile.rotation,
    texture: tile.texture}, generation);
  return {x: center.x - probe.x, y: center.y - probe.y};
}

/**
 * Is a canvas point inside a tile, honouring its rotation?
 * @param {{x: number, y: number}} point
 * @param {object} tile
 * @param {number} generation
 * @returns {boolean}
 */
export function pointInTile(point, tile, generation) {
  const width = Number(tile.width) || 0;
  const height = Number(tile.height) || 0;
  if ( (width <= 0) || (height <= 0) ) return false;
  const center = tileCenter(tile, generation);
  const local = rotate(point.x - center.x, point.y - center.y, -(Number(tile.rotation) || 0));
  return (Math.abs(local.x) <= width / 2) && (Math.abs(local.y) <= height / 2);
}

/* -------------------------------------------- */
/*  Text helpers                                */
/* -------------------------------------------- */

/**
 * Clean text: a string, trimmed, without control characters, length limited.
 * @param {*} value
 * @param {number} max
 * @returns {string}
 */
function cleanText(value, max) {
  if ( typeof value !== "string" ) return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}

/**
 * A color as #rrggbb, or an empty string.
 * @param {*} value
 * @returns {string}
 */
function cleanColor(value) {
  return (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value.trim())) ? value.trim().toLowerCase() : "";
}

/**
 * Clean a list of ids: strings, unique, in order, length limited. An object counts by its keys.
 * @param {*} value
 * @returns {string[]}
 */
function cleanIds(value) {
  const list = Array.isArray(value) ? value
    : ((value && typeof value === "object") ? Object.keys(value) : []);
  const out = [];
  const seen = new Set();
  for ( const entry of list ) {
    const id = cleanText(entry, 64);
    if ( !id || seen.has(id) ) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}
