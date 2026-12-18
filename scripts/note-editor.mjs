/**
 * The editor of one note of a party (GM): title, text, status, priority, tags and who sees it. The text takes plain
 * lines and Foundry links such as @UUID[Actor.id]{name}, the party window shows them as links.
 */

import {MODULE_ID, addSettingsGear, t} from "./config.mjs";
import {NOTE_PRIORITIES, NOTE_STATUSES} from "./notes.mjs";
import {saveNote} from "./notes-store.mjs";
import {countFeature} from "./usage.mjs";

const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;

export class NoteEditor extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    tag: "section",
    classes: ["spb", "spb-note-editor"],
    window: {
      title: "SPB.Notes.editorTitle",
      icon: "fa-solid fa-note-sticky",
      resizable: true
    },
    position: {width: 560, height: 640},
    actions: {
      saveNote: NoteEditor.#save,
      cancel: NoteEditor.#cancel
    }
  };

  static PARTS = {
    form: {template: `modules/${MODULE_ID}/templates/note-editor.hbs`}
  };

  /** The party the note belongs to. */
  partyId = null;

  /** The note being edited, null for a new one. */
  note = null;

  /**
   * @param {object} options
   * @param {string} options.partyId
   * @param {object|null} [options.note]   The note to edit, none for a new note.
   */
  constructor(options = {}) {
    super(options);
    this.partyId = options.partyId;
    this.note = options.note ?? null;
  }

  /** @override */
  get title() {
    return t(this.note ? "SPB.Notes.editorTitle" : "SPB.Notes.newTitle");
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const note = this.note ?? {title: "", body: "", status: "open", priority: "normal", tags: [], shared: false};
    return Object.assign(context, {
      note,
      tags: note.tags.join(", "),
      statuses: NOTE_STATUSES.map(value => ({value, label: t(`SPB.Notes.status.${value}`), selected: value === note.status})),
      priorities: NOTE_PRIORITIES.map(value => ({value, label: t(`SPB.Notes.priority.${value}`), selected: value === note.priority}))
    });
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    addSettingsGear(this.element);
    this.element.querySelector('[name="note-title"]')?.focus();
    // A document dragged into the text becomes a link at the caret
    const body = this.element.querySelector('[name="note-body"]');
    body?.addEventListener("dragover", event => event.preventDefault());
    body?.addEventListener("drop", async event => {
      const TextEditor = foundry.applications.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
      const data = TextEditor.getDragEventData(event);
      if ( !data?.uuid ) return;
      event.preventDefault();
      const doc = await fromUuid(data.uuid);
      const link = `@UUID[${data.uuid}]{${(doc?.name ?? data.uuid).replace(/[{}\]]/g, "")}}`;
      const start = body.selectionStart ?? body.value.length;
      body.setRangeText(link, start, body.selectionEnd ?? start, "end");
      body.focus();
    });
  }

  /** @this {NoteEditor} */
  static async #save() {
    const root = this.element;
    const title = root.querySelector('[name="note-title"]').value.trim();
    const body = root.querySelector('[name="note-body"]').value;
    if ( !title && !body.trim() ) {
      ui.notifications.warn(t("SPB.Notes.needsText"));
      root.querySelector('[name="note-title"]').focus();
      return;
    }
    await saveNote(this.partyId, {
      ...(this.note ?? {}),
      id: this.note?.id,
      title,
      body,
      status: root.querySelector('[name="note-status"]').value,
      priority: root.querySelector('[name="note-priority"]').value,
      tags: root.querySelector('[name="note-tags"]').value,
      shared: root.querySelector('[name="note-shared"]').checked
    });
    countFeature(MODULE_ID, "noteEdited");
    await this.close();
  }

  /** @this {NoteEditor} */
  static #cancel() {
    return this.close();
  }
}

/**
 * Open the editor for a new note or an existing one.
 * @param {string} partyId
 * @param {object|null} [note]
 * @param {ApplicationV2|null} [anchor]   The window the editor stands beside.
 * @returns {Promise<NoteEditor>}
 */
export async function openNoteEditor(partyId, note = null, anchor = null) {
  // Beside the window it belongs to when there is room, so one does not shine through the other
  const options = {partyId, note};
  const box = anchor?.position;
  if ( box && ((box.left + box.width + 12 + 560) < window.innerWidth) ) {
    options.position = {left: box.left + box.width + 12, top: Math.max(box.top, 10), width: 560, height: Math.min(box.height || 640, 700)};
  }
  const app = new NoteEditor(options);
  await app.render({force: true});
  return app;
}
