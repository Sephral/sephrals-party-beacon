/**
 * The read bridge to the Loot Ledger module. The party inventory (the stash), the loot not yet shared (the pool) and the
 * treasury (the fund) live on the ledger actor, nothing is written here. Names, pictures, amounts and the log text all
 * come through the Loot Ledger's own adapter and API, so the window shows what the Ledger shows: unidentified items under
 * their cover and coins in the currency of the game system. Without the module or before its first run the window shows
 * a hint instead of numbers.
 */

import {LEDGER_ID} from "./config.mjs";

/**
 * Is the Loot Ledger active?
 * @returns {boolean}
 */
export function isLootLedgerActive() {
  return !!game.modules.get(LEDGER_ID)?.active;
}

/**
 * The public API of the Loot Ledger, or null.
 * @returns {object|null}
 */
function ledgerApi() {
  return isLootLedgerActive() ? (game.modules.get(LEDGER_ID)?.api ?? null) : null;
}

/**
 * The adapter of the Loot Ledger for the running system, or null.
 * @returns {object|null}
 */
function ledgerAdapter() {
  try {
    return ledgerApi()?.adapter?.() ?? null;
  } catch {
    return null;
  }
}

/**
 * The ledger actor of the Loot Ledger, or null.
 * @returns {Actor|null}
 */
export function ledgerActor() {
  if ( !isLootLedgerActive() ) return null;
  try {
    const actor = ledgerApi()?.ledgerActor?.();
    if ( actor ) return actor;
  } catch {
    // fall through to the flag lookup
  }
  return game.actors.find(actor => !!actor.getFlag(LEDGER_ID, "ledger")) ?? null;
}

/**
 * An amount in base units as text, in the currency of the game system.
 * @param {number} base
 * @returns {string}
 */
export function formatCoins(base) {
  const adapter = ledgerAdapter();
  try {
    if ( adapter?.formatCoins ) return adapter.formatCoins(base);
  } catch {
    // plain number below
  }
  return String(base);
}

/**
 * One item of the ledger as a row of the window.
 * @param {Item} item
 * @param {object|null} adapter
 * @returns {{id: string, name: string, img: string, quantity: number, many: boolean, value: string, worth: number, covered: boolean}}
 */
function itemRow(item, adapter) {
  const call = (fn, fallback) => {
    try {
      const out = fn();
      return (out === undefined || out === null) ? fallback : out;
    } catch {
      return fallback;
    }
  };
  const quantity = call(() => adapter.quantity(item), 1) || 1;
  const worth = call(() => adapter.value(item, Math.max(quantity, 1)), 0);
  return {
    id: item.id,
    name: call(() => adapter.displayName(item), item.name),
    img: call(() => adapter.displayImg(item), item.img),
    quantity,
    many: quantity > 1,
    value: worth ? formatCoins(worth) : "",
    worth,
    covered: call(() => adapter.isCovered(item), false)
  };
}

/**
 * The rows of one area, the way the Ledger lists them: transferable items, not those inside a container.
 * @param {Actor} actor
 * @param {"pool"|"stash"} area
 * @param {object|null} adapter
 * @returns {object[]}
 */
function areaRows(actor, area, adapter) {
  const rows = [];
  const items = actor.items.filter(item => ((item.getFlag(LEDGER_ID, "area") === "pool") ? "pool" : "stash") === area)
    .sort((x, y) => (x.sort - y.sort) || x.name.localeCompare(y.name, game.i18n.lang));
  for ( const item of items ) {
    try {
      if ( adapter?.isTransferable && !adapter.isTransferable(item) ) continue;
      const container = adapter?.containerOf?.(item);
      if ( container && actor.items.get(container) ) continue;
    } catch {
      // list the item anyway
    }
    rows.push(itemRow(item, adapter ?? {}));
  }
  return rows;
}

/**
 * What the inventory tab shows.
 * @returns {{available: boolean, reason: ("inactive"|"noLedger"|null), hint: string, pool: object[], stash: object[], worth: string}}
 */
export function readInventory() {
  const none = {available: false, pool: [], stash: [], worth: ""};
  if ( !isLootLedgerActive() ) return {...none, reason: "inactive", hint: game.i18n.localize("SPB.Inventory.ledgerInactive")};
  const actor = ledgerActor();
  if ( !actor ) return {...none, reason: "noLedger", hint: game.i18n.localize("SPB.Inventory.ledgerMissing")};
  const adapter = ledgerAdapter();
  const stash = areaRows(actor, "stash", adapter);
  const pool = areaRows(actor, "pool", adapter);
  const worth = stash.reduce((sum, row) => sum + (row.worth || 0), 0);
  return {available: true, reason: null, hint: "", pool, stash, worth: worth ? formatCoins(worth) : ""};
}

/**
 * What the treasury tab shows: the fund and the loot coins as text and in base units.
 * @returns {{available: boolean, reason: ("inactive"|"noLedger"|null), hint: string, fund: number, pool: number, fundText: string, poolText: string}}
 */
export function readTreasury() {
  const none = {available: false, fund: 0, pool: 0, fundText: "", poolText: ""};
  if ( !isLootLedgerActive() ) return {...none, reason: "inactive", hint: game.i18n.localize("SPB.Treasury.ledgerInactive")};
  const actor = ledgerActor();
  if ( !actor ) return {...none, reason: "noLedger", hint: game.i18n.localize("SPB.Treasury.ledgerMissing")};
  const coins = actor.getFlag(LEDGER_ID, "coins") ?? {};
  const fund = Math.max(Number(coins.fund) || 0, 0);
  const pool = Math.max(Number(coins.pool) || 0, 0);
  return {available: true, reason: null, hint: "", fund, pool, fundText: formatCoins(fund), poolText: formatCoins(pool)};
}

/**
 * The newest entries of the Ledger's log as sentences, newest first. The sentences are the Ledger's own, so they use
 * its language. Returns an empty list when the log cannot be read.
 * @param {number} [limit]
 * @returns {Promise<{id: string, text: string, who: string, time: string}[]>}
 */
export async function readActivity(limit = 6) {
  const api = ledgerApi();
  if ( !api?.entries ) return [];
  let entries;
  try {
    entries = api.entries();
  } catch {
    return [];
  }
  if ( !entries?.length ) return [];
  let describe = null;
  try {
    describe = (await import(`/modules/${LEDGER_ID}/scripts/ledger.mjs`)).describe;
  } catch {
    describe = null;
  }
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  return entries.slice(-limit).reverse().map(entry => {
    let text = "";
    try {
      text = describe ? describe(entry, byId) : "";
    } catch {
      text = "";
    }
    return {
      id: entry.id,
      text: text || `${entry.userName ?? ""}`,
      who: entry.userName ?? "",
      time: new Date(entry.time).toLocaleString(game.i18n.lang, {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"})
    };
  });
}
