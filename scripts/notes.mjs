/**
 * The notes of a party, without Foundry so the unit tests can run it. A party keeps a small log of notes like a quest
 * log: a title, a text, a status (open, for the next session, done, archived), a priority, tags, and whether the players
 * see it. This file cleans a note, sorts and filters a list and counts it for the tabs.
 */

/** The statuses of a note. */
export const NOTE_STATUSES = ["open", "next", "done", "archived"];

/** The priorities of a note, lowest first. */
export const NOTE_PRIORITIES = ["low", "normal", "high", "urgent"];

/** The tabs of the notes list and the statuses each one shows. */
export const NOTE_TABS = {
  active: ["open", "next"],
  next: ["next"],
  done: ["done"],
  archived: ["archived"]
};

/**
 * A fresh id for a note.
 * @returns {string}
 */
export function newNoteId() {
  const uuid = globalThis.crypto?.randomUUID?.();
  return uuid ? uuid.replaceAll("-", "").slice(0, 16) : `note-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Clean a line of text: trimmed, no control characters, length limited.
 * @param {*} value
 * @param {number} max
 * @returns {string}
 */
function line(value, max) {
  return (typeof value === "string") ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/**
 * The tags of a note: a list or a text with commas, unique, without case clashes, a few of them.
 * @param {*} value
 * @returns {string[]}
 */
export function parseTags(value) {
  const list = Array.isArray(value) ? value : (typeof value === "string" ? value.split(/[,;\n]/) : []);
  const out = [];
  const seen = new Set();
  for ( const entry of list ) {
    const tag = line(entry, 24);
    const key = tag.toLowerCase();
    if ( !tag || seen.has(key) ) continue;
    seen.add(key);
    out.push(tag);
    if ( out.length >= 8 ) break;
  }
  return out;
}

/**
 * One note, cleaned.
 * @param {object} [input]
 * @param {{now?: string, userName?: string}} [options]
 * @returns {{id: string, title: string, body: string, status: string, priority: string, tags: string[], shared: boolean,
 *   createdAt: string, updatedAt: string, author: string}}
 */
export function normalizeNote(input = {}, {now = new Date().toISOString(), userName = ""} = {}) {
  const body = (typeof input.body === "string") ? input.body.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, 20000) : "";
  const created = (typeof input.createdAt === "string" && input.createdAt) ? input.createdAt : now;
  return {
    id: line(input.id, 64) || newNoteId(),
    title: line(input.title, 120) || line(body.split("\n")[0], 72),
    body,
    status: NOTE_STATUSES.includes(input.status) ? input.status : "open",
    priority: NOTE_PRIORITIES.includes(input.priority) ? input.priority : "normal",
    tags: parseTags(input.tags),
    shared: input.shared === true,
    createdAt: created,
    updatedAt: (typeof input.updatedAt === "string" && input.updatedAt) ? input.updatedAt : created,
    author: line(input.author, 60) || line(userName, 60)
  };
}

/**
 * A list of notes, cleaned, with unique ids.
 * @param {*} value
 * @returns {object[]}
 */
export function normalizeNotes(value) {
  const out = [];
  const seen = new Set();
  for ( const entry of Array.isArray(value) ? value : [] ) {
    if ( !entry || typeof entry !== "object" ) continue;
    const note = normalizeNote(entry);
    if ( seen.has(note.id) ) continue;
    seen.add(note.id);
    out.push(note);
  }
  return out;
}

/**
 * Sort notes: the most urgent first, then the most recently changed.
 * @param {object[]} notes
 * @returns {object[]}
 */
export function sortNotes(notes) {
  return [...notes].sort((a, b) => (NOTE_PRIORITIES.indexOf(b.priority) - NOTE_PRIORITIES.indexOf(a.priority))
    || String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

/**
 * The notes a tab shows, narrowed by a search text and a tag.
 * @param {object[]} notes
 * @param {{tab?: string, search?: string, tag?: string}} [filter]
 * @returns {object[]}
 */
export function filterNotes(notes, {tab = "active", search = "", tag = ""} = {}) {
  const statuses = NOTE_TABS[tab] ?? null;
  const needle = String(search ?? "").trim().toLowerCase();
  return notes.filter(note => {
    if ( statuses && !statuses.includes(note.status) ) return false;
    if ( tag && !note.tags.some(entry => entry.toLowerCase() === String(tag).toLowerCase()) ) return false;
    if ( !needle ) return true;
    return `${note.title}\n${note.body}\n${note.tags.join(" ")}`.toLowerCase().includes(needle);
  });
}

/**
 * How many notes each tab holds.
 * @param {object[]} notes
 * @returns {{active: number, next: number, done: number, archived: number}}
 */
export function countNotes(notes) {
  const counts = {active: 0, next: 0, done: 0, archived: 0};
  for ( const note of notes ) {
    for ( const [tab, statuses] of Object.entries(NOTE_TABS) ) if ( statuses.includes(note.status) ) counts[tab]++;
  }
  return counts;
}

/**
 * Every tag used by the notes, sorted.
 * @param {object[]} notes
 * @returns {string[]}
 */
export function allTags(notes) {
  const tags = new Map();
  for ( const note of notes ) for ( const tag of note.tags ) tags.set(tag.toLowerCase(), tag);
  return [...tags.values()].sort((a, b) => a.localeCompare(b));
}

/**
 * A copy of a note with a new id and the status open.
 * @param {object} note
 * @param {string} suffix   Added to the title, for example "(copy)".
 * @param {{now?: string, userName?: string}} [options]
 * @returns {object}
 */
export function duplicateNote(note, suffix, options = {}) {
  return normalizeNote({...note, id: null, title: `${note.title} ${suffix}`.trim(), status: "open", createdAt: null,
    updatedAt: null}, options);
}
