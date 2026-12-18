/**
 * Settings of the module. The parties live in the world setting "parties", which the party manager edits in a window
 * instead of a raw JSON field. Two menu buttons appear in the settings: the party manager and the self-test.
 */

import {MODULE_ID} from "./config.mjs";
import {openFields} from "./fields-app.mjs";
import {openManage} from "./party-manage.mjs";
import {runSelfTest} from "./selftest.mjs";

/**
 * The settings of the module.
 * @type {Record<string, object>}
 */
export const SETTINGS = {
  markerLabel: {
    name: "SPB.Settings.markerLabel.name",
    hint: "SPB.Settings.markerLabel.hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  },
  memberFields: {
    name: "SPB.Settings.memberFields.name",
    hint: "SPB.Settings.memberFields.hint",
    scope: "world",
    config: false,
    type: Object,
    default: {}
  },
  memberView: {
    name: "SPB.Settings.memberView.name",
    scope: "client",
    config: false,
    type: String,
    default: "detailed"
  },
  memberSort: {
    name: "SPB.Settings.memberSort.name",
    scope: "client",
    config: false,
    type: String,
    default: "party"
  },
  parties: {
    name: "SPB.Settings.parties.name",
    hint: "SPB.Settings.parties.hint",
    scope: "world",
    config: false,
    type: Object,
    default: []
  }
};

/**
 * Register the settings and the menu buttons. Call in "init".
 */
export function registerSettings() {
  for ( const [key, def] of Object.entries(SETTINGS) ) {
    game.settings.register(MODULE_ID, key, {
      name: def.name,
      hint: def.hint,
      scope: def.scope,
      config: def.config,
      type: def.type,
      default: def.default,
      ...(def.choices ? {choices: def.choices} : {})
    });
  }

  // The versions the GM has acknowledged, so the notice about a newer Foundry or system comes once
  game.settings.register(MODULE_ID, "acknowledgedVersions", {scope: "client", config: false, type: String, default: ""});

  game.settings.registerMenu(MODULE_ID, "manage", {
    name: "SPB.Settings.manage.name",
    label: "SPB.Settings.manage.label",
    hint: "SPB.Settings.manage.hint",
    icon: "fa-solid fa-flag",
    type: ManageMenu,
    restricted: true
  });

  game.settings.registerMenu(MODULE_ID, "memberDisplay", {
    name: "SPB.Settings.memberDisplay.name",
    label: "SPB.Settings.memberDisplay.label",
    hint: "SPB.Settings.memberDisplay.hint",
    icon: "fa-solid fa-sliders",
    type: FieldsMenu,
    restricted: true
  });

  game.settings.registerMenu(MODULE_ID, "selfTest", {
    name: "SPB.SELFTEST.Title",
    label: "SPB.SELFTEST.Run",
    hint: "SPB.SELFTEST.Hint",
    icon: "fa-solid fa-stethoscope",
    type: SelfTestMenu,
    restricted: true
  });
}

/** The menu button which opens the party manager, the one window and not a second copy of it. */
class ManageMenu extends foundry.applications.api.ApplicationV2 {
  /** @override */
  async render() {
    await openManage();
    return this;
  }
}

/** The menu button which opens the window that chooses what the party window shows of each member. */
class FieldsMenu extends foundry.applications.api.ApplicationV2 {
  /** @override */
  async render() {
    await openFields();
    return this;
  }
}

/** The menu button which runs the self-test. Foundry only accepts application classes as menus. */
class SelfTestMenu extends foundry.applications.api.ApplicationV2 {
  /** @override */
  async render() {
    if ( game.user.isGM ) await runSelfTest();
    return this;
  }
}