/**
 * The sample windows for translators and for the demo: the party window and the party manager with made up data. They
 * show every text in its place, nothing here is saved and every button that would change something says so.
 */

import {DEFAULT_ICON, GLYPHS, MODULE_ID, PARTY_COLORS, glyphPath, markerLabel, memberLabel, t} from "./config.mjs";
import {FieldsApp} from "./fields-app.mjs";
import {presetFor, readMember, resolveFields, summarize} from "./fields.mjs";
import {PartyManage} from "./party-manage.mjs";
import {PartyWindow} from "./party-window.mjs";
import {markSample, sampleActions, sampleCast, sampleId, sampleText} from "./samples.mjs";

const SAMPLE_PARTY_ID = sampleId(MODULE_ID, "party");
const SAMPLE_MANAGE_ID = sampleId(MODULE_ID, "manage");

/** The party window with made up members, inventory and treasury. */
class SamplePartyWindow extends PartyWindow {
  constructor(options = {}) {
    super(options);
    markSample(this);
  }

  static DEFAULT_OPTIONS = {
    actions: sampleActions(PartyWindow, [])
  };

  partyForTitle() {
    return {name: t("SPB.Sample.partyName")};
  }

  async loadData() {
    return samplePartyContext();
  }
}

/** The party manager with made up parties and the editor open. */
class SampleManage extends PartyManage {
  constructor(options = {}) {
    super(options);
    markSample(this);
    this.editingId = "new";
  }

  static DEFAULT_OPTIONS = {
    actions: sampleActions(PartyManage, [])
  };

  async loadData() {
    return sampleManageContext();
  }
}

/**
 * A made up time of an entry in the log, minutes before a fixed evening.
 * @param {number} minutes
 * @returns {string}
 */
function sampleTime(minutes) {
  return new Date(2026, 11, 18, 19, 59 - minutes).toLocaleString(game.i18n.lang, {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"});
}

/**
 * The data of the sample party window.
 * @returns {object}
 */
function samplePartyContext() {
  // The real reader on made up actors, with the preset of D&D 5e, so the sample shows what a world would show
  const data = {
    ari: {hp: [44, 44], slots: null, status: [], level: 5, ac: 18, cls: "classFighter", inspired: true},
    mira: {hp: [11, 28], slots: [[3, 4], [1, 3], [0, 2]], status: [{name: sampleText("prone"), img: "icons/svg/falling.svg"}], level: 5, ac: 12, cls: "classWizard"},
    tovin: {hp: [36, 36], slots: [[4, 4], [3, 3], [2, 2]], status: [], level: 5, ac: 17, cls: "classCleric"},
    sela: {hp: [5, 32], slots: [[2, 4], [1, 2]], status: [], level: 5, ac: 15, cls: "classRanger"}
  };
  const fields = resolveFields(null, presetFor("dnd5e"));
  const members = sampleCast().filter(member => member.side === "party").map(member => {
    const d = data[member.id];
    const spells = {};
    (d.slots ?? []).forEach(([value, max], index) => {
      spells[`spell${index + 1}`] = {value, max};
    });
    const actor = {
      classes: {[d.cls]: {name: t(`SPB.Sample.${d.cls}`), system: {levels: d.level}}},
      system: {attributes: {hp: {value: d.hp[0], max: d.hp[1]}, ac: {value: d.ac}, inspiration: !!d.inspired, exhaustion: 0}, spells},
      temporaryEffects: d.status
    };
    const read = readMember(actor, fields, {isGM: true, isOwner: true}, {t});
    return {
      id: `sample-${member.id}`,
      name: member.name,
      img: member.img,
      ...read,
      attention: (read.health?.state === "down" || read.health?.state === "critical") ? read.health.state : "",
      canFind: member.id === "ari"
    };
  });
  const summary = PartyWindow.prototype.describeSummary(summarize(members.map(entry => ({name: entry.name, member: entry}))));
  const party = {
    id: "sample-party",
    name: t("SPB.Sample.partyName"),
    icon: DEFAULT_ICON,
    color: PARTY_COLORS[0],
    visible: true,
    members: members.map(member => member.id),
    notes: []
  };
  return {
    missing: false,
    party,
    members,
    summary,
    ...sampleNotes(),
    view: "detailed",
    sort: "party",
    memberLabel: memberLabel(members.length),
    icon: DEFAULT_ICON,
    glyph: true,
    color: PARTY_COLORS[0],
    inventory: {
      available: true,
      reason: null,
      hint: "",
      worth: "70 gp",
      stash: [
        {id: "s1", name: sampleText("longsword"), img: "icons/weapons/swords/sword-guard.webp", quantity: 1, many: false, value: "15 gp", worth: 1500, covered: false},
        {id: "s2", name: sampleText("shortbow"), img: "icons/weapons/ammo/bow-red.webp", quantity: 2, many: true, value: "50 gp", worth: 5000, covered: false},
        {id: "s3", name: sampleText("club"), img: "icons/weapons/maces/mace-green.webp", quantity: 1, many: false, value: "5 sp", worth: 50, covered: true}
      ],
      pool: [
        {id: "s4", name: sampleText("fireBolt"), img: "icons/magic/fire/projectile-big-orange-red.webp", quantity: 3, many: true, value: "12 gp", worth: 1200, covered: false}
      ]
    },
    treasury: {available: true, reason: null, hint: "", fund: 18750, pool: 4200, fundText: "187 gp 5 sp", poolText: "42 gp"},
    activity: [
      {id: "a1", time: sampleTime(12), text: t("SPB.Sample.activity1"), who: "Tom"},
      {id: "a2", time: sampleTime(30), text: t("SPB.Sample.activity2"), who: "Lena"}
    ],
    markers: [
      {id: "m1", sceneId: "s1", scene: sampleText("place"), here: true, hidden: false, canShow: true},
      {id: "m2", sceneId: "s2", scene: sampleText("place"), here: false, hidden: true, canShow: true}
    ],
    isGM: true
  };
}

/**
 * The notes of the sample party: three cards in the open tab.
 * @returns {object}
 */
function sampleNotes() {
  const day = new Date(2026, 11, 18).toLocaleDateString(game.i18n.lang, {day: "numeric", month: "short", year: "numeric"});
  const card = (id, title, body, extra) => ({
    id, title, html: body.replace(/\n/g, "<br>"), status: "open", priority: "normal", tags: [], shared: true,
    statusLabel: t("SPB.Notes.status.open"), priorityLabel: "", showPriority: false, dateLabel: t("SPB.Notes.updatedBy", {date: day, name: "GM"}),
    search: "", tagsKey: "", collapsible: false, collapsed: false, toggleLabel: "", isDone: false, isNext: false, isArchived: false, ...extra
  });
  return {
    noteTabs: ["active", "next", "done", "archived"].map((value, index) => ({value, label: t(`SPB.Notes.tab.${value}`), count: [3, 1, 0, 0][index],
      pressed: value === "active"})),
    noteViews: [
      card("n1", t("SPB.Sample.noteTitle1"), t("SPB.Sample.noteBody1"),
        {priority: "high", showPriority: true, priorityLabel: t("SPB.Notes.priority.high"), tags: t("SPB.Sample.noteTags1").split(", "), status: "next",
          statusLabel: t("SPB.Notes.status.next"), isNext: true}),
      card("n2", t("SPB.Sample.noteTitle2"), t("SPB.Sample.noteBody2"), {}),
      card("n3", t("SPB.Sample.noteTitle3"), "", {shared: false, priority: "urgent", showPriority: true, priorityLabel: t("SPB.Notes.priority.urgent")})
    ],
    noteTags: t("SPB.Sample.noteTags1").split(", "),
    noteCount: 3,
    emptyKey: "SPB.Notes.emptyGM.active"
  };
}

/**
 * The data of the sample party manager.
 * @returns {object}
 */
function sampleManageContext() {
  const members = sampleCast().filter(member => member.side === "party");
  const parties = [
    {
      id: "sample-p1",
      name: t("SPB.Sample.partyName"),
      icon: DEFAULT_ICON,
      glyph: true,
      color: PARTY_COLORS[0],
      visible: true,
      members: members.slice(0, 2).map(member => `sample-${member.id}`),
      memberLabel: memberLabel(4),
      markerLabel: markerLabel(2)
    },
    {
      id: "sample-p2",
      name: t("SPB.Sample.partyName2"),
      icon: glyphPath("tent"),
      glyph: true,
      color: PARTY_COLORS[3],
      visible: false,
      members: [],
      memberLabel: memberLabel(1),
      markerLabel: markerLabel(0)
    }
  ];
  const editor = {id: "new", name: t("SPB.Sample.partyName"), icon: DEFAULT_ICON, color: PARTY_COLORS[0], visible: true,
    members: []};
  return {
    playerMode: false,
    isGM: true,
    parties,
    showEditor: true,
    isNew: true,
    editor,
    editorGlyph: true,
    glyphs: GLYPHS.map(name => ({name, path: glyphPath(name), selected: glyphPath(name) === editor.icon})),
    customIcon: "",
    colors: PARTY_COLORS.map(value => ({value, selected: value === editor.color})),
    actors: members.map((member, index) => ({
      id: `sample-${member.id}`,
      name: member.name,
      img: member.img,
      type: "character",
      player: true,
      checked: index < 3
    })),
    selectedCount: 3,
    filterPlayers: true,
    noPlayers: false
  };
}

/** The member display with the preset of D&D 5e and made up values. */
class SampleFields extends FieldsApp {
  constructor(options = {}) {
    super(options);
    markSample(this);
  }

  static DEFAULT_OPTIONS = {
    actions: sampleActions(FieldsApp, [])
  };

  async loadData() {
    const fields = resolveFields({fields: [{id: "passive", on: true, who: "owners"}, {id: "inspiration", on: false}]}, presetFor("dnd5e"));
    const values = {hp: "44 / 44", level: t("SPB.Sample.classFighter") + " 5", ac: "18", spellSlots: "7 / 9", conditions: "1", deathSaves: "\u2013",
      inspiration: "\u2713", exhaustion: "\u2013", passive: "14", speed: "30 ft", spellDc: "15", hitDice: "5 / 5"};
    return {
      system: "D&D 5e",
      rows: fields.map((def, index) => ({
        id: def.id, label: def.label, icon: def.icon, kind: def.kind, kindLabel: t(`SPB.Kind.${def.kind}`), on: def.on, who: def.who,
        custom: false, path: "", first: index === 0, last: index === fields.length - 1, preview: values[def.id] ?? ""
      })),
      audiences: ["all", "owners", "gm"].map(value => ({value, label: t(`SPB.Fields.who.${value}`)})),
      kinds: ["bar", "pips", "number", "text"].map(value => ({value, label: t(`SPB.Kind.${value}`)})),
      icons: [{value: "fa-solid fa-heart", name: "heart"}, {value: "fa-solid fa-fire", name: "fire"}],
      actors: [{id: "sample-ari", name: "Ari", selected: true}],
      hasActors: true,
      paths: [],
      sampleName: "Ari"
    };
  }
}

/**
 * The sample windows of the module for the api and the hub.
 * @returns {{id: string, label: string, group: string, open: Function}[]}
 */
export function sampleWindows() {
  return [
    {
      id: "party",
      label: t("SPB.Sample.partyWindow"),
      group: t("SPB.Sample.groupWindows"),
      open: async () => {
        const app = new SamplePartyWindow({id: SAMPLE_PARTY_ID, partyId: "sample-party"});
        await app.render({force: true});
        return app;
      }
    },
    {
      id: "manage",
      label: t("SPB.Sample.manageWindow"),
      group: t("SPB.Sample.groupWindows"),
      open: async () => {
        const app = new SampleManage({id: SAMPLE_MANAGE_ID});
        await app.render({force: true});
        return app;
      }
    },
    {
      id: "fields",
      label: t("SPB.Sample.fieldsWindow"),
      group: t("SPB.Sample.groupWindows"),
      open: async () => {
        const app = new SampleFields({id: sampleId(MODULE_ID, "fields")});
        await app.render({force: true});
        return app;
      }
    }
  ];
}