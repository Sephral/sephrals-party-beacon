/**
 * Sephral's Party Beacon entry: it registers the settings, the menus, the hooks, the scene control button and the api.
 * The module runs on Foundry 13 and 14 in every system: the parties live in a world setting, the inventory and the
 * treasury are read from the Loot Ledger, the markers are tiles on the canvas.
 */

import {MODULE_ID, TESTED_VERSIONS} from "./config.mjs";
import {registerDebug} from "./debug.mjs";
import {saveDebugFile} from "./debug-file.mjs";
import {registerHubModule} from "./hub.mjs";
import {registerTools} from "./menu.mjs";
import {registerLiveHooks} from "./live.mjs";
import {registerMarkerHooks} from "./markers.mjs";
import {openManage} from "./party-manage.mjs";
import {openForPlayer, openParty} from "./party-window.mjs";
import {sampleWindows} from "./sample-windows.mjs";
import {noticeNewVersions, runSelfTest} from "./selftest.mjs";
import {registerSettings} from "./settings.mjs";
import {isLootLedgerActive} from "./sll-bridge.mjs";
import {readParties, visibleParties} from "./store.mjs";
import {markUsed, registerUsage} from "./usage.mjs";

Hooks.once("init", () => {
  // First, so Sephral's Modules is the first entry in the settings
  registerHubModule({moduleId: MODULE_ID, tested: TESTED_VERSIONS});
  registerTools(MODULE_ID, {tools: [{control: "spbParty", category: "adventure", order: 10}]});
  registerSettings();
  registerDebug();
  registerUsage(MODULE_ID, {
    features: ["partyOpened", "markerPlaced", "markerMoved", "markerShown", "manageOpened", "partySaved", "partyDeleted",
      "memberSheetOpened", "tokenFound", "noteEdited", "fieldsOpened", "fieldsChanged", "customFieldAdded"],
    settings: ["markerLabel"]
  });
  registerMarkerHooks();
  registerLiveHooks();

  // The scene control button: the GM opens the manager, a player opens the party or the picker
  Hooks.on("getSceneControlButtons", controls => {
    const tools = controls?.tokens?.tools;
    if ( !tools ) return;
    tools.spbParty = {
      name: "spbParty",
      title: "SPB.Control.title",
      icon: "fa-solid fa-flag",
      button: true,
      visible: game.user.isGM || visibleParties().length > 0,
      onChange: () => {
        if ( game.user.isGM ) void openManage();
        else void openForPlayer();
      }
    };
  });
});

Hooks.once("ready", () => {
  const mod = game.modules.get(MODULE_ID);
  if ( mod ) {
    mod.api = {
      /** Opens the party window of a party. */
      open: openParty,
      /** Opens the party manager, {playerMode: true} for the player picker. */
      openManage,
      /** The parties of the world, cleaned. */
      parties: readParties,
      /** Whether the Loot Ledger module runs. */
      isLootLedgerActive,
      /** The self-test (GM), {report: false} without the chat message. */
      runSelfTest,
      /** The same under its first name. */
      selfTest: runSelfTest,
      /** Saves the debug file of Sephral's modules (GM): about one chat message, or without an id the latest state. */
      saveDebugFile: messageId => saveDebugFile(messageId ?? null, {moduleId: MODULE_ID}),
      /** Windows filled with made-up data, nothing saved (translators, testing; see samples.mjs). */
      samples: () => sampleWindows()
    };
  }
  markUsed(MODULE_ID);
  noticeNewVersions();
});
