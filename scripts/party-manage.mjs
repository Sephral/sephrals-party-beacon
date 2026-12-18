/**
 * The party manager: the GM window that creates, edits and deletes parties and places their markers, and the player
 * picker that only lists the parties and opens them. Both share one template, the player view hides every edit button.
 * The editor replaces the list while a party is edited, with the look of the party (glyph, color), who may see it and the
 * members to pick from the actors of the world.
 */

import {DEFAULT_ICON, GLYPHS, MODULE_ID, PARTY_COLORS, addSettingsGear, esc, glyphPath, markerLabel, memberLabel, t} from "./config.mjs";
import {removeMarkers, startPlacement, syncMarkers} from "./markers.mjs";
import {trackWindow} from "./live.mjs";
import {isGlyphIcon, markerIcon, nextColor} from "./party-data.mjs";
import {openParty} from "./party-window.mjs";
import {deleteParty, findParty, markersOfParty, readParties, saveParty, visibleParties} from "./store.mjs";
import {countFeature} from "./usage.mjs";

const {ApplicationV2, HandlebarsApplicationMixin, DialogV2} = foundry.applications.api;

/**
 * The file picker class of this Foundry version.
 * @returns {typeof FilePicker}
 */
function filePicker() {
  return foundry.applications.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
}

export class PartyManage extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    tag: "section",
    classes: ["spb", "spb-manage"],
    window: {
      title: "SPB.Manage.title",
      icon: "fa-solid fa-flag",
      resizable: true
    },
    position: {width: 560, height: 640},
    actions: {
      newParty: PartyManage.#newParty,
      editParty: PartyManage.#editParty,
      cancelEdit: PartyManage.#cancelEdit,
      saveParty: PartyManage.#saveParty,
      deleteParty: PartyManage.#deleteParty,
      placeMarker: PartyManage.#placeMarker,
      openParty: PartyManage.#openParty
    }
  };

  static PARTS = {
    list: {template: `modules/${MODULE_ID}/templates/manage-list.hbs`, scrollable: [".spb-scroll"]}
  };

  /** Players only see the list and can open a party, the GM edits everything. */
  playerMode = false;

  /** null shows the list, "new" or a party id opens the editor. */
  editingId = null;

  /**
   * @param {object} options
   * @param {boolean} [options.playerMode]
   * @param {string|null} [options.partyId]   Open the editor of this party right away.
   */
  constructor(options = {}) {
    super(options);
    this.playerMode = !!options.playerMode;
    this.editingId = options.partyId ?? null;
  }

  /**
   * The list follows the world, the editor must keep what the GM typed.
   * @returns {boolean}
   */
  canLiveRefresh() {
    return this.editingId === null;
  }

  /** @override */
  get title() {
    if ( this.editingId === "new" ) return t("SPB.Manage.newTitle");
    if ( this.editingId ) return t("SPB.Manage.editTitle", {name: findParty(this.editingId)?.name ?? ""});
    return t(this.playerMode ? "SPB.Manage.playerTitle" : "SPB.Manage.title");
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
    const parties = (this.playerMode ? visibleParties() : readParties()).map(party => ({
      ...party,
      icon: markerIcon(party),
      glyph: isGlyphIcon(markerIcon(party)),
      color: party.color || PARTY_COLORS[0],
      memberLabel: memberLabel(party.members.length),
      markerLabel: markerLabel(markersOfParty(party.id).length)
    }));
    const isNew = this.editingId === "new";
    const editing = (this.editingId && !isNew) ? (readParties().find(party => party.id === this.editingId) ?? null) : null;
    const editor = editing
      ? {...editing, icon: markerIcon(editing), color: editing.color || PARTY_COLORS[0]}
      : {id: "new", name: "", icon: DEFAULT_ICON, color: nextColor(readParties()), visible: true, members: []};
    const memberSet = new Set(editor.members ?? []);
    const actors = game.actors.contents.map(actor => ({
      id: actor.id,
      name: actor.name,
      img: actor.img,
      type: actor.type,
      player: !!actor.hasPlayerOwner,
      checked: memberSet.has(actor.id)
    })).sort((a, b) => (Number(b.checked) - Number(a.checked)) || (Number(b.player) - Number(a.player))
      || a.name.localeCompare(b.name, game.i18n.lang));
    const anyPlayers = actors.some(actor => actor.player);
    return {
      playerMode: this.playerMode,
      isGM: game.user.isGM,
      parties,
      showEditor: this.editingId !== null,
      isNew,
      editor,
      editorGlyph: isGlyphIcon(editor.icon),
      glyphs: GLYPHS.map(name => ({name, path: glyphPath(name), selected: editor.icon === glyphPath(name)})),
      customIcon: isGlyphIcon(editor.icon) ? "" : editor.icon,
      colors: PARTY_COLORS.map(value => ({value, selected: value === editor.color})),
      actors,
      selectedCount: memberSet.size,
      filterPlayers: anyPlayers,
      noPlayers: !anyPlayers
    };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    addSettingsGear(this.element);
    // The title follows the view (the list, a new party, the editor of a party)
    const title = this.element.querySelector(".window-title");
    if ( title && (title.textContent !== this.title) ) title.textContent = this.title;
    const editor = this.element.querySelector(".spb-editor");
    if ( editor ) this.#bindEditor(editor);
  }

  /**
   * The behavior of the editor that needs no new render: the preview, the pickers, the member filter and counter.
   * @param {HTMLElement} editor
   */
  #bindEditor(editor) {
    const iconInput = editor.querySelector('[name="party-icon"]');
    const colorInput = editor.querySelector('[name="party-color"]');
    const customColor = editor.querySelector('[name="party-color-custom"]');
    const preview = editor.querySelector(".spb-preview");
    const previewImg = preview?.querySelector("img");

    const paintPreview = () => {
      const icon = iconInput.value || DEFAULT_ICON;
      if ( previewImg ) previewImg.src = icon;
      preview?.classList.toggle("spb-custom", !isGlyphIcon(icon));
      preview?.style.setProperty("--spb-color", colorInput.value);
      editor.style.setProperty("--spb-color", colorInput.value);
      for ( const button of editor.querySelectorAll(".spb-glyph") ) {
        button.setAttribute("aria-pressed", String(button.dataset.icon === iconInput.value));
      }
      const custom = editor.querySelector(".spb-custom-icon");
      custom?.setAttribute("aria-pressed", String(!isGlyphIcon(iconInput.value)));
      for ( const swatch of editor.querySelectorAll(".spb-swatch") ) {
        swatch.setAttribute("aria-pressed", String(swatch.dataset.color === colorInput.value));
      }
    };
    editor.querySelectorAll(".spb-glyph").forEach(button => button.addEventListener("click", () => {
      iconInput.value = button.dataset.icon;
      paintPreview();
    }));
    editor.querySelectorAll(".spb-swatch").forEach(button => button.addEventListener("click", () => {
      colorInput.value = button.dataset.color;
      if ( customColor ) customColor.value = button.dataset.color;
      paintPreview();
    }));
    customColor?.addEventListener("input", () => {
      colorInput.value = customColor.value;
      paintPreview();
    });
    editor.querySelector(".spb-custom-icon")?.addEventListener("click", () => this.#browseIcon(editor, paintPreview));
    this.element.addEventListener("spb-icon-picked", paintPreview);
    paintPreview();

    // Members: a counter, the filter and the search, all in the page
    const rows = [...editor.querySelectorAll(".spb-actor-row")];
    const counter = editor.querySelector(".spb-selected-count");
    const search = editor.querySelector(".spb-search");
    const filters = [...editor.querySelectorAll(".spb-filter")];
    const state = {filter: editor.dataset.filter || "all"};
    const applyFilter = () => {
      const needle = (search?.value ?? "").trim().toLowerCase();
      for ( const row of rows ) {
        const checked = row.querySelector("input").checked;
        const matchesFilter = (state.filter === "all") || (row.dataset.player === "true") || checked;
        const matchesSearch = !needle || row.dataset.name.includes(needle);
        row.hidden = !(matchesFilter && matchesSearch);
      }
      for ( const filter of filters ) filter.setAttribute("aria-pressed", String(filter.dataset.filter === state.filter));
      const empty = editor.querySelector(".spb-no-match");
      if ( empty ) empty.hidden = rows.some(row => !row.hidden);
    };
    const count = () => {
      if ( counter ) counter.textContent = t("SPB.Manage.selected", {count: rows.filter(row => row.querySelector("input").checked).length});
    };
    rows.forEach(row => row.querySelector("input").addEventListener("change", count));
    search?.addEventListener("input", applyFilter);
    filters.forEach(filter => filter.addEventListener("click", () => {
      state.filter = filter.dataset.filter;
      applyFilter();
    }));
    applyFilter();
    count();
  }

  /**
   * Browse for a picture of the GM and make it the icon.
   * @param {HTMLElement} editor
   * @param {Function} paint
   */
  #browseIcon(editor, paint) {
    const input = editor.querySelector('[name="party-icon"]');
    const FP = filePicker();
    new FP({
      type: "image",
      current: isGlyphIcon(input.value) ? "" : input.value,
      callback: path => {
        input.value = path;
        paint();
      }
    }).browse();
  }

  /* -------------------------------------------- */
  /*  Actions                                     */
  /* -------------------------------------------- */

  /** @this {PartyManage} */
  static #newParty() {
    this.editingId = "new";
    this.render();
  }

  /** @this {PartyManage} */
  static #editParty(event, target) {
    const id = target.closest("[data-party-id]")?.dataset.partyId;
    if ( !id ) return;
    this.editingId = id;
    this.render();
  }

  /** @this {PartyManage} */
  static #cancelEdit() {
    this.editingId = null;
    this.render();
  }

  /** @this {PartyManage} */
  static async #saveParty(event, target) {
    const form = target.closest(".spb-editor");
    if ( !form ) return;
    const name = form.querySelector('[name="party-name"]').value.trim();
    if ( !name ) {
      ui.notifications.warn(t("SPB.Manage.nameRequired"));
      form.querySelector('[name="party-name"]').focus();
      return;
    }
    const partyId = form.dataset.partyId;
    const saved = await saveParty({
      id: (partyId && partyId !== "new") ? partyId : undefined,
      name,
      icon: form.querySelector('[name="party-icon"]').value.trim(),
      color: form.querySelector('[name="party-color"]').value,
      visible: form.querySelector('[name="party-visible"]').checked,
      members: [...form.querySelectorAll('input[name="member"]:checked')].map(input => input.value)
    });
    this.editingId = null;
    ui.notifications.info(t("SPB.Manage.saved", {name: saved.name}));
    countFeature(MODULE_ID, "partySaved");
    await syncMarkers(saved);
    this.render({force: true});
  }

  /** @this {PartyManage} */
  static async #deleteParty(event, target) {
    const id = target.closest("[data-party-id]")?.dataset.partyId;
    const party = findParty(id);
    if ( !party ) return;
    const markerCount = markersOfParty(party.id).length;
    const text = markerCount
      ? t(markerCount === 1 ? "SPB.Manage.deleteConfirmOne" : "SPB.Manage.deleteConfirmMany", {name: party.name, count: markerCount})
      : t("SPB.Manage.deleteConfirm", {name: party.name});
    const confirmed = await DialogV2.confirm({
      window: {title: t("SPB.Manage.deleteTitle"), icon: "fa-solid fa-trash"},
      content: `<p>${esc(text)}</p>`,
      yes: {label: t("SPB.Manage.delete"), icon: "fa-solid fa-trash"},
      no: {label: t("SPB.Manage.cancel")},
      rejectClose: false
    });
    if ( !confirmed ) return;
    await removeMarkers(party.id);
    await deleteParty(party.id);
    ui.notifications.info(t("SPB.Manage.deleted", {name: party.name}));
    countFeature(MODULE_ID, "partyDeleted");
    if ( this.editingId === party.id ) this.editingId = null;
    this.render({force: true});
  }

  /** @this {PartyManage} */
  static async #placeMarker(event, target) {
    const id = target.closest("[data-party-id]")?.dataset.partyId;
    if ( !id ) return;
    // The window would lie over the map, so it steps aside until the beacon is set or the placement is cancelled. A set
    // beacon closes it, so the new beacon is not hidden below it, a cancelled placement brings it back.
    const started = startPlacement(id, {onEnd: placed => (placed ? this.close() : this.maximize?.())});
    if ( started ) await this.minimize?.();
  }

  /** @this {PartyManage} */
  static #openParty(event, target) {
    const id = target.closest("[data-party-id]")?.dataset.partyId;
    if ( id ) void openParty(id);
  }
}

/** The running manager window, null when it is closed. */
let manageApp = null;

/**
 * Open the party manager. A GM edits parties and places markers, a player only opens them.
 * @param {object} [options]
 * @param {boolean} [options.playerMode]
 * @param {string|null} [options.partyId]   Open the editor of this party right away.
 * @returns {Promise<PartyManage>}
 */
export async function openManage({playerMode = false, partyId = null} = {}) {
  if ( manageApp?.rendered ) {
    manageApp.playerMode = playerMode;
    manageApp.editingId = partyId;
    await manageApp.render({force: true});
    manageApp.bringToFront?.();
    return manageApp;
  }
  manageApp = new PartyManage({playerMode, partyId});
  trackWindow(manageApp);
  manageApp.addEventListener("close", () => {
    manageApp = null;
  });
  await manageApp.render({force: true});
  countFeature(MODULE_ID, "manageOpened");
  return manageApp;
}
