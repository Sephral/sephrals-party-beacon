/**
 * The party window: members, inventory, treasury and info of one party in tabs. It reads the party from the setting and
 * the inventory and treasury from the Loot Ledger when it runs, it never writes there. A double click on a marker or the
 * "open" button of the picker opens it. The GM edits the note of the party right in the Info tab.
 */

import {LEDGER_ID, MODULE_ID, addSettingsGear, memberLabel, setting, t} from "./config.mjs";
import {selectMarker, showMarker} from "./markers.mjs";
import {trackWindow} from "./live.mjs";
import {openNoteEditor} from "./note-editor.mjs";
import {allTags, countNotes, filterNotes} from "./notes.mjs";
import {copyNote, deleteNote, notesOf, patchNote} from "./notes-store.mjs";
import {isGlyphIcon, markerIcon} from "./party-data.mjs";
import {readActivity, readInventory, readTreasury} from "./sll-bridge.mjs";
import {findParty, markersOfParty, visibleParties} from "./store.mjs";
import {countFeature} from "./usage.mjs";
import {openFields} from "./fields-app.mjs";
import {presetFor, readMember, resolveFields, summarize} from "./fields.mjs";

const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;

export class PartyWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    tag: "section",
    classes: ["spb", "spb-party-window"],
    window: {
      title: "SPB.Window.title",
      icon: "fa-solid fa-flag",
      resizable: true
    },
    position: {width: 560, height: 680},
    actions: {
      openActor: PartyWindow.#openActor,
      findToken: PartyWindow.#findToken,
      openLedger: PartyWindow.#openLedger,
      showMarker: PartyWindow.#showMarker,
      selectMarker: PartyWindow.#selectMarker,
      editParty: PartyWindow.#editParty,
      setNoteTab: PartyWindow.#setNoteTab,
      newNote: PartyWindow.#newNote,
      editNote: PartyWindow.#editNote,
      toggleDone: PartyWindow.#toggleDone,
      toggleNext: PartyWindow.#toggleNext,
      archiveNote: PartyWindow.#archiveNote,
      copyNote: PartyWindow.#copyNote,
      deleteNote: PartyWindow.#deleteNote,
      toggleNoteBody: PartyWindow.#toggleNoteBody,
      setView: PartyWindow.#setView,
      setSort: PartyWindow.#setSort,
      openFields: PartyWindow.#openFields
    }
  };

  static PARTS = {
    header: {template: `modules/${MODULE_ID}/templates/party-header.hbs`},
    tabs: {template: "templates/generic/tab-navigation.hbs"},
    members: {template: `modules/${MODULE_ID}/templates/party-members.hbs`, scrollable: [""]},
    inventory: {template: `modules/${MODULE_ID}/templates/party-inventory.hbs`, scrollable: [""]},
    treasury: {template: `modules/${MODULE_ID}/templates/party-treasury.hbs`, scrollable: [""]},
    info: {template: `modules/${MODULE_ID}/templates/party-info.hbs`, scrollable: [""]}
  };

  static TABS = {
    party: {
      tabs: [
        {id: "members", icon: "fa-solid fa-users"},
        {id: "inventory", icon: "fa-solid fa-boxes-stacked"},
        {id: "treasury", icon: "fa-solid fa-coins"},
        {id: "info", icon: "fa-solid fa-circle-info"}
      ],
      initial: "members",
      labelPrefix: "SPB.Window.Tabs"
    }
  };

  /** The party this window shows. */
  partyId = null;

  /** Search text and tag filter of the notes, kept while the window draws again. */
  #noteFilter = {partyId: null, search: "", tag: ""};

  /** The tab of the notes list: active, next, done or archived. */
  noteTab = "active";

  /** The notes whose long text is unfolded. */
  expandedNotes = new Set();

  /**
   * @param {object} options
   * @param {string} [options.partyId]
   */
  constructor(options = {}) {
    super(options);
    this.partyId = options.partyId ?? null;
  }

  /** @override */
  get title() {
    const party = this.partyForTitle();
    return party?.name || t("SPB.Window.title");
  }

  /**
   * The party for the title bar. A sample window overrides this.
   * @returns {object|null}
   */
  partyForTitle() {
    return findParty(this.partyId);
  }

  /** @override */
  _getHeaderControls() {
    const controls = super._getHeaderControls();
    if ( game.user.isGM ) {
      controls.unshift({icon: "fa-solid fa-sliders", label: "SPB.Fields.open", action: "openFields", visible: true});
      controls.unshift({icon: "fa-solid fa-pen", label: "SPB.Manage.edit", action: "editParty", visible: true});
    }
    return controls;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    Object.assign(context, await this.loadData());
    return context;
  }

  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    if ( partId in context.tabs ) context.tab = context.tabs[partId];
    return context;
  }

  /**
   * The data of the window. A sample window overrides this and shows made up data.
   * @returns {Promise<object>}
   */
  async loadData() {
    const party = findParty(this.partyId);
    const inventory = readInventory();
    const treasury = readTreasury();
    if ( !party || (!game.user.isGM && !party.visible) ) {
      return {missing: true, party: null, members: [], inventory, treasury, markers: [], activity: [], isGM: game.user.isGM};
    }
    const fields = resolveFields(setting("memberFields"), presetFor(game.system.id));
    const tokens = canvas?.ready ? canvas.tokens.placeables : [];
    const read = party.members.map(id => game.actors.get(id)).filter(Boolean).map(actor => {
      const member = readMember(actor, fields, {isGM: game.user.isGM, isOwner: actor.isOwner}, {t});
      const token = tokens.find(entry => (entry.actor?.id === actor.id) && entry.visible);
      return {
        id: actor.id,
        name: actor.name,
        img: actor.img,
        ...member,
        attention: (member.health?.state === "down" || member.health?.state === "critical") ? member.health.state : "",
        canFind: !!token
      };
    });
    const members = (setting("memberSort") === "health")
      ? [...read].sort((a, b) => (a.health ? a.health.percent : 101) - (b.health ? b.health.percent : 101)) : read;
    const summary = this.describeSummary(summarize(read.map(entry => ({name: entry.name, member: entry}))));
    const notes = await this.loadNotes(party);
    const here = canvas?.scene?.id;
    const markers = markersOfParty(party.id).map(({scene, tile}) => ({
      id: tile.id,
      sceneId: scene.id,
      scene: scene.name,
      here: scene.id === here,
      hidden: !!tile.hidden,
      canShow: game.user.isGM || (scene.id === here)
    })).filter(marker => game.user.isGM || !marker.hidden);
    return {
      missing: false,
      party,
      members,
      inventory,
      treasury,
      activity: treasury.available ? await readActivity(6) : [],
      markers,
      isGM: game.user.isGM,
      memberLabel: memberLabel(members.length),
      summary,
      ...notes,
      view: setting("memberView"),
      sort: setting("memberSort"),
      ...this.look(party)
    };
  }

  /**
   * The notes of the party for the Info tab: the tabs with their counts, the notes of the open tab with their text as
   * HTML, and the tags to filter by.
   * @param {object} party
   * @returns {Promise<object>}
   */
  async loadNotes(party) {
    const all = notesOf(party.id);
    const counts = countNotes(all);
    if ( !(this.noteTab in counts) ) this.noteTab = "active";
    const TextEditor = foundry.applications.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
    const dateOf = iso => new Date(iso).toLocaleDateString(game.i18n.lang, {day: "numeric", month: "short", year: "numeric"});
    const views = await Promise.all(filterNotes(all, {tab: this.noteTab}).map(async note => {
      const lines = note.body.split("\n").length;
      const collapsible = (note.body.length > 380) || (lines > 7);
      const html = note.body
        ? (await TextEditor.enrichHTML(foundry.utils.escapeHTML(note.body), {secrets: false})).replace(/\r?\n/g, "<br>") : "";
      return {
        ...note,
        title: note.title || t("SPB.Notes.untitled"),
        html,
        statusLabel: t(`SPB.Notes.status.${note.status}`),
        priorityLabel: t(`SPB.Notes.priority.${note.priority}`),
        showPriority: note.priority !== "normal",
        dateLabel: note.author ? t("SPB.Notes.updatedBy", {date: dateOf(note.updatedAt), name: note.author}) : t("SPB.Notes.updated", {date: dateOf(note.updatedAt)}),
        search: `${note.title} ${note.body} ${note.tags.join(" ")}`.toLowerCase(),
        tagsKey: note.tags.map(tag => tag.toLowerCase()).join("|"),
        collapsible,
        collapsed: collapsible && !this.expandedNotes.has(note.id),
        toggleLabel: this.expandedNotes.has(note.id) ? t("SPB.Notes.showLess") : t("SPB.Notes.showMore"),
        isDone: note.status === "done",
        isNext: note.status === "next",
        isArchived: note.status === "archived"
      };
    }));
    return {
      noteTabs: ["active", "next", "done", "archived"].map(value => ({value, label: t(`SPB.Notes.tab.${value}`), count: counts[value],
        pressed: this.noteTab === value})),
      noteViews: views,
      noteTags: allTags(all),
      noteCount: all.length,
      emptyKey: `SPB.Notes.empty${game.user.isGM ? "GM" : ""}.${this.noteTab}`
    };
  }

  /**
   * The summary of the party health as a bar and a few facts for the top of the members tab.
   * @param {object|null} summary   From summarize.
   * @returns {object|null}
   */
  describeSummary(summary) {
    if ( !summary ) return null;
    const facts = [];
    if ( summary.down.length ) facts.push({tone: "down", icon: "fa-solid fa-skull", text: t("SPB.Summary.down", {names: summary.down.join(", ")})});
    if ( summary.critical.length ) facts.push({tone: "critical", icon: "fa-solid fa-heart-crack", text: t("SPB.Summary.critical", {names: summary.critical.join(", ")})});
    for ( const {step, names} of summary.steps ) {
      facts.push({tone: step === "quarter" ? "critical" : "hurt", icon: "fa-solid fa-heart-crack", text: t(`SPB.Summary.step.${step}`, {names: names.join(", ")})});
    }
    if ( summary.hurt.length ) facts.push({tone: "hurt", icon: "fa-solid fa-heart-crack", text: t("SPB.Summary.hurt", {names: summary.hurt.join(", ")})});
    if ( summary.conditions ) facts.push({tone: "plain", icon: "fa-solid fa-bolt", text: t(summary.conditions === 1 ? "SPB.Summary.conditionOne" : "SPB.Summary.conditionMany", {count: summary.conditions})});
    if ( !facts.length ) facts.push({tone: "healthy", icon: "fa-solid fa-circle-check", text: t("SPB.Summary.fine")});
    return {percent: summary.percent, state: summary.state, facts};
  }

  /**
   * How the party looks: its icon and color for the header badge.
   * @param {object} party
   * @returns {{icon: string, glyph: boolean, color: string}}
   */
  look(party) {
    return {icon: markerIcon(party), glyph: isGlyphIcon(markerIcon(party)), color: party.color || "#e0a526"};
  }

  /**
   * A render must not eat what the GM types into the note.
   * @returns {boolean}
   */
  canLiveRefresh() {
    return !(this.element?.contains(document.activeElement) && document.activeElement?.matches?.("textarea"));
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    addSettingsGear(this.element);
    this.element.style.setProperty("--spb-color", context.color || "#e0a526");
    // Search and tag filter narrow the cards in the page, nothing is drawn again
    const root = this.element;
    const search = root.querySelector(".spb-note-search");
    const tag = root.querySelector(".spb-note-tagfilter");
    if ( this.#noteFilter.partyId !== this.partyId ) this.#noteFilter = {partyId: this.partyId, search: "", tag: ""};
    if ( search ) search.value = this.#noteFilter.search;
    if ( tag ) {
      tag.value = this.#noteFilter.tag;
      // the tag is gone with its last note
      if ( tag.value !== this.#noteFilter.tag ) tag.value = this.#noteFilter.tag = "";
    }
    const apply = () => {
      this.#noteFilter.search = search?.value ?? "";
      this.#noteFilter.tag = tag?.value ?? "";
      const needle = (search?.value ?? "").trim().toLowerCase();
      const wanted = (tag?.value ?? "").toLowerCase();
      let shown = 0;
      for ( const card of root.querySelectorAll(".spb-note") ) {
        const ok = (!needle || card.dataset.search.includes(needle)) && (!wanted || card.dataset.tags.split("|").includes(wanted));
        card.hidden = !ok;
        if ( ok ) shown++;
      }
      const none = root.querySelector(".spb-notes-nomatch");
      if ( none ) none.hidden = (shown > 0) || !root.querySelector(".spb-note");
    };
    search?.addEventListener("input", apply);
    tag?.addEventListener("change", apply);
    apply();
  }

  /** @this {PartyWindow} */
  static async #openActor(event, target) {
    const id = target.closest("[data-actor-id]")?.dataset.actorId;
    const actor = id ? game.actors.get(id) : null;
    if ( !actor ) return;
    if ( !actor.testUserPermission(game.user, "LIMITED") ) {
      ui.notifications.info(t("SPB.Notice.noSheet", {name: actor.name}));
      return;
    }
    countFeature(MODULE_ID, "memberSheetOpened");
    await actor.sheet.render(true);
  }

  /** @this {PartyWindow} */
  static #findToken(event, target) {
    const id = target.closest("[data-actor-id]")?.dataset.actorId;
    const token = canvas?.ready ? canvas.tokens.placeables.find(entry => (entry.actor?.id === id) && entry.visible) : null;
    if ( !token ) return;
    countFeature(MODULE_ID, "tokenFound");
    canvas.animatePan({x: token.center.x, y: token.center.y, duration: 400});
    canvas.ping(token.center);
  }

  /** @this {PartyWindow} */
  static #openLedger(event, target) {
    game.modules.get(LEDGER_ID)?.api?.open?.(target.dataset.tab || "stash");
  }

  /** @this {PartyWindow} */
  static async #showMarker(event, target) {
    const row = target.closest("[data-marker-id]");
    const tile = game.scenes.get(row?.dataset.sceneId)?.tiles.get(row?.dataset.markerId);
    if ( tile ) {
      countFeature(MODULE_ID, "markerShown");
      await showMarker(tile);
    }
  }

  /** @this {PartyWindow} */
  static async #selectMarker(event, target) {
    const row = target.closest("[data-marker-id]");
    const tile = game.scenes.get(row?.dataset.sceneId)?.tiles.get(row?.dataset.markerId);
    if ( tile ) await selectMarker(tile);
  }

  /** @this {PartyWindow} */
  static #setNoteTab(event, target) {
    this.noteTab = target.dataset.value;
    this.render();
  }

  /** @this {PartyWindow} */
  static async #newNote() {
    await openNoteEditor(this.partyId, null, this);
  }

  /** @this {PartyWindow} */
  static async #editNote(event, target) {
    const note = notesOf(this.partyId).find(entry => entry.id === target.closest("[data-note-id]")?.dataset.noteId);
    if ( note ) await openNoteEditor(this.partyId, note, this);
  }

  /** Switch a note between a status and open. */
  static async #flip(window, target, status) {
    const id = target.closest("[data-note-id]")?.dataset.noteId;
    const note = notesOf(window.partyId).find(entry => entry.id === id);
    if ( note ) await patchNote(window.partyId, id, {status: (note.status === status) ? "open" : status});
  }

  /** @this {PartyWindow} */
  static async #toggleDone(event, target) {
    await PartyWindow.#flip(this, target, "done");
  }

  /** @this {PartyWindow} */
  static async #toggleNext(event, target) {
    await PartyWindow.#flip(this, target, "next");
  }

  /** @this {PartyWindow} */
  static async #archiveNote(event, target) {
    await PartyWindow.#flip(this, target, "archived");
  }

  /** @this {PartyWindow} */
  static async #copyNote(event, target) {
    await copyNote(this.partyId, target.closest("[data-note-id]")?.dataset.noteId);
  }

  /** @this {PartyWindow} */
  static async #deleteNote(event, target) {
    const id = target.closest("[data-note-id]")?.dataset.noteId;
    const note = notesOf(this.partyId).find(entry => entry.id === id);
    if ( !note ) return;
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: {title: t("SPB.Notes.deleteTitle"), icon: "fa-solid fa-trash"},
      content: `<p>${foundry.utils.escapeHTML(t("SPB.Notes.deleteConfirm", {title: note.title || t("SPB.Notes.untitled")}))}</p>`,
      yes: {label: t("SPB.Manage.delete"), icon: "fa-solid fa-trash"},
      no: {label: t("SPB.Manage.cancel")},
      rejectClose: false
    });
    if ( confirmed ) await deleteNote(this.partyId, id);
  }

  /** @this {PartyWindow} */
  static #toggleNoteBody(event, target) {
    const id = target.closest("[data-note-id]")?.dataset.noteId;
    if ( this.expandedNotes.has(id) ) this.expandedNotes.delete(id);
    else this.expandedNotes.add(id);
    this.render();
  }

  /** @this {PartyWindow} */
  static async #setView(event, target) {
    await game.settings.set(MODULE_ID, "memberView", target.dataset.value === "compact" ? "compact" : "detailed");
    this.render();
  }

  /** @this {PartyWindow} */
  static async #setSort(event, target) {
    await game.settings.set(MODULE_ID, "memberSort", target.dataset.value === "health" ? "health" : "party");
    this.render();
  }

  /** @this {PartyWindow} */
  static async #openFields() {
    await openFields();
  }

  /** @this {PartyWindow} */
  static async #editParty() {
    const {openManage} = await import("./party-manage.mjs");
    await openManage({partyId: this.partyId});
  }
}

/** The open party windows by party id. */
const openWindows = new Map();

/**
 * Open the party window of a party, or bring it to front when it already runs.
 * @param {string} partyId
 * @returns {Promise<PartyWindow|null>}
 */
export async function openParty(partyId) {
  const party = findParty(partyId);
  if ( !party || (!game.user.isGM && !party.visible) ) {
    ui.notifications.warn(t("SPB.Notice.noParty"));
    return null;
  }
  let app = openWindows.get(partyId);
  if ( app?.rendered ) {
    await app.render({force: true});
    app.bringToFront?.();
    return app;
  }
  app = new PartyWindow({partyId});
  openWindows.set(partyId, app);
  trackWindow(app);
  app.addEventListener("close", () => {
    if ( openWindows.get(partyId) === app ) openWindows.delete(partyId);
  });
  await app.render({force: true});
  countFeature(MODULE_ID, "partyOpened");
  return app;
}

/**
 * Open the one party a player may see right away, or the picker when there are several.
 * @returns {Promise<void>}
 */
export async function openForPlayer() {
  const parties = visibleParties();
  if ( parties.length === 1 ) {
    await openParty(parties[0].id);
    return;
  }
  const {openManage} = await import("./party-manage.mjs");
  await openManage({playerMode: true});
}
