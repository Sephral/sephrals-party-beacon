/**
 * The marker tiles on the canvas: place them, find them again, drag them, answer the double click, and draw the names
 * and the tooltip. The beacon itself is a native tile, so the GM can also scale and rotate it in the tile layer; the
 * module only adds the flag and the gestures.
 *
 * Every beacon gets an invisible hit area on the interface layer of the canvas. It takes the clicks instead of the map
 * below, so a drag moves the beacon and does not start a selection box, and the same gestures work on Foundry 13 and 14
 * (v13 positions a tile by its top left corner, v14 by its anchor). The names, the tooltip and the placement ghost are
 * plain HTML on top of the canvas, so they stay crisp.
 */

import {DEFAULT_MARKER_SIZE, MODULE_ID, esc, partyIdOf, setting, t} from "./config.mjs";
import {markerIcon, markerTint, positionForCenter, tileCenter} from "./party-data.mjs";
import {openParty} from "./party-window.mjs";
import {findParty, markersOfParty, sceneMarkers} from "./store.mjs";
import {countFeature} from "./usage.mjs";

const generation = () => game.release.generation;

/* -------------------------------------------- */
/*  Placing, syncing, removing                  */
/* -------------------------------------------- */

/**
 * The size a new marker starts with: about a twentieth of the scene, at least one grid cell.
 * @param {Scene} [scene]
 * @returns {number}
 */
export function defaultMarkerSize(scene = globalThis.canvas?.scene) {
  const dims = scene?.dimensions;
  const sceneSize = Math.max(Number(dims?.sceneWidth ?? scene?.width) || 0, Number(dims?.sceneHeight ?? scene?.height) || 0);
  const grid = Number(scene?.grid?.size) || 0;
  if ( !sceneSize ) return DEFAULT_MARKER_SIZE;
  const size = Math.round(sceneSize / 20 / 10) * 10;
  return Math.min(Math.max(size, 80, grid), 400);
}

/**
 * Snap a canvas point like a core tile drop, the center of the marker lands on it. Shift skips the snapping.
 * @param {{x: number, y: number}} point
 * @param {boolean} [free]
 * @returns {{x: number, y: number}}
 */
function snap(point, free = false) {
  if ( free ) return point;
  const layer = globalThis.canvas?.tiles;
  return (typeof layer?.getSnappedPoint === "function") ? layer.getSnappedPoint(point) : point;
}

/**
 * Place a marker tile for a party on the viewed scene, its center on a canvas point.
 * @param {string} partyId
 * @param {{x: number, y: number}} center
 * @returns {Promise<TileDocument|null>}
 */
export async function placeMarker(partyId, center) {
  if ( !globalThis.canvas?.ready || !canvas.scene ) return null;
  const party = findParty(partyId);
  if ( !party ) {
    ui.notifications.warn(t("SPB.Notice.noParty"));
    return null;
  }
  const size = defaultMarkerSize(canvas.scene);
  const {x, y} = positionForCenter(center, {width: size, height: size, rotation: 0, texture: {}}, generation());
  const [tile] = await canvas.scene.createEmbeddedDocuments("Tile", [{
    name: party.name,
    x: Math.round(x),
    y: Math.round(y),
    width: size,
    height: size,
    texture: {src: markerIcon(party), tint: markerTint(party)},
    flags: {[MODULE_ID]: {partyId}}
  }]);
  if ( tile ) countFeature(MODULE_ID, "markerPlaced");
  return tile ?? null;
}

/**
 * Follow a party into its marker tiles: name, picture and color, so an edited party shows on every marker.
 * @param {object} party
 * @returns {Promise<void>}
 */
export async function syncMarkers(party) {
  for ( const {tile} of markersOfParty(party.id) ) {
    const update = {};
    // Tiles have a name since Foundry 14
    if ( tile.schema?.fields?.name && (tile.name !== party.name) ) update.name = party.name;
    if ( tile.texture?.src !== markerIcon(party) ) update["texture.src"] = markerIcon(party);
    const tint = markerTint(party);
    const current = tile.texture?.tint?.toString?.() ?? null;
    if ( (current ?? "").toLowerCase() !== (tint ?? "") ) update["texture.tint"] = tint;
    if ( Object.keys(update).length ) await tile.update(update);
  }
  refreshOverlay();
}

/**
 * Remove the marker tiles of a party, for example when the party is deleted.
 * @param {string} partyId
 * @returns {Promise<number>} How many tiles were removed.
 */
export async function removeMarkers(partyId) {
  const byScene = new Map();
  for ( const {scene, tile} of markersOfParty(partyId) ) {
    const list = byScene.get(scene.id) ?? [];
    list.push(tile.id);
    byScene.set(scene.id, list);
  }
  let removed = 0;
  for ( const [sceneId, ids] of byScene ) {
    const result = await game.scenes.get(sceneId)?.deleteEmbeddedDocuments("Tile", ids);
    removed += result?.length ?? 0;
  }
  return removed;
}

/**
 * Show a marker: view its scene (GM) and center the view on it.
 * @param {TileDocument} tile
 * @returns {Promise<boolean>} Whether the view moved.
 */
export async function showMarker(tile) {
  const scene = tile?.parent;
  if ( !scene ) return false;
  if ( canvas.scene?.id !== scene.id ) {
    if ( !game.user.isGM ) return false;
    await scene.view();
    for ( let i = 0; i < 40 && !(canvas.ready && canvas.scene?.id === scene.id); i++ ) await new Promise(r => setTimeout(r, 150));
  }
  if ( !canvas.ready ) return false;
  const center = tileCenter(tile, generation());
  await canvas.animatePan({x: center.x, y: center.y, duration: 400});
  return true;
}

/**
 * Select a marker in the tile layer, where the GM can scale and rotate it natively (GM).
 * @param {TileDocument} tile
 * @returns {Promise<void>}
 */
export async function selectMarker(tile) {
  if ( !(await showMarker(tile)) ) return;
  canvas.tiles.activate();
  tile.object?.control({releaseOthers: true});
}

/* -------------------------------------------- */
/*  Which markers are there                     */
/* -------------------------------------------- */

/**
 * Can this user see a marker: not hidden (the GM sees hidden ones) and its party is not secret.
 * @param {TileDocument} tile
 * @returns {boolean}
 */
function isShown(tile) {
  if ( tile.hidden && !game.user.isGM ) return false;
  if ( tile.object && (tile.object.visible === false) ) return false;
  if ( game.user.isGM ) return true;
  return !!findParty(partyIdOf(tile))?.visible;
}

/**
 * Is a token under a canvas point? Tokens win over a beacon below them.
 * @param {{x: number, y: number}} point
 * @returns {boolean}
 */
function tokenAt(point) {
  return canvas.tokens?.placeables.some(token => token.visible && token.bounds.contains(point.x, point.y)) ?? false;
}

/**
 * The canvas point of a pointer event, or null.
 * @param {{clientX: number, clientY: number}} event
 * @returns {{x: number, y: number}|null}
 */
function canvasPoint(event) {
  const point = globalThis.canvas?.canvasCoordinatesFromClient?.({x: event.clientX, y: event.clientY});
  return (Number.isFinite(point?.x) && Number.isFinite(point?.y)) ? point : null;
}

/**
 * The name of the active tool of the scene controls.
 * @returns {string}
 */
function activeTool() {
  return ui.controls?.tool?.name ?? "";
}

/**
 * Do the beacons take clicks right now? In every layer, but only with the select tool (or none): the creation tools of
 * walls, lights, drawings and the like must reach the map below.
 * @returns {boolean}
 */
function hitsActive() {
  if ( placing ) return false;
  return !activeTool() || (activeTool() === "select");
}

/**
 * May the user drag beacons: the GM, in whatever layer the beacons take clicks?
 * @returns {boolean}
 */
function canDragMarkers() {
  return game.user.isGM;
}

/* -------------------------------------------- */
/*  The HTML layer: names, tooltip, ghost       */
/* -------------------------------------------- */

/** The element that holds the names, the tooltip and the placement ghost. */
let overlay = null;

/** The names by tile id. */
const labels = new Map();

/** The screen sized badges by tile id, shown when a tile is too small to see in the overview of a big map. */
const badges = new Map();

/** The smallest size of a beacon on the screen. */
const MIN_SHOWN_PX = 32;

/**
 * @returns {HTMLElement}
 */
function ensureOverlay() {
  if ( overlay?.isConnected ) return overlay;
  overlay = document.createElement("div");
  overlay.id = "spb-overlay";
  const hud = document.getElementById("hud");
  if ( hud ) hud.after(overlay);
  else document.body.append(overlay);
  return overlay;
}

/** Remove the names, the hit areas and the ghost, for example when the scene is torn down. */
export function clearOverlay() {
  for ( const label of labels.values() ) label.remove();
  labels.clear();
  for ( const badge of badges.values() ) badge.remove();
  badges.clear();
  hits.clear();
  if ( hitLayer && !hitLayer.destroyed ) hitLayer.destroy({children: true});
  hitLayer = null;
  hideTooltip();
  removeGhost();
}

/** Draw the names and the hit areas again and put them where their beacons are. Call after any change of the beacons. */
export function refreshOverlay() {
  if ( !globalThis.canvas?.ready ) {
    clearOverlay();
    return;
  }
  const show = setting("markerLabel");
  const wanted = new Map(sceneMarkers().filter(isShown).map(tile => [tile.id, tile]));
  for ( const [id, label] of labels ) {
    if ( !show || !wanted.has(id) ) {
      label.remove();
      labels.delete(id);
    }
  }
  for ( const [id, tile] of wanted ) {
    if ( !show ) break;
    const party = findParty(partyIdOf(tile));
    let label = labels.get(id);
    if ( !label ) {
      label = document.createElement("div");
      label.className = "spb-label";
      ensureOverlay().append(label);
      labels.set(id, label);
    }
    const name = party?.name || tile.name || "";
    if ( label.textContent !== name ) label.textContent = name;
    label.style.setProperty("--spb-color", party?.color || "#e0a526");
    label.classList.toggle("spb-label-hidden", !!tile.hidden);
  }
  for ( const [id, badge] of badges ) {
    if ( wanted.has(id) ) continue;
    badge.remove();
    badges.delete(id);
  }
  for ( const [id, tile] of wanted ) syncBadge(id, tile);
  syncHits(wanted);
  positionOverlay();
}

/**
 * Create or update the badge of a beacon.
 * @param {string} id
 * @param {TileDocument} tile
 */
function syncBadge(id, tile) {
  let badge = badges.get(id);
  if ( !badge ) {
    badge = document.createElement("div");
    badge.innerHTML = "<img alt=\"\"/>";
    ensureOverlay().append(badge);
    badges.set(id, badge);
  }
  const party = findParty(partyIdOf(tile));
  const tint = party ? markerTint(party) : null;
  badge.className = "spb-ghost spb-badge spb-min" + (tint ? "" : " spb-custom");
  badge.classList.toggle("spb-label-hidden", !!tile.hidden);
  badge.style.setProperty("--spb-color", tint || "#e0a526");
  const src = party ? markerIcon(party) : tile.texture?.src;
  const img = badge.firstElementChild;
  if ( img.getAttribute("src") !== src ) img.setAttribute("src", src);
}

/** Put the names and badges where their beacons are now, cheap enough to run on every pan. */
export function positionOverlay() {
  if ( !globalThis.canvas?.ready ) return;
  for ( const [id, hit] of hits ) {
    const tile = canvas.scene.tiles.get(id);
    if ( tile && !hit.destroyed ) sizeHit(hit, tile);
  }
  const scale = canvas.stage.scale.x;
  for ( const [id, badge] of badges ) {
    const tile = canvas.scene.tiles.get(id);
    if ( !tile ) continue;
    const small = Math.max(tile.width, tile.height) * scale < MIN_SHOWN_PX;
    badge.hidden = !small;
    if ( !small ) continue;
    const point = screenPoint(tileCenter(tile, generation()));
    badge.style.transform = `translate(${Math.round(point.x - MIN_SHOWN_PX / 2)}px, ${Math.round(point.y - MIN_SHOWN_PX / 2)}px)`;
  }
  for ( const [id, label] of labels ) {
    const tile = canvas.scene.tiles.get(id);
    if ( !tile ) continue;
    const point = screenPoint(tileCenter(tile, generation()));
    const below = Math.max(halfHeightOf(tile) * scale, MIN_SHOWN_PX / 2);
    label.style.transform = `translate(${Math.round(point.x)}px, ${Math.round(point.y + below)}px) translate(-50%, 4px)`;
  }
}

/**
 * Where a canvas point is on the screen. Unlike canvas.clientCoordinatesFromCanvas this also holds right after a pan,
 * before the next frame has moved the stage.
 * @param {{x: number, y: number}} point
 * @returns {{x: number, y: number}}
 */
function screenPoint({x, y}) {
  return canvas.stage.toGlobal({x, y});
}

/**
 * Half the height of a tile as it stands on the canvas, turned or not.
 * @param {TileDocument} tile
 * @returns {number}
 */
function halfHeightOf(tile) {
  const rotation = (Number(tile.rotation) || 0) * Math.PI / 180;
  return Math.abs(Math.cos(rotation)) * tile.height / 2 + Math.abs(Math.sin(rotation)) * tile.width / 2;
}

/** The tooltip element, built on first use. */
let tooltip = null;

/** The marker the tooltip shows right now. */
let tooltipTileId = null;

/**
 * Show the tooltip of a beacon above it, clear of the beacon and its name.
 * @param {TileDocument} tile
 */
function showTooltip(tile) {
  if ( !tooltip?.isConnected ) {
    tooltip = document.createElement("div");
    tooltip.className = "spb-tooltip";
    ensureOverlay().append(tooltip);
  }
  if ( tooltipTileId !== tile.id ) {
    tooltipTileId = tile.id;
    const party = findParty(partyIdOf(tile));
    const name = party?.name || t("SPB.Notice.noParty");
    const members = (party?.members ?? []).map(id => game.actors.get(id)).filter(Boolean);
    const faces = members.slice(0, 6).map(actor => `<img src="${esc(actor.img)}" alt=""/>`).join("");
    const more = (members.length > 6) ? `<span class="spb-tooltip-more">+${members.length - 6}</span>` : "";
    const hint = t(canDragMarkers() ? "SPB.Marker.hintGM" : "SPB.Marker.hint");
    tooltip.style.setProperty("--spb-color", party?.color || "#e0a526");
    tooltip.innerHTML = `<strong>${esc(name)}</strong>`
      + (members.length ? `<span class="spb-tooltip-faces">${faces}${more}</span>` : "")
      + `<span class="spb-tooltip-hint">${esc(hint)}</span>`;
  }
  tooltip.classList.add("spb-tooltip-visible");
  // Above the beacon and centered on it, below the beacon and its name when there is no room above
  const point = canvas.clientCoordinatesFromCanvas(tileCenter(tile, generation()));
  const half = halfHeightOf(tile) * canvas.stage.scale.x;
  const width = tooltip.offsetWidth;
  const height = tooltip.offsetHeight;
  const left = Math.min(Math.max(point.x - width / 2, 8), window.innerWidth - width - 8);
  let top = point.y - half - height - 10;
  if ( top < 8 ) top = point.y + half + 40;
  tooltip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}

function hideTooltip() {
  tooltipTileId = null;
  tooltip?.classList.remove("spb-tooltip-visible");
}

/** The ghost of a marker that follows the pointer while it is placed or dragged. */
let ghost = null;

/**
 * Show or move the ghost, its center on a canvas point.
 * @param {{x: number, y: number}} center
 * @param {{src: string, tint: string|null, size: number}} [look]   Needed to create it.
 */
function moveGhost(center, look) {
  if ( !ghost?.isConnected ) {
    if ( !look ) return;
    ghost = document.createElement("div");
    ghost.className = "spb-ghost spb-badge" + (look.tint ? "" : " spb-custom");
    ghost.innerHTML = `<img src="${esc(look.src)}" alt=""/>`;
    if ( look.tint ) ghost.style.setProperty("--spb-color", look.tint);
    ghost.dataset.size = String(look.size);
    ensureOverlay().append(ghost);
  }
  const size = Number(ghost.dataset.size) * canvas.stage.scale.x;
  const point = screenPoint(center);
  ghost.style.width = ghost.style.height = `${Math.round(size)}px`;
  ghost.style.transform = `translate(${Math.round(point.x - size / 2)}px, ${Math.round(point.y - size / 2)}px)`;
}

function removeGhost() {
  ghost?.remove();
  ghost = null;
}

/* -------------------------------------------- */
/*  The hit areas on the canvas                 */
/* -------------------------------------------- */

/** The container of the hit areas on the interface layer of the canvas. */
let hitLayer = null;

/** The hit areas by tile id. */
const hits = new Map();

/** The last click on a beacon: {id, time}, two quick ones are a double click. */
let lastClick = {id: null, time: 0};

/** The running placement: {partyId, look, hint, catcher, onEnd}, or null. */
let placing = null;

/** The running drag of a beacon (GM): {id, offset, startX, startY, moved, center}, or null. */
let dragging = null;

/** The smallest size of a hit area on the screen, so a beacon on a huge map stays easy to hit. */
const MIN_HIT_PX = 36;

/**
 * Size a hit area: the tile, but never smaller than a finger on the screen.
 * @param {PIXI.Sprite} hit
 * @param {TileDocument} tile
 */
function sizeHit(hit, tile) {
  const scale = canvas.stage?.scale?.x || 1;
  const min = MIN_HIT_PX / scale;
  hit.width = Math.max(tile.width, min);
  hit.height = Math.max(tile.height, min);
}

/**
 * Create, move and remove the hit areas so there is one for every beacon the user can see.
 * @param {Map<string, TileDocument>} wanted
 */
function syncHits(wanted) {
  if ( !hitLayer || hitLayer.destroyed || !hitLayer.parent ) {
    hits.clear();
    hitLayer = new PIXI.Container();
    // The layers of the interface group sort by zIndex: the hit areas must lie above the token layer
    hitLayer.zIndex = 100000;
    canvas.interface.addChild(hitLayer);
  }
  for ( const [id, hit] of hits ) {
    if ( !wanted.has(id) ) {
      hit.destroy();
      hits.delete(id);
    }
  }
  for ( const [id, tile] of wanted ) {
    let hit = hits.get(id);
    if ( !hit || hit.destroyed ) {
      hit = new PIXI.Sprite(PIXI.Texture.WHITE);
      hit.alpha = 0.001;
      hit.anchor.set(0.5);
      hit.on("pointerover", () => {
        const doc = canvas.scene?.tiles.get(id);
        if ( doc && !dragging?.moved && !placing ) showTooltip(doc);
      });
      hit.on("pointerout", hideTooltip);
      hit.on("pointerdown", event => onMarkerDown(id, event));
      hitLayer.addChild(hit);
      hits.set(id, hit);
    }
    const center = tileCenter(tile, generation());
    hit.position.set(center.x, center.y);
    sizeHit(hit, tile);
    hit.angle = Number(tile.rotation) || 0;
    hit.cursor = (canDragMarkers() && !tile.locked) ? "grab" : "pointer";
  }
  updateHitModes();
}

/**
 * Switch the hit areas on or off for the current layer, tool and pointer. A token under the pointer wins over a beacon.
 * @param {{x: number, y: number}|null} [point]   The canvas point of the pointer, when known.
 */
function updateHitModes(point = null) {
  const active = hitsActive() && !(point && tokenAt(point));
  for ( const hit of hits.values() ) {
    if ( !hit.destroyed ) hit.eventMode = active ? "static" : "none";
  }
}

/**
 * Listen to the pointer on the canvas, once per canvas. Call on every "canvasReady".
 */
export function bindCanvas() {
  const stage = globalThis.canvas?.stage;
  if ( !stage ) return;
  stage.off("pointermove", onStageMove);
  stage.on("pointermove", onStageMove);
  refreshOverlay();
}

/**
 * Keep the hit areas in step with the layer, the tool and the token under the pointer, and move the placement ghost.
 * @param {FederatedPointerEvent} event
 */
function onStageMove(event) {
  const point = canvasPoint(event);
  if ( placing ) {
    if ( point ) moveGhost(snap(point, event.shiftKey), placing.look);
    return;
  }
  updateHitModes(point);
}

/**
 * A left click on a beacon: two quick ones open the party, one starts a drag for the GM.
 * @param {string} id
 * @param {FederatedPointerEvent} event
 */
function onMarkerDown(id, event) {
  if ( event.button !== 0 ) return;
  const tile = canvas.scene?.tiles.get(id);
  if ( !tile ) return;
  event.stopPropagation();
  hideTooltip();
  const now = performance.now();
  if ( (lastClick.id === id) && ((now - lastClick.time) < 600) ) {
    lastClick = {id: null, time: 0};
    void openParty(partyIdOf(tile));
    return;
  }
  lastClick = {id, time: now};
  if ( !canDragMarkers() || tile.locked || event.altKey || event.ctrlKey || event.metaKey
    || !tile.canUserModify(game.user, "update") ) return;
  const point = canvasPoint(event);
  if ( !point ) return;
  const center = tileCenter(tile, generation());
  dragging = {id, offset: {x: center.x - point.x, y: center.y - point.y}, startX: event.clientX, startY: event.clientY,
    moved: false, center: null};
  window.addEventListener("pointermove", onDragMove, true);
  window.addEventListener("pointerup", onDragEnd, true);
}

/**
 * @param {PointerEvent} event
 */
function onDragMove(event) {
  if ( !dragging ) return;
  if ( !dragging.moved ) {
    if ( Math.hypot(event.clientX - dragging.startX, event.clientY - dragging.startY) < 5 ) return;
    dragging.moved = true;
    hideTooltip();
  }
  const tile = canvas.scene.tiles.get(dragging.id);
  const point = canvasPoint(event);
  if ( !tile || !point ) return;
  const center = snap({x: point.x + dragging.offset.x, y: point.y + dragging.offset.y}, event.shiftKey);
  const party = findParty(partyIdOf(tile));
  moveGhost(center, {src: tile.texture?.src ?? markerIcon(party), tint: markerTint(party),
    size: Math.max(tile.width, tile.height)});
  dragging.center = center;
}

/**
 * @param {PointerEvent} event
 */
async function onDragEnd(event) {
  window.removeEventListener("pointermove", onDragMove, true);
  window.removeEventListener("pointerup", onDragEnd, true);
  const drag = dragging;
  dragging = null;
  removeGhost();
  if ( !drag?.moved || !drag.center ) return;
  const tile = canvas.scene?.tiles.get(drag.id);
  if ( !tile ) return;
  const {x, y} = positionForCenter(drag.center, tile, generation());
  await tile.update({x: Math.round(x), y: Math.round(y)});
  countFeature(MODULE_ID, "markerMoved");
}

/* -------------------------------------------- */
/*  Placement                                   */
/* -------------------------------------------- */

/**
 * Start placing a beacon: the next left click on the map sets it, Escape or a right click cancels.
 * @param {string} partyId
 * @param {object} [options]
 * @param {Function} [options.onEnd]   Called with true when a beacon was set, false when it was cancelled.
 * @returns {boolean} Whether the placement started.
 */
export function startPlacement(partyId, {onEnd} = {}) {
  if ( !globalThis.canvas?.ready ) {
    ui.notifications.warn(t("SPB.Notice.noCanvas"));
    return false;
  }
  const party = findParty(partyId);
  if ( !party ) return false;
  cancelPlacement();
  const hint = document.createElement("div");
  hint.className = "spb-placing-hint";
  hint.innerHTML = `<i class="fa-solid fa-location-crosshairs"></i> <span>${esc(t("SPB.Marker.placing", {name: party.name}))}</span>`;
  ensureOverlay().append(hint);

  // One big hit area takes the clicks, so the click that sets the beacon does not also act on the map
  const rect = canvas.dimensions.rect;
  const catcher = new PIXI.Sprite(PIXI.Texture.WHITE);
  catcher.alpha = 0.001;
  catcher.position.set(rect.x, rect.y);
  catcher.width = rect.width;
  catcher.height = rect.height;
  catcher.eventMode = "static";
  catcher.cursor = "crosshair";
  catcher.on("pointerdown", event => {
    event.stopPropagation();
    if ( !placing ) return;
    if ( event.button === 0 ) {
      const {partyId: id, onEnd: done} = placing;
      const point = canvasPoint(event);
      endPlacement();
      if ( point ) void placeMarker(id, snap(point, event.shiftKey)).finally(() => done?.(true));
      else done?.(false);
    } else if ( event.button === 2 ) {
      cancelPlacement();
    }
  });
  catcher.zIndex = 100001;
  canvas.interface.addChild(catcher);

  placing = {partyId, onEnd, hint, catcher,
    look: {src: markerIcon(party), tint: markerTint(party), size: defaultMarkerSize(canvas.scene)}};
  hideTooltip();
  updateHitModes();
  window.addEventListener("keydown", onPlaceKey, true);
  return true;
}

/** Cancel a running placement. */
export function cancelPlacement() {
  if ( !placing ) return;
  const {onEnd} = placing;
  endPlacement();
  onEnd?.(false);
}

/** Take down the hint, the ghost and the click catcher of a placement. */
function endPlacement() {
  if ( !placing ) return;
  placing.hint?.remove();
  if ( placing.catcher && !placing.catcher.destroyed ) placing.catcher.destroy();
  placing = null;
  removeGhost();
  window.removeEventListener("keydown", onPlaceKey, true);
  updateHitModes();
}

/**
 * @param {KeyboardEvent} event
 */
function onPlaceKey(event) {
  if ( event.key === "Escape" ) {
    event.preventDefault();
    event.stopPropagation();
    cancelPlacement();
  }
}

/**
 * Is a placement running?
 * @returns {boolean}
 */
export function isPlacing() {
  return !!placing;
}

/**
 * The hooks that keep the names and the hit areas in place. Call in "init".
 */
export function registerMarkerHooks() {
  Hooks.on("canvasReady", () => bindCanvas());
  Hooks.on("canvasTearDown", () => {
    cancelPlacement();
    clearOverlay();
  });
  Hooks.on("canvasPan", () => positionOverlay());
  for ( const name of ["createTile", "updateTile", "deleteTile"] ) {
    Hooks.on(name, tile => {
      if ( tile.parent?.id === canvas.scene?.id ) refreshOverlay();
    });
  }
  // A tool or a layer was chosen: the beacons take clicks only in the token layer with the select tool
  Hooks.on("renderSceneControls", () => {
    if ( canvas?.ready ) updateHitModes();
  });
  Hooks.on("updateSetting", changed => {
    if ( changed.key === `${MODULE_ID}.parties` || changed.key === `${MODULE_ID}.markerLabel` ) refreshOverlay();
  });
}
