/**
 * Keeps the open windows of the module current. A change of a party, a member, the Loot Ledger or a beacon renders the
 * open party windows and the party manager again, once for a burst of changes. A window that cannot take a render right
 * now (the GM types a note, the editor is open) says so through canLiveRefresh and is left alone.
 */

import {LEDGER_ID, MODULE_ID} from "./config.mjs";

/** The open windows of the module. */
const windows = new Set();

/** The timer of the next refresh. */
let timer = null;

/**
 * Follow a window until it closes.
 * @param {ApplicationV2} app
 */
export function trackWindow(app) {
  windows.add(app);
  app.addEventListener("close", () => windows.delete(app));
}

/**
 * Render the open windows again soon.
 */
export function refreshWindows() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    for ( const app of windows ) {
      if ( !app.rendered ) continue;
      if ( app.canLiveRefresh && !app.canLiveRefresh() ) continue;
      app.render();
    }
  }, 250);
}

/**
 * The hooks that call refreshWindows: parties, members, the ledger and the beacons. Call in "init".
 */
export function registerLiveHooks() {
  const ledgerId = () => game.modules.get(LEDGER_ID)?.api?.ledgerActor?.()?.id;
  Hooks.on("updateSetting", changed => {
    if ( changed.key === `${MODULE_ID}.parties` || changed.key === `${MODULE_ID}.memberFields` ) refreshWindows();
    // The control button of a player shows only while a party is visible to them
    if ( changed.key === `${MODULE_ID}.parties` && !game.user.isGM ) ui.controls?.render({reset: true});
  });
  Hooks.on("updateActor", () => refreshWindows());
  for ( const name of ["createItem", "updateItem", "deleteItem"] ) {
    Hooks.on(name, item => {
      if ( item.parent && (item.parent.id === ledgerId()) ) refreshWindows();
    });
  }
  for ( const name of ["createTile", "updateTile", "deleteTile", "createToken", "deleteToken", "canvasReady",
    "createJournalEntry", "updateJournalEntry"] ) {
    Hooks.on(name, () => refreshWindows());
  }
}
