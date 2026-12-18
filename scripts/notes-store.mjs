/**
 * Where the notes of the parties live: in the party itself, in the world setting. A note the players may not read is
 * hidden in their window, but it is not encrypted: Foundry sends world data to every browser, so a player who opens the
 * browser console can read it. This is the only file that reads or writes notes, the windows go through it.
 */

import {duplicateNote, normalizeNote, sortNotes} from "./notes.mjs";
import {findParty, saveParty} from "./store.mjs";

/**
 * The notes of a party the user may see, the most urgent first: the GM sees all, a player the shared ones.
 * @param {string} partyId
 * @returns {object[]}
 */
export function notesOf(partyId) {
  const party = findParty(partyId);
  if ( !party ) return [];
  return sortNotes(game.user.isGM ? party.notes : party.notes.filter(note => note.shared));
}

/**
 * Write the notes of a party.
 * @param {string} partyId
 * @param {object[]} notes
 */
async function write(partyId, notes) {
  const party = findParty(partyId);
  if ( party ) await saveParty({...party, notes});
}

/**
 * Save a note of a party (GM): a new one is added, an old one is replaced.
 * @param {string} partyId
 * @param {object} input
 * @returns {Promise<object|null>} The saved note.
 */
export async function saveNote(partyId, input) {
  const party = findParty(partyId);
  if ( !game.user.isGM || !party ) return null;
  const old = party.notes.find(note => note.id === input.id);
  const note = normalizeNote({...old, ...input, updatedAt: new Date().toISOString()}, {userName: game.user.name});
  await write(partyId, [...party.notes.filter(entry => entry.id !== note.id), note]);
  return note;
}

/**
 * Change one field of a note (GM), for example its status.
 * @param {string} partyId
 * @param {string} noteId
 * @param {object} patch
 * @returns {Promise<object|null>}
 */
export async function patchNote(partyId, noteId, patch) {
  const note = findParty(partyId)?.notes.find(entry => entry.id === noteId);
  return note ? saveNote(partyId, {...note, ...patch}) : null;
}

/**
 * Copy a note (GM).
 * @param {string} partyId
 * @param {string} noteId
 * @returns {Promise<object|null>}
 */
export async function copyNote(partyId, noteId) {
  const note = findParty(partyId)?.notes.find(entry => entry.id === noteId);
  if ( !note ) return null;
  return saveNote(partyId, duplicateNote(note, game.i18n.localize("SPB.Notes.copySuffix"), {userName: game.user.name}));
}

/**
 * Delete a note (GM).
 * @param {string} partyId
 * @param {string} noteId
 */
export async function deleteNote(partyId, noteId) {
  const party = findParty(partyId);
  if ( game.user.isGM && party ) await write(partyId, party.notes.filter(entry => entry.id !== noteId));
}
