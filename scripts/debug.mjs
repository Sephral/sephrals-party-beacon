/**
 * The module's part of the debug file of Sephral's modules: the parties, how many markers they have and whether the
 * Loot Ledger runs. No token values, only ids, names and counts.
 */

import {MODULE_ID, t} from "./config.mjs";
import {registerDebugMenu, registerDebugProvider} from "./debug-file.mjs";
import {markersOfParty, readParties} from "./store.mjs";
import {isLootLedgerActive} from "./sll-bridge.mjs";

/**
 * Run one part and keep its error instead, so one broken reading does not cost the rest.
 * @param {Function} fn
 * @returns {*}
 */
function attempt(fn) {
  try {
    return fn();
  } catch(err) {
    return {error: String(err?.message ?? err)};
  }
}

/**
 * What the module knows right now.
 * @returns {object}
 */
export function describeState() {
  return {
    system: game.system?.id ?? null,
    parties: attempt(() => readParties().map(party => ({
      id: party.id,
      name: party.name,
      members: party.members.length,
      icon: party.icon,
      notes: party.notes.length
    }))),
    markers: attempt(() => {
      let count = 0;
      for ( const party of readParties() ) count += markersOfParty(party.id).length;
      return count;
    }),
    lootLedger: attempt(() => ({active: isLootLedgerActive()}))
  };
}

/**
 * The button in the settings and the module's part of the file. Call in "init".
 */
export function registerDebug() {
  registerDebugMenu(MODULE_ID, {name: "SPB.DEBUG.Title", label: "SPB.DEBUG.Save", hint: "SPB.DEBUG.Hint"});
  registerDebugProvider({
    moduleId: MODULE_ID,
    label: () => t("SPB.DEBUG.Entry"),
    notice: file => t("SPB.DEBUG.Saved", {file}),
    recent: () => ({details: describeState()}),
    // The parties are described above in readable form
    omitSettings: ["parties"],
    summary: () => `${readParties().length} ${t("SPB.DEBUG.summaryParties")}`,
    relatedSettings: () => []
  });
}