/**
 * Unit tests for the party notes. They run with `npm test` and need no Foundry.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {allTags, countNotes, duplicateNote, filterNotes, normalizeNote, normalizeNotes, parseTags, sortNotes} from "../scripts/notes.mjs";

test("normalizeNote cleans every field and takes the first line as the title when there is none", () => {
  const note = normalizeNote({title: "  Hello\u0000  world ", body: "First line\r\nSecond", status: "bogus", priority: "bogus", tags: "a, b"},
    {now: "2026-12-18T10:00:00.000Z", userName: "GM"});
  assert.equal(note.title, "Hello world");
  assert.equal(note.body, "First line\nSecond");
  assert.equal(note.status, "open");
  assert.equal(note.priority, "normal");
  assert.deepEqual(note.tags, ["a", "b"]);
  assert.equal(note.shared, false);
  assert.equal(note.createdAt, "2026-12-18T10:00:00.000Z");
  assert.equal(note.author, "GM");
  assert.equal(normalizeNote({body: "Only a text\nand more"}).title, "Only a text");
  assert.ok(normalizeNote({}).id.length > 0);
});

test("normalizeNote keeps a valid status, priority and the shared flag, and only true shares", () => {
  const note = normalizeNote({title: "x", status: "done", priority: "urgent", shared: true});
  assert.deepEqual([note.status, note.priority, note.shared], ["done", "urgent", true]);
  assert.equal(normalizeNote({title: "x", shared: "yes"}).shared, false);
});

test("parseTags: lists and commas, no duplicates by case, at most eight", () => {
  assert.deepEqual(parseTags("quest, Rumor;quest\nQuest, promise"), ["quest", "Rumor", "promise"]);
  assert.deepEqual(parseTags(["a", "A", " b "]), ["a", "b"]);
  assert.equal(parseTags("1,2,3,4,5,6,7,8,9,10").length, 8);
  assert.deepEqual(parseTags(null), []);
});

test("normalizeNotes keeps the ids unique and drops what is no note", () => {
  const list = normalizeNotes([{id: "a", title: "A"}, {id: "a", title: "B"}, null, "x", {id: "b", title: "C"}]);
  assert.deepEqual(list.map(note => note.id), ["a", "b"]);
  assert.deepEqual(normalizeNotes("nope"), []);
});

test("sortNotes puts the urgent first and then the newest", () => {
  const notes = [
    {id: "1", priority: "normal", updatedAt: "2026-01-02"},
    {id: "2", priority: "urgent", updatedAt: "2026-01-01"},
    {id: "3", priority: "normal", updatedAt: "2026-01-03"}
  ];
  assert.deepEqual(sortNotes(notes).map(note => note.id), ["2", "3", "1"]);
});

test("filterNotes by tab, search and tag, countNotes for the tabs", () => {
  const notes = [
    normalizeNote({title: "Mill", status: "open", tags: "quest"}),
    normalizeNote({title: "Ferry", body: "five gold", status: "next", tags: "promise"}),
    normalizeNote({title: "Old", status: "done"}),
    normalizeNote({title: "Gone", status: "archived"})
  ];
  assert.deepEqual(filterNotes(notes, {tab: "active"}).map(note => note.title), ["Mill", "Ferry"]);
  assert.deepEqual(filterNotes(notes, {tab: "next"}).map(note => note.title), ["Ferry"]);
  assert.deepEqual(filterNotes(notes, {tab: "active", search: "GOLD"}).map(note => note.title), ["Ferry"]);
  assert.deepEqual(filterNotes(notes, {tab: "active", tag: "Quest"}).map(note => note.title), ["Mill"]);
  assert.equal(filterNotes(notes, {tab: "all"}).length, 4);
  assert.deepEqual(countNotes(notes), {active: 2, next: 1, done: 1, archived: 1});
  assert.deepEqual(allTags(notes), ["promise", "quest"]);
});

test("duplicateNote makes a new open note with a marked title", () => {
  const original = normalizeNote({id: "x", title: "Mill", status: "done", shared: true, tags: "quest"});
  const copy = duplicateNote(original, "(copy)");
  assert.notEqual(copy.id, "x");
  assert.equal(copy.title, "Mill (copy)");
  assert.equal(copy.status, "open");
  assert.equal(copy.shared, true);
  assert.deepEqual(copy.tags, ["quest"]);
});
