/**
 * The window that chooses what the party window shows of each member (GM). It lists the fields of the preset of the game
 * system: switch them on and off, put them in order, decide who sees each one, and add own fields from a data path of
 * the actors. A change is saved at once and the open party windows follow. The values next to the fields come from a
 * member, so the GM sees what a field reads before it goes on the screen.
 */

import {MODULE_ID, addSettingsGear, setting, t} from "./config.mjs";
import {trackWindow} from "./live.mjs";
import {AUDIENCES, CUSTOM_KINDS, addCustomField, materialize, moveField, presetFor, removeCustomField, resolveFields, setField,
  suggestPaths} from "./fields.mjs";
import {readParties} from "./store.mjs";
import {sampleBlocked} from "./samples.mjs";
import {countFeature} from "./usage.mjs";

const {ApplicationV2, HandlebarsApplicationMixin, DialogV2} = foundry.applications.api;

/** Icons the GM can give an own field. */
const ICONS = ["heart", "droplet", "bolt", "wand-sparkles", "shield-halved", "star", "coins", "skull", "eye", "clover",
  "dumbbell", "brain", "person-running", "bed", "sun", "fire", "snowflake", "feather",
  "utensils", "glass-water"];

/**
 * The text a field reads on an actor, for the preview next to the field.
 * @param {object} def
 * @param {Actor|null} actor
 * @returns {string}
 */
function previewText(def, actor) {
  if ( !actor ) return "";
  try {
    if ( def.kind === "status" ) return String(actor.temporaryEffects?.length ?? 0);
    const value = def.read?.(actor, {t});
    if ( !value ) return "–";
    return (value.kind === "flag") ? "✓" : (value.text ?? "");
  } catch {
    return "–";
  }
}

export class FieldsApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    tag: "section",
    classes: ["spb", "spb-fields"],
    window: {
      title: "SPB.Fields.title",
      icon: "fa-solid fa-sliders",
      resizable: true
    },
    position: {width: 680, height: 700},
    actions: {
      moveUp: FieldsApp.#moveUp,
      moveDown: FieldsApp.#moveDown,
      removeField: FieldsApp.#removeField,
      addField: FieldsApp.#addField,
      resetFields: FieldsApp.#resetFields
    }
  };

  static PARTS = {
    main: {template: `modules/${MODULE_ID}/templates/member-display.hbs`, scrollable: [".spb-scroll"]}
  };

  /** The member the values are read from. */
  sampleId = null;

  /**
   * The actors the GM can preview with: the members of the parties first, then the player characters.
   * @returns {Actor[]}
   */
  sampleActors() {
    const seen = new Set();
    const out = [];
    const add = actor => {
      if ( actor && !seen.has(actor.id) ) {
        seen.add(actor.id);
        out.push(actor);
      }
    };
    for ( const party of readParties() ) party.members.forEach(id => add(game.actors.get(id)));
    game.actors.filter(actor => actor.hasPlayerOwner).forEach(add);
    return out;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    Object.assign(context, await this.loadData());
    return context;
  }

  /**
   * The data of the window. A sample window overrides this and shows made up data.
   * @returns {Promise<object>}
   */
  async loadData() {
    const preset = presetFor(game.system.id);
    const fields = resolveFields(setting("memberFields"), preset);
    const actors = this.sampleActors();
    const sample = actors.find(actor => actor.id === this.sampleId) ?? actors[0] ?? null;
    this.sampleId = sample?.id ?? null;
    const rows = fields.map((def, index) => ({
      id: def.id,
      label: def.label,
      icon: def.icon,
      kind: def.kind,
      kindLabel: t(`SPB.Kind.${def.kind}`),
      on: def.on,
      who: def.who,
      custom: !!def.custom,
      path: def.path ?? "",
      first: index === 0,
      last: index === fields.length - 1,
      preview: previewText(def, sample)
    }));
    const paths = sample ? suggestPaths(sample.system, 500) : [];
    return {
      system: game.system.title,
      rows,
      audiences: AUDIENCES.map(value => ({value, label: t(`SPB.Fields.who.${value}`)})),
      kinds: CUSTOM_KINDS.map(value => ({value, label: t(`SPB.Kind.${value}`)})),
      icons: ICONS.map(name => ({value: `fa-solid fa-${name}`, name})),
      actors: actors.map(actor => ({id: actor.id, name: actor.name, selected: actor.id === sample?.id})),
      hasActors: actors.length > 0,
      paths,
      sampleName: sample?.name ?? ""
    };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    addSettingsGear(this.element);
    const root = this.element;
    root.querySelectorAll(".spb-field-on").forEach(box => box.addEventListener("change", () => {
      void this.#change(setField(setting("memberFields"), presetFor(game.system.id), box.closest("[data-field-id]").dataset.fieldId, {on: box.checked}));
    }));
    root.querySelectorAll(".spb-field-who").forEach(select => select.addEventListener("change", () => {
      void this.#change(setField(setting("memberFields"), presetFor(game.system.id), select.closest("[data-field-id]").dataset.fieldId, {who: select.value}));
    }));
    root.querySelector(".spb-sample-select")?.addEventListener("change", event => {
      this.sampleId = event.target.value;
      this.render();
    });
    // The icon of an own field
    const iconInput = root.querySelector('[name="custom-icon"]');
    root.querySelectorAll(".spb-icon-pick").forEach(button => button.addEventListener("click", () => {
      iconInput.value = button.dataset.icon;
      root.querySelectorAll(".spb-icon-pick").forEach(other => other.setAttribute("aria-pressed", String(other === button)));
    }));
    // The path of an own field: tell at once whether it reads something on the member
    const path = root.querySelector('[name="custom-path"]');
    const hint = root.querySelector(".spb-path-hint");
    path?.addEventListener("input", () => {
      const sample = game.actors.get(this.sampleId);
      const value = sample ? foundry.utils.getProperty(sample, path.value.trim()) : undefined;
      let text = "";
      if ( path.value.trim() && sample ) {
        text = (value === undefined) ? t("SPB.Fields.pathNothing", {name: sample.name})
          : t("SPB.Fields.pathFound", {name: sample.name, value: (typeof value === "object") ? JSON.stringify(value).slice(0, 60) : String(value)});
      }
      if ( hint ) hint.textContent = text;
    });
  }

  /**
   * Save a setup and show it.
   * @param {object} setup
   */
  async #change(setup) {
    if ( this.isSample ) {
      sampleBlocked();
      return;
    }
    await game.settings.set(MODULE_ID, "memberFields", setup);
    countFeature(MODULE_ID, "fieldsChanged");
    this.render();
  }

  /** @this {FieldsApp} */
  static async #moveUp(event, target) {
    await this.#change(moveField(setting("memberFields"), presetFor(game.system.id), target.closest("[data-field-id]").dataset.fieldId, -1));
  }

  /** @this {FieldsApp} */
  static async #moveDown(event, target) {
    await this.#change(moveField(setting("memberFields"), presetFor(game.system.id), target.closest("[data-field-id]").dataset.fieldId, 1));
  }

  /** @this {FieldsApp} */
  static async #removeField(event, target) {
    await this.#change(removeCustomField(setting("memberFields"), presetFor(game.system.id), target.closest("[data-field-id]").dataset.fieldId));
  }

  /** @this {FieldsApp} */
  static async #addField() {
    const root = this.element;
    const label = root.querySelector('[name="custom-label"]').value.trim();
    const path = root.querySelector('[name="custom-path"]').value.trim();
    if ( !label || !path ) {
      ui.notifications.warn(t("SPB.Fields.customNeeds"));
      return;
    }
    const preset = presetFor(game.system.id);
    const before = materialize(setting("memberFields"), preset).custom.length;
    const next = addCustomField(setting("memberFields"), preset, {label, path,
      kind: root.querySelector('[name="custom-kind"]').value, icon: root.querySelector('[name="custom-icon"]').value});
    if ( next.custom.length === before ) {
      ui.notifications.warn(t("SPB.Fields.customNeeds"));
      return;
    }
    countFeature(MODULE_ID, "customFieldAdded");
    await this.#change(next);
  }

  /** @this {FieldsApp} */
  static async #resetFields() {
    const confirmed = await DialogV2.confirm({
      window: {title: t("SPB.Fields.resetTitle"), icon: "fa-solid fa-rotate-left"},
      content: `<p>${foundry.utils.escapeHTML(t("SPB.Fields.resetConfirm", {system: game.system.title}))}</p>`,
      yes: {label: t("SPB.Fields.resetYes")},
      no: {label: t("SPB.Manage.cancel")},
      rejectClose: false
    });
    if ( confirmed ) await this.#change({});
  }
}

/** The running window, null when it is closed. */
let fieldsApp = null;

/**
 * Open the window that chooses what the party window shows of each member (GM).
 * @returns {Promise<FieldsApp>}
 */
export async function openFields() {
  if ( fieldsApp?.rendered ) {
    await fieldsApp.render({force: true});
    fieldsApp.bringToFront?.();
    return fieldsApp;
  }
  fieldsApp = new FieldsApp();
  trackWindow(fieldsApp);
  fieldsApp.addEventListener("close", () => {
    fieldsApp = null;
  });
  await fieldsApp.render({force: true});
  countFeature(MODULE_ID, "fieldsOpened");
  return fieldsApp;
}
