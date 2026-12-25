# Sephral’s Party Beacon: Manual

A beacon on the map marks the party. Double click it and the party window opens with the members, the group inventory, the treasury and a note. The GM builds the parties in the party manager and decides what the window shows of each member. The inventory and the treasury come from the Loot Ledger module when it runs.

## Parties

A party has a name, an icon, a color, a list of members (actors of the world), notes and a switch *Visible to players*. The GM creates, edits and deletes the parties in the party manager: the flag in the token controls on the left, or *Manage parties* in the module settings.

* **Look:** pick one of eight drawn icons (flag, campfire, tent, crossed swords, shield, compass, wagon, ship) or your own picture, and one of eight colors or any color you like. The icon takes the color of the party, a picture of your own stays as it is.
* **Members:** tick the actors of the party. The list starts with the player characters, *All actors* shows every actor, and the search field narrows it down.
* **Visible to players:** a party that is not visible stays a secret. Players do not see it in the picker, its beacons stay invisible to them and they cannot open it. Use it for an enemy band or a group the players have not met.

Several beacons can mark one party, for example the camp, the meeting place and the last known position. Each beacon is a normal Foundry tile.

## Beacons on the map

Choose *Place beacon on the map* in the party manager. The manager steps aside, a ghost of the beacon follows the pointer, and the next left click sets it and closes the manager. A right click or Escape cancels and brings the manager back. The beacon snaps to the grid like a core tile, hold Shift to place it freely. A new beacon is about a twentieth of the scene wide, so it fits a battle map as well as a world map.

* **Open:** double click the beacon, or use the flag in the token controls. Players with exactly one visible party open it straight away, with several they pick one first.
* **Move (GM):** with the select tool active in any layer, drag the beacon. It snaps to the grid, Shift moves it freely. Lock the tile in its settings to keep it from moving.
* **Scale and turn (GM):** the beacon is a native tile. *Select* in the Info tab of the party window activates the tile layer and selects it, where you drag the corners and turn it as with any tile.
* **Hide:** hide the tile like any tile, players neither see it nor its name.
* **Tooltip:** rest the pointer on a beacon to see the name, the faces of the members and what you can do with it.
* **Names:** the name of each party stands under its beacon. Turn it off with the setting *Show names on the map*.

A beacon takes clicks in every layer as long as the select tool is active. With a creation tool (walls, lights, drawings and the like) it does not get in the way of the map. On a huge map zoomed far out the click area never gets smaller than 36 pixels. A token on top of a beacon always wins the click. A tile edited by the GM carries the name of the party, the picture and the color follow the party when you save it. Without an active scene the placement does nothing, open a scene first.

## Party window

The party window has four tabs and a line at the top with the icon, the name, the number of members and the party fund.

* **Members:** one card per member, see *Member display* below. A click on the portrait or the name opens the character sheet, the target button shows the token on the map and pings it. At the top a bar shows the health of the whole party and one line tells who is down, who is hurt or badly hurt and how many conditions are active. In a system with penalties below certain shares of the health it names those shares instead, for example *Below a third*. *Party order* and *Lowest health first* sort the cards, the two small buttons switch between the detailed and the compact view. Both are your own choice, other players keep theirs.
* **Inventory:** the party inventory with its worth, and the loot that is not shared yet. Unidentified items show under their cover, the way the Loot Ledger shows them. A button opens the Loot Ledger.
* **Treasury:** the party fund in the currency of your game system, the coins of the loot, and the latest bookings of the Loot Ledger.
* **Info:** the notes of the party, see *Notes* below, and the beacons of the party on all scenes. *Show* centers the view on a beacon, the GM can also jump to its scene. *Select* is for the GM.

The title bar of the window has *Edit* and *Customize members* for the GM. Open windows follow changes of the party, the members, the Loot Ledger and the beacons by themselves.

## Notes

The Info tab is a small quest log for the party, in the spirit of Sephral’s Player Notes. The GM writes the notes, the players read the ones shared with them.

* **New note:** a title, a text, a status, a priority, tags and the tick *Players of this party can read this note*. The text keeps its line breaks. Drag an actor, a journal or any document into the text, or write `@UUID[...]{name}` yourself, and it shows as a link.
* **Status:** *Open*, *Next session*, *Done* and *Archived*. The tabs at the top list them with their counts, *Open* holds the open notes and the ones planned for the next session. Four buttons on each card change the status: the check mark for done, the bookmark for the next session, the box for the archive.
* **Priority:** low, normal, high and urgent. The most urgent notes come first and carry a colored edge.
* **Search and tags:** the search field and the tag filter narrow the cards of the tab you look at.
* **Long notes** fold after a few lines, *Show more* opens them. A done note is struck through.
* **Duplicate and delete:** the buttons on the card. A copy starts open.
* **Players** see only the notes shared with them and cannot change anything. A note you keep to yourself is hidden in their window.

The notes are saved in the party, in the world. Foundry sends world data to every browser, so a player who opens the browser console could still read a note that is hidden in the window. Keep real secrets out of the notes.

## Member display

*Customize members* (in the Members tab, the title bar of the party window, or the module settings) opens the window that decides what each member card shows. Every game system has a preset, and a change is saved at once.

* **Show:** switch a field on or off.
* **Order:** the arrows move a field up or down. Bars come first, then dots, then the small tags.
* **Who sees it:** *Everyone*, *Owner and GM* or *GM only*, per field. The GM always sees everything. A player who is not an owner of a character sees only what you allow for everyone.
* **Reads:** the value the field reads on the actor you choose at the top, so you see what it does before it goes on the screen.
* **Add your own field:** give it a name, choose how it is shown (a bar, dots, a number or a text), pick an icon and type the data path of the value, for example `system.attributes.hp`. The list offers the paths the actor has. A bar needs a path to a value with a maximum, dots too. A hint tells you at once whether the actor has something at that path.
* **Reset to preset:** brings back the fields of the preset.

The presets:

| System | Fields |
| --- | --- |
| D&D 5e | hit points, level and class, armor class, spell slots, conditions, death saves, inspiration, exhaustion. Off at first: passive Perception, speed, spell save DC, hit dice |
| Pathfinder 2e and Starfinder 2e | hit points, level, armor class, conditions, hero points, focus points. Off at first: Perception, saving throws, class DC |
| Pathfinder 1e | hit points, level, armor class, conditions, nonlethal damage. Off at first: Perception, CMD, saving throws |
| Tormenta20 | hit points, level, defense, mana, conditions. Off at first: initiative, Perception |
| Savage Worlds | wounds, fatigue, bennies, Parry, Toughness, conditions. Off at first: power points, rank |
| Daggerheart | hit points, stress, hope, armor, evasion, level, conditions |
| Crucible | health, level, physical defense, conditions, morale, wounds. Off at first: action, focus, heroism, madness |
| Pathfinder 1e, Call of Cthulhu, Shadowdark, Fabula Ultima | the main values of the system, taken from the data paths of the systems and not tested in a live game yet |
| Any other system | the first two resource bars of the token and the conditions |

Systems add and change their data over time. A field that finds nothing on an actor simply stays out, and you can point your own field at the new path.

## Loot Ledger

The inventory and the treasury tabs read the Loot Ledger module. Without it, or before its first run, the two tabs show a short hint. The module is recommended, not required: Sephral’s Party Beacon works on its own, the party window only loses the two tabs. Names, pictures and amounts come from the Loot Ledger itself, so the window shows what the Loot Ledger shows. The module only reads and never changes the inventory or the fund.

## Settings

All options are in *Game Settings → Configure Settings → Sephral’s Party Beacon*. The gear in the title bar of every window of the module opens them directly.

| Setting | What it does |
| --- | --- |
| Show names on the map | Writes the name of each party under its beacon (GM, default on) |
| Manage parties | Opens the party manager, create, edit and delete the parties and place their beacons (GM) |
| Customize members | Opens the member display, what the party window shows of each member (GM) |
| Run self test | Checks the settings, the party model, the beacon geometry, the member fields and the texts, and reports to the GMs |
| Save debug file | One file about all of Sephral’s modules for bug reports (GM), see [Debug file](#debug-file) |

The parties (with their notes) and the member fields live in hidden world settings, the two windows are their editors. The view and the order of the members are kept per user in the browser.

## Usage statistics

The module can take part in a small usage report shared by all of Sephral’s modules. Nothing is counted or sent until the GM agrees: shortly after the world starts, the active GM is asked, and the question comes back at every start until there is an answer. The answer counts for all of Sephral’s modules in the world. *Share usage statistics* in the module settings turns the report on or off at any time.

With the GM’s consent only the active GM’s browser counts, and it sends at most one report a day. For Sephral’s Party Beacon it holds:

* on how many of the last 30 days the module was used
* how often the GM opened a party, placed, moved or showed a beacon, opened the party manager or the member display, saved or deleted a party, changed the member fields, added an own field, wrote or changed a note, opened a member sheet and showed a token
* the setting *Show names on the map*
* where errors occur in the module code: file, line, error type and whether the error arose in the module itself, in Foundry, in the game system or in another module, never the error message or the name of another module

No names, no party data and no world content are sent.

## Module tools

When Sephral's modules bring more than two tools, one button in the token controls on the left collects them: *Sephral’s Module Tools* (grid icon). A click opens a small window that lists every tool by name, sorted into categories. With many modules it has a tab for each category, a search and the tools used last. It only shows what this user may use.

The star behind a name keeps a tool in the bar, right below the button, and another click takes it out again. Every user decides this for themselves. Until then a few tools are chosen. Switches that show a state, for example a running recording, always stay in the bar, and so do the buttons of all other modules.

Arrow keys move through the list, Enter opens a tool and Escape closes the window. With one or two tools there is no such button, and the modules keep their own buttons in the bar.

## Debug file

For bug reports, the GM saves one file about all of Sephral’s modules in this world: *Save debug file* in the module settings, or *Save Debug File (Sephral’s Modules)* in the context menu of a chat message. It holds the versions of Foundry, the system and the active modules, the settings of the modules and what they recorded, for Sephral’s Party Beacon the parties with their name, member count, icon and note length, how many beacons they have and whether the Loot Ledger runs. No token values are copied. Macros call `game.modules.get("sephrals-party-beacon").api.selfTest()` for the self test.

It starts with a short summary and also lists where the world runs, the errors and warnings of the session from every source and the core and system settings the module depends on. The file contains chat text, whispers and error messages. Check it before you share it.

## Sephral’s Modules

The first button in the module settings, *Sephral’s Modules* (GMs only), opens one window for all of Sephral's modules in the world: the version, self test, settings, manual and demo video of each, a button that switches on an installed module that is off (Foundry then reloads the world for everyone), and the debug file. Below, *More from Sephral* lists other modules that fit the game system of the world, shown only after a click, each with its demo video and an *Install* button. Foundry installs modules only on its setup screen, so the button copies the module's link (manifest URL) and shows the steps with a short clip. When the GM launches the world again, the window opens once with the new module and its *Enable* button. The list is part of the module. Only a video you start is loaded, from the module page on GitHub. If the GM agreed to the usage statistics, the window also counts how it is used: opened, the other modules shown, a video or install link of one of them, a module installed or switched on from it. It never records which module.

## Storage

* The parties are kept in a hidden world setting, one list for the whole world, with their notes, and so are the member fields. Back up the world to keep them.
* The beacons are tiles on the scenes, they are part of the world like any other tile.
* Nothing is written to files.

## Compatibility

* Foundry VTT 13 and 14, any game system. Tested with Foundry 14.371 and, for the presets, D&D 5e 6.1.2, Pathfinder 2e 8.7.2, Savage Worlds 6.0.4, Daggerheart 2.13.4 and Crucible 0.12.0.
* The Loot Ledger module is recommended for the inventory and the treasury tabs, the module works without it.
* Tiles have a name since Foundry 14. On Foundry 13 the beacon has no name of its own, the party carries it.

## API

`game.modules.get("sephrals-party-beacon").api`:

| Function | Does |
| --- | --- |
| `open(partyId)` | Opens the party window of a party |
| `openManage(options)` | Opens the party manager, `{playerMode: true}` for the player picker |
| `parties()` | The parties of the world, cleaned |
| `isLootLedgerActive()` | Whether the Loot Ledger module runs |
| `runSelfTest(options)` | The self test (GM), `{report: false}` without the chat message |
| `saveDebugFile()` | Saves the debug file (GM) |
| `samples()` | Lists the sample windows with made-up data |

The sample windows show the party window, the party manager and the member display with a made-up party and actors that exist only in memory. They create no tile, change no scene and save nothing, buttons that would change something only say that they do nothing.
