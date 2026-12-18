/**
 * Unit tests for the pure party model. They run with `npm test` (node --test) and need no Foundry, the model never
 * touches the game.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {DEFAULT_ICON, PARTY_COLORS, glyphPath} from "../scripts/config.mjs";
import {isGlyphIcon, markerIcon, markerTint, markersOf, newPartyId, nextColor, normalizeParties, normalizeParty, partyById,
  pointInTile, positionForCenter, tileCenter, tilePartyId} from "../scripts/party-data.mjs";

test("normalizeParty cleans text and members", () => {
  const party = normalizeParty({id: " p1 ", name: " Test ", icon: " i.svg ", members: ["a", "a", "b", ""]});
  assert.equal(party.id, "p1");
  assert.equal(party.name, "Test");
  assert.equal(party.icon, "i.svg");
  assert.deepEqual(party.members, ["a", "b"]);
});

test("normalizeParty drops control characters and caps the length", () => {
  const party = normalizeParty({name: `A${String.fromCharCode(0)}B`});
  assert.equal(party.name, "A B");
});

test("normalizeParty gives a fresh id when none is set", () => {
  const party = normalizeParty({name: "X"});
  assert.ok(party.id.length > 0);
  assert.notEqual(party.id, "new");
});

test("normalizeParties keeps ids unique and the order", () => {
  const parties = normalizeParties([{id: "x", name: "A"}, {id: "x", name: "B"}, {id: "y", name: "C"}]);
  assert.equal(parties.length, 2);
  assert.deepEqual(parties.map(party => party.id), ["x", "y"]);
});

test("normalizeParties handles null and non-arrays", () => {
  assert.deepEqual(normalizeParties(null), []);
  assert.deepEqual(normalizeParties("nope"), []);
  assert.deepEqual(normalizeParties({}), []);
});

test("partyById finds the party or returns null", () => {
  const parties = [{id: "x", name: "A"}];
  assert.equal(partyById(parties, "x").name, "A");
  assert.equal(partyById(parties, "z"), null);
  assert.equal(partyById(null, "x"), null);
});

test("tilePartyId reads the flag from flags and from getFlag", () => {
  assert.equal(tilePartyId({flags: {"sephrals-party-beacon": {partyId: "p"}}}), "p");
  assert.equal(tilePartyId({getFlag: () => "q"}), "q");
  assert.equal(tilePartyId(null), null);
  assert.equal(tilePartyId({}), null);
});

test("markersOf filters the tiles of one party", () => {
  const tiles = [
    {flags: {"sephrals-party-beacon": {partyId: "p"}}},
    {flags: {"sephrals-party-beacon": {partyId: "q"}}},
    {flags: {"sephrals-party-beacon": {partyId: "p"}}}
  ];
  assert.equal(markersOf(tiles, "p").length, 2);
  assert.equal(markersOf(tiles, "q").length, 1);
  assert.equal(markersOf(null, "p").length, 0);
});

test("newPartyId makes different ids", () => {
  const ids = new Set([newPartyId(), newPartyId(), newPartyId()]);
  assert.ok(ids.size >= 2);
  for ( const id of ids ) assert.equal(typeof id, "string");
});

test("normalizeParty keeps a valid color, drops a bad one and defaults to visible", () => {
  assert.equal(normalizeParty({name: "A", color: " #E0A526 "}).color, "#e0a526");
  assert.equal(normalizeParty({name: "A", color: "red"}).color, "");
  assert.equal(normalizeParty({name: "A", color: "#12"}).color, "");
  assert.equal(normalizeParty({name: "A"}).visible, true);
  assert.equal(normalizeParty({name: "A", visible: false}).visible, false);
});

test("normalizeParty cleans the notes", () => {
  const party = normalizeParty({name: "A", notes: [{title: "Open", shared: true}, {title: "Secret"}, null, {title: "Secret 2", shared: false}]});
  assert.deepEqual(party.notes.map(note => note.title), ["Open", "Secret", "Secret 2"]);
  assert.deepEqual(normalizeParty({name: "A"}).notes, []);
});

test("nextColor takes the first free color of the palette", () => {
  assert.equal(nextColor([]), PARTY_COLORS[0]);
  assert.equal(nextColor([{color: PARTY_COLORS[0]}]), PARTY_COLORS[1]);
  assert.equal(nextColor(PARTY_COLORS.map(color => ({color}))), PARTY_COLORS[0]);
});

test("markerIcon and markerTint: glyphs take the party color, own pictures do not", () => {
  assert.equal(markerIcon({}), DEFAULT_ICON);
  assert.equal(markerTint({color: "#c0392b"}), "#c0392b");
  assert.equal(markerTint({icon: glyphPath("tent"), color: "#c0392b"}), "#c0392b");
  assert.equal(markerTint({icon: "worlds/test/banner.png", color: "#c0392b"}), null);
  assert.equal(isGlyphIcon(glyphPath("ship")), true);
  assert.equal(isGlyphIcon("icons/svg/target.svg"), false);
});

test("tileCenter: v13 positions by the top left corner, v14 by the anchor", () => {
  const tile = {x: 100, y: 200, width: 120, height: 60, rotation: 0};
  assert.deepEqual(tileCenter(tile, 13), {x: 160, y: 230});
  assert.deepEqual(tileCenter(tile, 14), {x: 100, y: 200});
  // a v14 tile with the anchor in its top left corner: the center lies half a tile to the lower right
  assert.deepEqual(tileCenter({...tile, texture: {anchorX: 0, anchorY: 0}}, 14), {x: 160, y: 230});
});

test("tileCenter turns the anchor offset with the rotation (v14)", () => {
  const center = tileCenter({x: 0, y: 0, width: 100, height: 100, rotation: 90, texture: {anchorX: 0, anchorY: 0}}, 14);
  assert.ok(Math.abs(center.x + 50) < 1e-9);
  assert.ok(Math.abs(center.y - 50) < 1e-9);
});

test("positionForCenter is the inverse of tileCenter", () => {
  for ( const generation of [13, 14] ) {
    for ( const rotation of [0, 45, 90, 200] ) {
      const tile = {width: 120, height: 80, rotation, texture: {anchorX: 0.25, anchorY: 0.75}};
      const at = positionForCenter({x: 500, y: 300}, tile, generation);
      const center = tileCenter({...tile, ...at}, generation);
      assert.ok(Math.abs(center.x - 500) < 1e-6, `x ${generation} ${rotation}`);
      assert.ok(Math.abs(center.y - 300) < 1e-6, `y ${generation} ${rotation}`);
    }
  }
});

test("pointInTile honours the size and the rotation in degrees", () => {
  const tile = {x: 100, y: 100, width: 100, height: 20, rotation: 0};
  assert.equal(pointInTile({x: 150, y: 110}, tile, 13), true);
  assert.equal(pointInTile({x: 150, y: 140}, tile, 13), false);
  // turned by 90 degrees the tile stands upright around its center (150, 110)
  assert.equal(pointInTile({x: 150, y: 150}, {...tile, rotation: 90}, 13), true);
  assert.equal(pointInTile({x: 195, y: 110}, {...tile, rotation: 90}, 13), false);
  assert.equal(pointInTile({x: 1, y: 1}, {x: 0, y: 0, width: 0, height: 0}, 14), false);
});
