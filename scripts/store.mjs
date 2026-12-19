/**
 * Where the module keeps the parties: the world setting "parties", and the marker tiles across the scenes. This is the
 * only place that reads or writes the setting, the windows and the markers go through it.
 */

import {MODULE_ID, setting} from "./config.mjs";
import {normalizeParties, normalizeParty} from "./party-data.mjs";

/**
 * The parties of the world, cleaned and in order.
 * @returns {object[]}
 */
export function readParties() {
  return normalizeParties(setting("parties"));
}

/**
 * The parties a user may see: the GM sees all, a player the parties the GM did not hide.
 * @param {User} [user]
 * @returns {object[]}
 */
export function visibleParties(user = game.user) {
  return readParties().filter(party => user.isGM || party.visible);
}

/**
 * The party with an id, or null.
 * @param {string} id
 * @returns {object|null}
 */
export function findParty(id) {
  return readParties().find(party => party.id === id) ?? null;
}

/**
 * Write the party list.
 * @param {object[]} parties
 * @returns {Promise<void>}
 */
export async function writeParties(parties) {
  await game.settings.set(MODULE_ID, "parties", normalizeParties(parties));
}

/**
 * Add a party or update the one with the same id, and return what was stored.
 * @param {object} party   A party without an id gets a fresh one.
 * @returns {Promise<object>}
 */
export async function saveParty(party) {
  const parties = readParties();
  // Fields the caller does not edit (the notes) stay as they are
  const known = party.id ? parties.find(entry => entry.id === party.id) : null;
  const clean = normalizeParty(known ? {...known, ...party} : party);
  const index = parties.findIndex(entry => entry.id === clean.id);
  if ( index >= 0 ) parties[index] = clean;
  else parties.push(clean);
  await writeParties(parties);
  return clean;
}

/**
 * Delete a party. Its markers are removed by the caller first.
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function deleteParty(id) {
  await writeParties(readParties().filter(party => party.id !== id));
}

/**
 * Every marker tile of a party across all scenes, with its scene.
 * @param {string} partyId
 * @returns {{scene: Scene, tile: TileDocument}[]}
 */
export function markersOfParty(partyId) {
  const out = [];
  for ( const scene of game.scenes ?? [] ) {
    for ( const tile of scene.tiles ?? [] ) {
      if ( tile.getFlag(MODULE_ID, "partyId") === partyId ) out.push({scene, tile});
    }
  }
  return out;
}

/**
 * The marker tile documents on the viewed scene.
 * @returns {TileDocument[]}
 */
export function sceneMarkers() {
  const scene = globalThis.canvas?.scene;
  if ( !scene || !globalThis.canvas.ready ) return [];
  return scene.tiles.filter(tile => !!tile.getFlag(MODULE_ID, "partyId"));
}
