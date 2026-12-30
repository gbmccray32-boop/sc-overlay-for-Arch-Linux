# ArchVerse development continuity

This file is the canonical human-maintained project handoff. Update it whenever the verified
baseline, current target, field result, open problem, or next step changes.

## Evidence labels

- **Automated verified:** Repository checks or CI completed successfully.
- **Packaged verified:** The artifact exists and its checksum was verified.
- **Field verified:** Gabe ran the build with Star Citizen and supplied observations or a runtime log.
- **Unverified:** The behavior or artifact has not passed the required evidence level.

Do not convert one label into another without new evidence.

## iPad2 fleet models and live Flight MFD telemetry

Flight MFD selects one of 14 local FleetYards models by CIG ship identity.
These cover the 13 exported fleet entries and the C1 Spirit seen in live telemetry.
Gabe clarified that permission applies to all ships on FleetYards for this
personal dashboard. Each selected hull links to its FleetYards page and shows
CIG attribution. The hulls are translucent white and the assets stay in the
local profile. The Merchantman replaces the schematic, the M60 replaces the
M50 reference, and the exact 600i Explorer keeps its own identity when the
class is shared with Touring.

Flight MFD uses the SDK's optional sea-level altitude to determine if there
is a planetary reference. When present, the hull follows compass heading and
the speed-derived climb angle. When absent, the hull remains level facing
000° and the reported heading readout is unavailable.

**Field verified:** Gabe confirmed the local translucent Liberator and both credits
on physical iPad2. Front filled independently while Aft stayed empty. The opposite
group test showed Front, Aft, and Left at zero while Right stayed full. Right and
Left also changed independently.

**Automated verified:** iPad2 uses a paired, client-restricted server-sent event
stream on the local HTTPS listener. Telemetry is emitted when CIG delivers a frame,
with a polling fallback. A paired browser measured 19.5 shield updates per second
from a 20 Hz fixture and verified all four faces, linked credit, and local model
switching. The direct Star Citizen under Wine sample measured 19.1 frames per
second. The deployed stream returned 403 to an unapproved source. The fleet update
passed all 23 tablet tests and the paired browser verified 14 local hulls and links,
independent shields, and a 127° heading and 30° climb returning to level 000° when
altitude disappeared. The fixture measured 19.5 updates per second. The live C1
reported a 50° near-planet heading at 4,078 m. Physical Safari cadence remains
unmeasured. A separate browser test received all 80 heading changes with shield values held constant, measuring 18.5 heading
redraws per second across the test window from the nominal 20 Hz stream.

The 3D hull now rotates on a separate composited layer. The heading transition
spans 65 ms and takes the short path across 000° while shields still draw on
telemetry arrival. Missing planetary reference resets the hull immediately to
000°. The paired browser observed intermediate frames and the correct transition
from 359° to 001°, checked the space reset and independent shield colors, and
measured 19.1 heading redraws per second from the nominal 20 Hz stream. All 23
tablet tests passed.

**Live telemetry verified:** The C1 Spirit turned from 038° through north to
342° with planetary altitude present. On departure the last planet-relative
reading was 346° at 78,301 m, then both heading and altitude were unavailable
for at least 40 consecutive live frames.

**Field verified:** Gabe confirmed that in Safari on physical iPad2, the C1
hull turned smoothly near the planet and pointed straight up at 000° on
returning to space.

The game's runtime action list exposes shield power on, off, and toggle. It
exposes no per-face strength allocation action. The iPad2 dashboard remains
read-only.

## Preview 10 local tablet and Twitch field checks

- **iPad2:** Mission Brief opens the Mission & Blueprint Tracker. Safari
  displayed Latest Missions and Total Collected after the expanded view
  was fixed to scroll past the blueprint thumbnails.
- **iPad3:** A tap in Safari changed the exterior light in Star Citizen
  and the Ship Controls MFD displayed success.
- **Twitch Chat on Release 31:** Open Twitch launched activation and chat
  loaded after sign-in. On workspace 2, releasing F preserved text input
  and moving the pointer off the card returned keyboard focus to the game.
- **Open issue:** Under the new runner, the overlay falls behind Star
  Citizen. A live Hyprland snapshot showed the game in a separate
  workspace and in fullscreen mode, while the floating overlay cards
  were grouped on another workspace. Same-workspace stacking on the
  new runner still requires verification.

## Hauling ship catalog update check

`.github/workflows/ship-catalog-check.yml` runs daily once deployed on the default
branch, and can also be dispatched manually. It compares the LIVE build reported
by RSI Status with the original developer's ship catalog at a pinned GitHub
commit, validates the cargo grids, and uploads a diff report. A matching newer
catalog is staged for review, with its source and SHA-256. The workflow has
read-only repository permissions.

**Live check:** RSI reports `4.10.3-live.13165946`. Upstream commit
`fe0ebc3670db78cc2c9f3239d5bbedae7d040758` provides a valid
`4.10.2-LIVE.12913470` catalog, so the check reported waiting for LIVE data
and staged no catalog. Fixture checks confirmed version gating, validation of
the 155 bundled ships, and rejection of an invalid cargo capacity.

**Next:** Deploy the scheduled check, then review the first matching candidate
and test representative Stow fits before enabling an approved catalog feed.
Release 21 remains the Omarchy baseline.

## Preview 10 Release 29 — Stable overlay card identities

Based on the SHA-256-verified Release 28 package. Live Hyprland inspection
showed Chat mapping as `ArchVerse Widget [chat]`, while five other cards
mapped as `ArchVerse Widget` and SC Feed mapped as `SC Feed`. The document
title could replace the stable BrowserWindow title before the first map.

The local Hyprland rule and the packaged setup helper match both stable card
identities and the known legacy card titles within the ArchVerse class. The
widget manager preserves the native title before and after page loads while
leaving document titles intact. Setup and Configuration remain normal windows
with their window controls.

**Desktop verified:** Hyprland reloaded without errors. All seven live card
identities matched and their title-control areas showed no compositor buttons.
The existing app session stayed open.

**Automated verified:** Widget foundation and focus handoff tests passed. The
real Electron fixture verified the native title survived document-title
changes and checked click-through, dragging, resizing, and saving layout.

**Packaged verified:** Release 29 contains the updated manager and setup
helper, and the payload and package checksums passed. The Release 29 package
was not installed over the live app. Next: field-test Release 29 in game.

## Preview 10 Release 28 — Hyprland choice in First-time setup

Based on the checksum-verified Release 27 payload. The existing setup wizard
offers to hide title bars on ArchVerse cards in Hyprland, including Omarchy.
The package helper checks for a supported user config and skips the prompt if
the rule already exists. Keeping title bars leaves the config untouched.
Accepting adds the card-only rule and backs up the prior config. Lua configs
also disable Hyprbars on matching card windows when that plugin is loaded.

**Automated verified:** Five isolated wizard/helper checks passed for accept,
decline, existing rule, non-Hyprland, and both tested Hyprlang syntaxes (the
existing rule was verified by reopening setup after acceptance). The generated
Lua passed `luac -p`, and the generated Electron main passed `node --check`.

**Packaged verified:** Release 28 contains both the wizard module and its
internal helper. The payload manifest and final package SHA-256 passed.
Interactive verification of the packaged wizard on a fresh Hyprland login
remains pending.

## Preview 10 Release 27 — Omarchy card title bars

Based on the checksum-verified Release 26 payload. A fresh package install
on a system with Omarchy’s Hyprland title bar plugin prints the opt-in
`archverse-setup-omarchy` command. The command backs up the desktop user's
Hyprland Lua config and adds a rule specific to the ArchVerse card window
class and initial title.

**Automated verified:** Hyprland reloaded with no configuration errors.
Two XWayland fixtures using the actual ArchVerse window class showed that the
card had no title bar while a regular window retained one. Two setup runs on
a disposable config added one rule and preserved a copy of the original.

**Packaged verified:** The internal Release 27 Arch package passed SHA-256
verification. The package contains the executable helper and fresh-install
message. The actual ArchVerse card display during Star Citizen gameplay
remains unverified. The local Hyprland rule is already applied.

## Preview 10 Release 26 — Intentional quit recovery

Based on the verified Release 25 package and local branch
`agent/candidate19-preview10-omarchy` at `1bbbf326431bd4d32423e14e8fc617c693276481`.
Release 25 crashed with SIGTRAP while shutting down after Electron lost its
GPU and network helpers. The launcher treated exit 133 as a runtime failure and
started a software Safe Mode instance. The core was truncated.

Release 26 writes a per-launch marker before intentional quit. A marked
nonzero exit ends the launcher. Unmarked failures retain the existing Safe
Mode retry. Tests through the packaged launcher simulated both outcomes for
exit 133 and passed. The capture payload is identical to Release 25.
The Arch package is in `Preview 10 Intentional Quit Recovery`. Next: verify
the tray quit with active OCR on Omarchy.

## Preview 10 Release 25 — Explicit OCR calibration

Built from verified Release 24 on `agent/candidate19-preview10-omarchy` at
`1bbbf326431bd4d32423e14e8fc617c693276481` plus local changes.
Release 24 field logs showed Resource OCR auto-saves when dragging the outline.
The final saved crop covered over half the screen in both dimensions. The log
reported a 2150×1301 acquisition crop, empty results, and approximately 1.1 seconds
per OCR read through the Electron display fallback. The previously used tighter
resource crop was restored in the live profile after backing up config.json.
The saved refinery region was preserved.

Release 25 requires explicit apply for either OCR outline and rejects outlines
outside the captured display. Native focus/manager checks and generated
handler tests passed. The packaged capture payload is byte-identical to
Release 24. In-game signature and callout recovery remains unverified.
Package: `Preview 10 Explicit OCR Calibration`.

## Preview 10 Release 24 — Focus until pointer exit

Built from Release 23 on `agent/candidate19-preview10-omarchy` at
`1bbbf326431bd4d32423e14e8fc617c693276481` plus local changes.
A focused Arrange card retains interaction after F-up until pointer exit.
Journal title, body, and Type mode share one keyboard focus session.
The activation key's repeats are suppressed and a subsequent F types normally.
Journal returns focus on pointer exit, Escape, or Done.

**Automated verified:** Native focus and widget manager tests passed. A check
against packaged handlers passed for Journal activation repeat suppression,
normal F typing after key-up, and focus restoration on pointer exit.
**Packaged verified:** Release 24 and its payload manifest passed in
`Preview 10 Focus Until Pointer Exit`. Release 23 remains installed.
**Next:** Install Release 24 and verify both Journal fields and focus release
over Star Citizen on Omarchy.

## Preview 10 Release 23 — Refinery, Journal and drag release

Built from verified Release 22 on `agent/candidate19-preview10-omarchy` at
`1bbbf326431bd4d32423e14e8fc617c693276481` plus local changes. The refinery
uses its own saved region through the Mining Scanner gear. Journal text fields
can take keyboard focus after a held-F click. Escape or focus loss ends editing.
The drag and resize handlers ignore a stale end from another card and retain
the last position applied during movement.

**Release 22 field log:** Refinery OCR reported zero lines in the default crop.
Logged card drags landed at the requested coordinates with no evidence of a grid.
**Automated verified:** Native focus and widget manager tests passed. Packaged
handlers passed checks for independent refinery saving, Journal Escape and
focus restoration, and unrelated drag-end rejection.
**Packaged verified:** Release 23 and its payload manifest passed in
`Preview 10 Refinery Journal and Drag`. Release 22 remains installed.
**Next:** Install Release 23, then verify Journal typing, an active Refinement
Center job with a calibrated outline, and dragging multiple cards across displays.

## Preview 10 Release 22 — Tray Quit repair

The installed Release 22 Electron process remained registered in the tray after
emitting Quit. Electron stopped processing its in-process timeout during shutdown.
The Preview 10 launcher now provides a per-launch marker. A separate watchdog
allows graceful cleanup, then ends the same Electron process after 2.5 seconds
if it is still alive. The launcher handles that marked exit without a Safe Mode
retry.

**Desktop verified on Omarchy:** A user-local launcher for the installed Release 22
starts the patched app from the app menu. With a disposable ArchVerse profile,
the tray Quit action removed the D-Bus tray item and left no bundled Electron
processes. The local launcher falls back to the packaged launcher when the
installed main program changes.

**Automated verified:** The packaging template emitted the tested Quit handler
and ignored duplicate clicks. The wrapper preserved ordinary failures and
unmarked status 137, and accepted a marked status 137 as intentional shutdown.
Shell and JavaScript syntax checks and `git diff --check` passed.
The full package build and in-game quit with active OCR are unverified.

## Preview 10 Release 22 — Monitor layout restore

Based on the verified Release 21 package and local branch
`agent/candidate19-preview10-omarchy` at
`1bbbf326431bd4d32423e14e8fc617c693276481`. Native widgets store the
display and display-relative position. On first map, the manager reapplies
the saved position after XWayland placement and avoids saving transient
startup coordinates. Existing layouts with desktop coordinates still load.

**Automated verified:** Widget manager and native focus tests passed.
A temporary XWayland widget reopened twice at the exact saved coordinates
on a different physical display from the pointer, testing both the legacy
layout and the new display-aware layout.
**Packaged verified:** Release 22 Arch package and its inner manifest passed
in `Preview 10 Monitor Layout Restore`. Release 22 is installed on Omarchy.
**Field verified on Omarchy:** On December 5, 2026, Gabe confirmed that all
widgets returned to their last saved positions after quitting and reopening
Release 22. Use Release 22 as the layout baseline for the upstream port.

## Preview 10 Release 21 — XWayland card targeting

Built from the verified Release 20 package on
`agent/candidate19-preview10-omarchy` at base commit
`1bbbf326431bd4d32423e14e8fc617c693276481` with local changes.
The Release 20 field log shows physical F-down/up and widget input transitions
but no arrange focus request. Release 21 adds the existing X11 root pointer
as a second hit-test source and logs the first missed target per F hold.
**Automated verified:** Native focus and widget manager tests passed.
**Packaged verified:** Release 21 installed from `Preview 10 XWayland Card Targeting`;
all 1,889 package files were present.
**Field verified on Omarchy with normal Wine/XWayland:** Gabe reported passing
the requested held-F retests. The Electron log records widget focus acquisition,
return to the game beyond a widget, and a subsequent focus acquisition before
F release. It also records one accepted refinery job. The log cannot independently
verify visual appearance or each gesture.
Release 21 is the Omarchy baseline for upstream comparison. Gamescope remains
an opt-in compatibility test, and cross-distro checks remain separate gates.
**Next:** Compare and pin the upstream changes for an isolated test build.

## Preview 10 Release 20 — Held-F handoff between cards

Built from the checksum-verified Release 19 Arch package on
`agent/candidate19-preview10-omarchy`, base commit
`1bbbf326431bd4d32423e14e8fc617c693276481`, with local changes and the same upstream pin.
Omarchy with Wine/XWayland is the primary field target. Gamescope is opt-in,
with direct Gamescope PipeWire preferred when a Gamescope session is in use.

**Release 19 field evidence:** The first card acquired focus, then the log
recorded a pointer boundary exit and external focus changes. The focus helper
ended interaction after a boundary exit even though physical F was still held.

**Automated:** Native focus and widget manager tests passed. Focus tests cover a
second widget acquiring focus within the same F hold, retaining an active drag
through a boundary miss, and avoiding focus restoration over an unrelated app.
Release 20 keeps watching for the next card after a normal boundary exit.

**Next field test:** Move one card, release the mouse button while keeping F
held, cross a gap, then drag a second card over Star Citizen in normal gameplay.
Release F and confirm clicks pass through. Package: `Preview 10 Held F Card Handoff`.

## Preview 10 Release 19 — Card fit and arrange

Built on the verified Release 18 portable artifact. The branch remains
`agent/candidate19-preview10-omarchy` at base commit
`1bbbf326431bd4d32423e14e8fc617c693276481`, with local changes and the same upstream pin.
Event Tracker fills its frame. Mission Tracker applies the native fade to its
background, including under AMD-lite CSS. SC Feed maps in Arrange even when
disabled, and leaves Arrange with the saved visibility preference intact.
Native Arrange explicitly focuses the card renderer, adds a scoped X11
activation fallback, and can use the mapped Gamescope pointer after verified focus.

**Field evidence from Release 18:** Dragging worked over Star Citizen with Escape
or mobiGlas open, and failed with gameplay holding the cursor. The supplied log
shows 272 sampled X11 numeric reads without a usable signature, typically empty
or unrelated HUD text in the 580×280 acquisition crop, and one local commit
timeout. No logged signature classification explains the reported misses.
Capture, OCR, and sidecar payloads are byte-identical to Release 18.

**Automated verified:** Native focus and widget manager tests passed. The
Electron XWayland smoke test verified full-frame Event Tracker and 55% Mission
Tracker fade in AMD-lite. The packaged main's SC Feed show/hide path passed a
visibility transition check. Omarchy in-game drag with the cursor captured is
still unverified.

**Next:** Install Release 19 and test an in-game drag with Escape and mobiGlas
closed. Verify that SC Feed can be positioned while Arrange is active.

## Preview 10 Release 18 — Card dragging and ship themes

Built from Release 17 commit `1bbbf326431bd4d32423e14e8fc617c693276481` on
`agent/candidate19-preview10-omarchy`. The upstream target remains pinned.
Independent cards use the sidecar's resolved theme, including updates while open.
Arrange mode drags from card surfaces. Standalone cards keep their outer title
strip hidden during arrange. Dedicated cards retain their in-card controls.
Resource and refinery OCR retain independent capture regions and existing engines.

**Field evidence from Release 17:** The supplied Electron log shows classified
resource signatures through X11 window capture and one accepted Refinement
Center job through RapidOCR at 06:45:15 UTC. Timer rendering and countdown were
unconfirmed. The user reported inconsistent ship theming across cards.

**Automated verified for Release 18:** The Preview 10 package contract passed
with 20 approved changes. Widget manager and native focus tests passed.
An Electron/XWayland smoke test verified the Mission card's height, fade, hidden
title, drag start and end from its body in arrange mode, restored iframe input,
and theme updates on both the wrapper and iframe. Capture and sidecar code
match Release 17. The package and portable archive are in
`Preview 10 Card Drag and Ship Themes`.

**Next field test:** Install Release 18 on Omarchy and check live ship changes
and held-F card dragging over Star Citizen. Verify the refinery timer display
with an active job.

## Candidate 19 Preview 10 — November 20, 2026

The verified foundation branch tip before implementation was
`47a5af7a2e6a529d4b4f0909a905022dc34c90fa`. The Preview 9 GitHub Actions artifact was no
longer listed. Rebuilding its archive using the pinned release and Preview 9 workflow produced
the recorded SHA-256 `943185b8e8f5c7635d94ebe00ecf8a7ee69cf7989bf60c05f3ca037018d29c02`.
The retrieved Preview 9 field log also matched its recorded checksum. The upstream target
was left pinned.

Preview 10 adds SC Feed to the opt-in native windows alongside Log and Infographic Viewer.
It uses the shared appearance menu and layout storage. Idle SC Feed stays outside held-F
hit testing, and hiding an active native widget clears its input latch. The ordinary launcher
still offers the Candidate 19 Canvas. Omarchy/Hyprland is the primary field target using
the existing XWayland backend. See [installation and field test](ARCHVERSE-PREVIEW10-FIELD-TEST.md).

**Automated verified locally:** TypeScript, widget-window and worker shutdown checks,
Linux hotkey lock, renderer and startup audits, Linux bridge, Gamescope pointer, keyboard,
capture/session/cadence, encoder, portal, refinery, preload, and RapidOCR controls passed.
All four extracted-package Electron window tests passed on the Omarchy XWayland session.
Hyprland sometimes adjusted the initial position or size in the smoke tests. The tests
use the compositor's actual initial rectangle to verify move and resize deltas.
Full launcher smoke testing with a temporary profile loaded all three widget windows
and started the sidecar. The unpacked smoke run reported EACCES for physical keyboard
devices before installation of the included active-seat udev rule.

**Packaged verified locally:** Both the Arch x86-64 package and portable archive passed
their outer checksums. The extracted Arch payload passed its internal manifest,
and package metadata and launcher entries were inspected. Package contents were compared
against Candidate 19 and reconstructed Preview 9 to confirm the capture, OCR, and sidecar
payloads remained byte-identical. Artifact checksums are in the delivery directory.

**Unverified:** Installation on the live system and Star Citizen field behavior, including
physical held-F, focus, click-through, restored window geometry, exact capture source and
latency, and non-Gamescope fallback. CachyOS/KDE, Nobara/Fedora KDE, and Debian KDE smoke
tests have not been repeated for Preview 10. Next: install the test package and run the
Omarchy field script with the existing game launch settings.

### Preview 10 arrange follow-up

Omarchy field feedback showed that Shift+F6 lit the native handles, but the Canvas
could intercept clicks meant for native widgets or other apps. The field log shows
some Infographic Viewer drags made it through. The packaged main process also showed
that the normal Canvas input policy treated arrange mode as an unconditional Canvas
input claim. Arch package release 2 forces Canvas click-through and disables Canvas
focus while native widgets are in arrange mode. Legacy Canvas handling outside native
arrange is preserved.

The packaged input regression, Linux bridge, startup, Gamescope pointer and hotkey
checks passed. Capture, direct Gamescope PipeWire, the RapidOCR worker and the sidecar
matched release 1 byte for byte. Both release 2 artifacts and the extracted Arch
manifest verified. The next field check is dragging a native widget and clicking
another app through the Canvas during Shift+F6 arrange mode.

### Preview 10 optional tab groups

Gabe approved independent movable widgets with optional tabs. Release 3 preserves saved
tab groups in the Canvas and routes ungrouped Log, Infographic Viewer and SC Feed to native
windows. The Canvas startup snapshot suppresses independent native copies without changing
the visibility state used by the tray. Changing a saved Canvas group refreshes ownership.
Creating and moving groups as native windows remains part of the next migration work.

The packaged group-policy and arrange regressions passed. Two isolated Hyprland launches
verified that grouped Log and Infographic Viewer did not create native copies, while the
same widgets created native windows with an ungrouped layout. SC Feed created its own
window in both cases. The release 2 capture, OCR worker and sidecar payloads were unchanged.
Mission & BP Tracker still shares the Canvas renderer's typing, preferences and OCR
controls. Next, split its panel from the Canvas shell without losing those controls.

### Preview 10 What’s New startup fix

In Omarchy field testing, the log showed the first F press creating the Canvas during
native arrange mode just before the reported What’s New popup and desktop input loss.
The automatic Canvas patch notes request the same modal input and focus as the HUD hub.
Release 4 leaves automatic patch notes off in the native preview and keeps manual access
from the hub. Deferred Canvas focus requests are blocked during native arrangement.
The package tests verify the preview and ordinary launch cases. The Linux bridge,
Gamescope pointer and hotkey checks passed. Capture, RapidOCR and the sidecar matched
release 3 byte for byte. The exact cursor-loss sequence still requires an Omarchy retest.

### Preview 10 arrange input follow-up

The release 4 field log confirmed Infographic Viewer movement. It also showed F-down
reaching the Canvas interaction pipeline while the native handles were already active.
Release 5 reserves Shift+F6 arrange mode for direct pointer input to the native widgets.
F-down and existing held-F pointer probes cannot start a Canvas interaction during
that mode. A second preview launcher invocation displays the existing Canvas without
requesting focus. Outside arrange, the existing held-F routing still applies.

Packaged regression and Linux bridge checks passed. The user requested all widgets
become independently movable, with optional tab groups. This input fix does not
complete that migration. Mission & BP Tracker remains the next migration target.

### Preview 10 native-only test

Release 6 starts without a desktop Canvas from the Arch launcher. The native-only
pointer gate picks a visible widget only while F is physically held and the pointer
is inside its bounds. Leaving the bounds or releasing F restores click-through. This
also applies during Shift+F6 arrange mode. Existing native widgets and standalone
panels use individual windows with their own appearance and geometry. The test layout
is stored separately from the earlier preview layout.

The packaged regression and window-manager tests passed. An isolated Hyprland launch
created Mission & BP Tracker, Infographic Viewer, Mining Scanner, Journal and Log
without mapping the Overlay Manager and started the log watcher. Capture and sidecar
payloads stayed byte-identical. Live game click-through and fullscreen stacking need
field checks. The standalone widgets do not yet provide Canvas-specific typing, OCR
indicators and setup, browser views, native tab groups, or a native Unlock Alert.
The earlier launchers remain in the portable archive for comparison.

### Preview 10 native widget input follow-up

Release 6 field feedback showed visible widgets and successful arrange toggles, but
no widget hover or drag events. Release 7 tracks live host mouse events while F is
held, with Electron as the initial pointer fallback. Native arrange gestures use the
same pointer sample as hit testing and apply the new bounds before testing the
pointer against them. This prevents a fast drag from ending at its old rectangle.
F release and pointer exit still close the click and scroll gate. Hosted widgets
also apply their own fade settings to the standalone page where it uses the shared
appearance tokens.

Widget foundation, package, renderer audit and existing Linux bridge checks passed.
Physical click, wheel, drag and focus behavior still require Omarchy field testing.

### Preview 10 native input stability

The release 7 field log showed input opening and closing within a single F hold,
sometimes 1–22 ms after opening. The messages reported unchanged focus. Release 8
enables the visible native window rectangles for the duration of F, so XWayland
routes clicks and wheel events within those windows and routes the surrounding
desktop normally. Native-only arrange gestures use delivered renderer mouse events.
A transient global pointer sample can no longer close the gate. F-up disables input.

Widget and package tests passed. A temporary XWayland widget on this Hyprland session
reported a 1-pixel Electron passthrough shape before and after the held state, and
the full widget input rectangle during the hold. Star Citizen click, wheel, drag, and
fullscreen interaction still require a field retest.

### Preview 10 card view

Release 9 removes the outer background and idle header from the standalone widget
frames. Mission & BP Tracker fits its height to the card. Hold F to show the controls,
or use Shift+F6 and hold F to arrange. Fade sliders preview changes live even with
Full on hover enabled. An Electron fixture verified the compact height, hidden idle
controls, and fade propagation to the card; packaged and Linux bridge checks passed.

On the user’s Hyprland desktop, Star Citizen reported compositor and client fullscreen
state 2. F transitions were present in the logs, and the user reported the same viewer
could be clicked away from the game. The fullscreen input issue remains unverified
in Borderless Windowed and is outside this card-rendering change.

### Preview 10 Infographic Viewer Hide control

Release 10 adds a Hide button to the native Infographic Viewer header. The sender-owned
action uses the normal visibility setter, so the saved open flag and Widgets menu stay
in sync. Reopening preserves the selected PNG and window layout. An Electron button
smoke test and the package comparison passed. The release 8 field log confirmed native
Mission Tracker and Mining drags and F transitions, without establishing where the
compositor routed clicks over the fullscreen game.

### Preview 10 tray shortcuts and arrange chrome

Release 11 keeps the standalone card header hidden during ordinary held-F interaction
and exposes it in Shift+F6 arrange mode. Mission & BP Tracker also hides the leftover
Canvas grip, reset, cog and close strip inside its standalone card. Infographic Viewer
was present near the bottom of the tray’s long widget list. Its checked toggle now
appears at the top alongside Configuration and First-time setup. The two configuration
actions reuse the normal Settings window and setup wizard. The package, renderer and
Linux bridge checks passed.

### Preview 10 scanner fit, background fade and upstream review

Release 12 fits the Resource Scanner host height to the card and removes the redundant
host panel surface. The native background slider now expresses 0–95% fade, stores the
corresponding opacity, and defaults text opacity independently. A temporary Electron
fixture verified fitted height and live 95% fade. Package and Linux bridge checks
passed. Capture, direct Gamescope PipeWire, RapidOCR and the sidecar matched release 11.

The original upstream main was checked at `fe0ebc3670db78cc2c9f3239d5bbedae7d040758`.
The latest verified tag was v0.1.50 at `9bed7a3e4eb4932aa8b6141a6da64f9fa3237b2e`.
Its diff from the frozen v0.1.47 baseline spans 60 files, including main, preload,
Canvas and sidecar changes. Keep the pin for the current test. Review upstream in a
separate port branch once the card and input baseline is field-confirmed. Import
widget and data changes by behavior, then run the Linux contract and field checks.

### Preview 10 widget controls and Mining OCR

Release 13 places Quit ArchVerse at the top of the tray, uses normal app cleanup,
and enforces a bounded exit if Electron stalls. Hosted cards clip to rounded corners
and expose a floating gear on held-F hover without adding an idle header. The Resource
Scanner gear can enable Mining Assistant OCR and edit the existing normalized Resource
OCR region without creating a Canvas. The user's field profile had Mining Assistant
disabled and no Mining heartbeat. The release leaves the explicit opt-in in the user's
control. The region fields are percentages, and a draggable region preview is still
absent in native-only mode.

The release 12 log showed F opening the XWayland input gates while Star Citizen was
active, even on multi-second holds. It does not identify the destination of those
clicks. Fullscreen game input remains a separate unresolved issue. Capture, direct
Gamescope PipeWire, the RapidOCR worker, and the sidecar matched release 12.

### Preview 10 Mining OCR outline

Release 14 moves the standalone settings gear to the bottom right of the card. The
Resource Scanner gear can show a separate dashed OCR outline, positioned from the
same capture-display geometry the prior Canvas editor used. Shift+F6 plus held F
moves or resizes the outline. A completed gesture saves the normalized Resource
Signature region through the existing config endpoint. Native Mining restores the
audio autoplay policy previously supplied by the Canvas and mutes the renderer when
hidden. The capture, Gamescope, RapidOCR and sidecar payloads match release 13.

The release 13 field log showed active OCR and healthy IPC on X11 fallback. The crop
mostly read Decoy and Noise HUD text. An 8000 read stayed pending distinct-frame
confirmation; the log does not establish an accepted signature to announce. The
confirmation gate and catalog remain intact. The next field test is to place the
outline around the RS readout, capture two confirming frames, and check the displayed
and announced result. Fullscreen widget input and visible outline alignment on the
user's exact game layout remain unverified.

### Preview 10 native arrange focus handoff

Release 15 requests focus for a single native widget when F is held over it in
Shift+F6 arrange mode. Releasing F, pressing Escape, leaving the card or ending
arrange releases the handoff. The previous window is restored only if the widget
still owns focus. One focus request per F hold avoids stealing focus back from a
window the user selected. The log records request, verification, and release.

Temporary XWayland windows on the user's Hyprland session confirmed that toolbar
and initially non-focusable utility windows rejected the handoff. Mapping a
focus-capable utility window inactive and click-through allowed focus and restore
to pass. Automated tests passed for boundary exit, F-up, denied activation, and an
external focus change. Fullscreen Star Citizen drag remains a field check. The
normal non-arrange held-F path and capture payloads remain unchanged.

### Preview 10 drag sampling and capture display retention

Release 15 field logs confirmed several native widget drags, including the OCR
outline, but showed inconsistent movement while the window was being repositioned.
Release 16 samples pointer start and movement through one host coordinate source
while the widget owns focus. It suspends card auto-fit during a drag or resize,
and defers the pointer boundary check until the active gesture ends. F-up and
external focus loss still stop the operation.

The same field run showed portal timeouts, X11 fallback errors, and frames normalized
to 1080×1920. The packaged capture and location paths now reuse the last verified
game rectangle when a foreground report lacks geometry. The OCR outline rejects
a saved edit if the capture display changed while it was open. No capture backend,
frame-source string, confirmation gate, OCR worker, or sidecar was changed. Fullscreen
stacking remains a separate Hyprland issue. Borderless Windowed is the next live
test for an outline that stays behind the game.

## Candidate 19 multi-window migration foundation — September 28, 2026

Work branch: `agent/candidate19-multi-window-foundation`, based exactly on Candidate 19 commit
`2267820328fad5080ac7750ccdc572ba9597c52f`. The single-canvas Candidate 19 behavior remains the
default and rollback path.

The newer experimental `main` at `928c51fcf75e2e18edd327e65ee28bca9640028b` is 22 commits ahead
of Candidate 19 but lacks 470 Candidate 19 commits. It changes protected capture and session files
and contains the permanently excluded per-widget hotkey editor in its history. Treat it as an
input source. Do not merge or rebase Candidate 19 onto it. The audit and port order are recorded in
`docs/UPSTREAM-928C51F-MIGRATION.md`.

The KDE/XWayland multi-window migration stays in this repository. A future native Omarchy/Hyprland
port will use a separate `archverse-omarchy-hyprland` repository because its layer-shell, stacking,
capture, packaging, and compositor evidence differ. Do not extract a shared repository until the
widget/runtime interface proves stable on both platforms.

The first implementation milestone adds `electron/widget-window-manager.cjs`. It is dormant unless
Linux starts with `SC_TRACKER_WIDGET_WINDOWS=preview`; no production startup path sets that value.
The manager defines stable KWin titles, secure frameless window policy, initial hard click-through,
bounded geometry, popup denial, lifecycle ownership, and deterministic cleanup. It does not move a
production widget. The migration and rollback gates are in `docs/MULTI-WINDOW-MIGRATION.md`.

**Automated verified locally:** the focused widget-window policy test, existing Linux hotkey lock,
ArchVerse overlay-patch smoke test, JavaScript syntax checks, and repository whitespace check pass.
The smoke fixture now supplies the real canvas and Settings inputs required by the current patcher;
the old three-file fixture failed before it could exercise its assertions. Initial CI run
`36523963129` passed all three tests and syntax checks, then failed because the workflow's
single-commit checkout did not contain the `HEAD^` needed by its final whitespace check. The
workflow now requests two commits. Corrected CI run `36524071366` passed all foundation, Linux
hotkey, overlay-patch, syntax, and whitespace gates.

The second milestone adds Candidate 19 native-window preview 1. It is still dormant under the
normal launcher; `bin/sc-blueprint-tracker-window-preview` is the only packaged launcher that sets
`SC_TRACKER_WIDGET_WINDOWS=preview`. The build creates one sandboxed diagnostic window and no
production widget window. It uses the existing centralized held-`F` pointer authority, becomes
interactive only when the held pointer is inside its native bounds, returns to hard click-through
on release, joins `Shift+F6` arrange mode, and persists geometry atomically in the separate
`widget-window-preview.json` file. Its IPC rejects every sender except the probe renderer.

**Automated verified locally:** the manager policy and package-diff tests pass; only eleven approved
package paths differ from staged Candidate 19. Main-process startup, Linux bridge, Gamescope pointer,
normal portal capture, capture-session retention, cadence, refinery, RapidOCR recovery, preload,
keyboard authority, and window-class regressions pass against the staged preview. The workspace
still blocks TSX IPC sockets and `uv_interface_addresses`; those unchanged checks remain assigned to
the GitHub runner. Initial preview CI run `36661718566` passed every source and packaged regression,
including the real Electron probe smoke test, then exposed that the sidecar does not serve arbitrary
new overlay filenames. The probe now loads its packaged local HTML through a `file:` URL instead of
widening the sidecar's public routes.

**Packaged verified:** corrected CI run `36662196854` passed source, immutable Linux contracts,
checksum-pinned Candidate 19 staging, the exact eleven-path package comparison, real Electron probe
and encoder checks, every inherited capture/input/refinery/OCR regression, configuration and
age-band controls, widget/sidecar integration, packaging, and upload. Artifact `11075007598` has
outer ZIP SHA-256 `5658952e22d91036cc908990272fdcb086a078d439a821b94a5cca40cf810a5c`.
The contained single tarball has SHA-256
`5f617f0413eaac230e3be918498b1134295692ce5a2752f9da82f99add0f73d2`; independent verification
passed all 1,663 internal manifest entries.

**Preview 1 failed its CachyOS KDE field gate on October 1.** The diagnostic card displayed the
held-`F` state but did not accept its test-button click until `Shift+F6` arrange mode. Arrange-mode
buttons worked, but KWin did not move the transparent toolbar from its CSS drag region. After an
ArchVerse widget took focus, returning to Star Citizen left Wine's pointer confinement released;
holding a physical mouse button retained the in-game grab. The supplied sidecar log contained only
normal data-service and game-log-watcher startup plus two optional emote-provider HTTP 404s. The
preview launcher produced no `electron.log`, so there is no main-process evidence for that run.

Preview 2 repairs only the diagnostic milestone. Native-window hit testing now reads Electron screen
coordinates instead of reusing the Canvas/Gamescope coordinate stream. Held-`F` enables mouse input
without making or focusing the probe window, preserving Star Citizen's focus and pointer confinement.
`Shift+F6` explicitly moves the window from validated renderer pointer deltas because Electron's
Linux movable setter is not an implementation contract and KWin did not honor the CSS drag region.
The preview launcher now tees complete stdout/stderr to
`~/.config/sc-blueprint-tracker/electron.log`. Production widgets remain on the unchanged Candidate
19 Canvas, so their focus behavior is not claimed fixed by this isolated preview.

**Preview 2 packaged verification passed.** Commit
`3a2bf65278e121652fe915ff3a462ece419f7407` passed foundation workflow `36809874872` and the
complete packaged workflow `36809874869`. Artifact `11138803122` has outer ZIP SHA-256
`3e6046dac67beb6cdd7bf22868810a94608a51ee7e0a220f282384a138d1777f`; its native archive
SHA-256 is `3ce2cd7cb14a59a96576832703a24a8086d9d168b72c6f743e163f48bb8e79e7`. Independent download
verification passed the archive checksum, embedded version, intended repair markers, and all 1,663
internal manifest entries.

Next: field-test Preview 2 on normal CachyOS KDE. Confirm held `F` clicks the probe while Star
Citizen keeps its mouse confinement, `Shift+F6` moves it by the header, the geometry survives
restart, and `electron.log` contains the widget-window transitions. Do not migrate SC Feed until
that diagnostic passes.

**Preview 2 failed the October 1 field gate.** Its complete Electron log proves the native probe and
logger loaded. The first held-`F` native hit at `3750,788` became click-through about 40 ms later
when Star Citizen recentered the host pointer to `3132,1080`. Later stable-pointer attempts did
deliver test-button clicks, which explains the intermittent behavior. Shift+F6 sometimes entered
and exited arrange mode within approximately 40 ms. Explicit header drag start/end messages arrived,
but Preview 2 did not record whether KWin applied any requested bounds. Arrange mode also focused
the legacy full Canvas (`own-overlay-bound-game-session`), so the diagnostic did not isolate the
reported Wine pointer-confinement loss.

Preview 3 latches a native-window hit until physical `F` release instead of revoking it after a
Star Citizen recenter. The probe stays nonfocusable in both held-F and arrange modes. In the opt-in
preview only, Shift+F6 arranges the diagnostic probe without unlocking or focusing the production
Canvas, and duplicate transitions within 250 ms are rejected. Main-process cursor polling drives
header movement every 16 ms; drag completion logs its move count and requested versus actual bounds.
Normal Candidate 19 remains unchanged.

**Preview 3 packaged verification passed.** Commit
`50e96d0427e124809a33bf6032f47d216f0ec5ba` passed foundation workflow `36811968373` and the
complete packaged workflow `36811968362`. Artifact `11140121041` has outer ZIP SHA-256
`f7f7989f38e664b604002dce844de56a68bb7ccefddfac4649dafa8a951f3c4d`; its native archive
SHA-256 is `4808fc2d1c196a3d31c851dcdc3e29b3b1f42ccb383ed22a359ebc312083fb70`. Independent download
verification passed the archive checksum, embedded version, and all 1,663 internal manifest entries.

**Preview 3 passed its normal CachyOS KDE field gate on October 1.** The complete 16.5-minute
Electron log shows repeated held-`F` native-window latches and test-button clicks without a focus
change. Three explicit header drags completed with 107, 240, and 502 movement samples; every final
requested bound exactly matched KWin's actual bound. Arrange mode remained preview-only and left the
Canvas focus unchanged. Normal portal capture remained stable, Mining IPC had no failures or pending
requests, and the process recorded no crash, helper exit, or sidecar restart.

One first-hit transition briefly let the legacy Canvas classifier report an overlay-focused region
before the native-window latch became authoritative. The user observed no malfunction, and later
native interactions were clean. Suppress Canvas interaction classification while a native latch is
active before migrating a production widget. One Fabricator remote-request timeout caused a single
8.4-second Mining heartbeat outlier and recovered on the next heartbeat; it was not a capture,
native-window, or IPC failure. Gamescope and Fedora/Nobara field gates remain pending.

Next: add the native-latch/Canvas-classifier exclusion and its regression test, then migrate SC Feed
as the first production widget preview. Keep every other widget on the Candidate 19 Canvas.

Preview 4 implements that next step. The opt-in launcher now migrates only SC Feed to a focusless
native notifier window and explicitly disables the Canvas copy. The ordinary launcher remains the
unchanged Candidate 19 Canvas mode. The native preload exposes only SC Feed's required ready,
active-state, HTTPS-link, tone-picker, and arrange-drag operations. Main validates the sender for
every new native-window IPC message. An invisible notification card is outside native hit testing;
the page adds it only while a story or arrange preview is visible.

The first native hit remains authoritative until physical `F` release. While that latch exists,
asynchronous DOM or reported-region replies from the legacy Canvas cannot make the Canvas
interactive or focus it. Shift+F6 arranges only the native SC Feed window in this preview. Its
header drag uses main-process cursor polling, and its geometry persists separately from
`widgets.json`. Capture, OCR, Mining, Hauling, Refinery, Gamescope, sidecar behavior, and the Linux
hotkey exclusion are unchanged.

**Preview 4 packaged verification passed.** Final commit
`ad3c41bc46e55651dae23a6a9f7c188017637447` passed foundation workflow `36818714356` and the
complete packaged workflow `36818714357`. The real Electron smoke test loaded the packaged SC Feed
page, exercised its restricted preload, activated the notifier only while visible, entered arrange
mode, and completed native drag IPC. All inherited source, capture, input, OCR, refinery, age-band,
and 1,439-assertion widget/sidecar gates passed. The CI harness now tests the native candidate
sidecar separately from the legacy deterministic widget-fixture sidecar.

Artifact `11142493453` has outer ZIP SHA-256
`08334f29bba2b9818126d64b25fd8ce0155aeae3121660832976860d55255247`. Its native archive
SHA-256 is `b91d9fd80a82f0f8c3dff4e7d237994bf8c2fbbfad18c6ce3121b88ca59ff74f`.
Independent verification passed all 1,662 internal manifest entries, all 25 protected hashes, the
exact eleven-path Candidate 19 comparison, embedded version, and the one-widget migration
provenance. The archive remains field unverified.

**Preview 4 received partial normal CachyOS KDE field evidence on October 1.** Gabe confirmed its
native position persisted after restart and that holding F over the saved location did not
interrupt Star Citizen. The 33-second Electron log shows both held-F attempts were classified
outside a widget because SC Feed had no visible story. The hidden notifier therefore remained
click-through and did not steal focus, which passes that negative control. The run also retained
portal capture at approximately 9–19 ms and recorded no crash, helper exit, IPC failure, or focus
transfer. It did not exercise visible SC Feed controls, so Preview 4 is not promoted to a complete
field pass.

Gabe selected the continuously visible Log widget as the replacement test surface. Preview 5
migrates only Log in the opt-in launcher and returns SC Feed to its unchanged Candidate 19 Canvas
implementation. It explicitly suppresses the Canvas Log copy, preserves the native held-F latch,
focusless arrange mode, separate geometry, and Canvas/native mutual exclusion, and adds a hidden
ordinary-window regression so a disabled Log cannot own input at its old coordinates. Log's live
tail, pause/resume, scrolling, and line-copy controls are in scope. Filter typing is intentionally
deferred to a separate keyboard-focus milestone because it cannot be claimed under the current
focusless-window contract.

**Automated verified locally:** TypeScript, Linux hotkey exclusion, widget-window foundation,
Candidate 19 staging, exact eleven-path Preview 5 package comparison, packaged main startup,
renderer/IPC audit, Linux bridge, JavaScript syntax, and the inherited keyboard, pointer, normal
capture, Gamescope separation, session retention, cadence, cargo, encoder, native portal, KDE
reply, refinery, RapidOCR recovery, and preload regressions pass. The local TSX trade test remains
blocked by the workspace's known Unix-socket `EPERM`; real Electron/Xvfb and the complete suite are
assigned to GitHub CI.

**Preview 5 packaged verification passed.** Remote commit
`ebb3ac302b71aaf0124a568bbb625529d979f7d5` passed foundation workflow `36965096514` and the
complete packaged workflow `36965096634`. The latter includes the real native Log Electron smoke
test, full widget/sidecar integration, and every inherited packaged regression. Artifact
`11209542316` has outer ZIP SHA-256
`f7a905eb34b51c400c9414ff0223e5e0c02afb2052c99266d2b0bd48b2689fd2`; its native archive
SHA-256 is `344ef106e2260a1ef9446b9c4461d72fa54d6a52df84b22adc1217f39453b6ba`.
Independent direct-archive verification passed all 1,662 internal manifest entries, the embedded
version and migration provenance, and the exact eleven-path Candidate 19 package comparison. The
archive remains field unverified.

**Preview 5 received a partial normal CachyOS KDE field pass on October 2.** Gabe reported that
held-F Log interaction, its read-only controls, focus and pointer behavior, Shift+F6 movement,
geometry persistence after restart, hidden-window exclusion, Canvas/native mutual exclusion, and
the normal Candidate 19 rollback behaved correctly. Across the initial and post-restart Electron
logs, six explicit arrange gestures completed with KWin's actual bounds matching the requested
bounds. The native Log remained focusless, normal portal capture stayed active at approximately
8–17 ms, Mining transport reported zero failures, and no crash, helper exit, or sidecar restart was
recorded. The Electron log SHA-256 values are
`ca7339c62d2f53d530c37d87c3357d2d8cafc402bc70dca06ca2e87b9d0c27ac` and
`dda1f0b147a1939d69916cf8c6a8d9ae6e375d0e5663aba676bc5eb4640d715d`.

Window resizing failed. Every attempted gesture entered the explicit header-drag path, and all six
completed bounds remained exactly 520x420. The frameless window sets Electron's `resizable` policy,
but the Log page exposes only header-drag IPC; the manager's tested `resizeBy()` method has no
renderer/preload/main-process route or visible resize handle. This is an implementation gap, not a
KWin bounds rejection. Preview 5 therefore remains short of a complete field pass. Filter typing
also remains intentionally untested.

Next: add a visible arrange-only resize handle with sender-validated IPC and main-process cursor
polling, log requested versus actual resize bounds, add packaged Electron and hidden/click-through
regressions, and field-test only that repair before advancing to another widget.

Preview 6 implements that focused repair. Shift+F6 exposes a lower-right resize grip only on the
native Log window. The restricted preload sends finite screen coordinates through a Log-owned IPC
route, while the main process polls the Electron cursor every 16 ms so resizing continues after the
pointer crosses the original window boundary. Move and resize cannot own the pointer operation at
the same time. The manager enforces a 260x160 minimum, logs requested versus actual completion
bounds, and persists the final geometry. Leaving arrange mode ends any active operation and hides
the grip. Log remains focusless, filter typing remains deferred, and the ordinary Candidate 19
launcher is unchanged.

**Automated verified locally:** TypeScript, Linux hotkey exclusion, widget-window foundation,
Candidate 19 staging, exact eleven-path Preview 6 package comparison, packaged main startup,
Linux bridge, JavaScript syntax, repository literal and whitespace checks, and every inherited
packaged capture, input, session, cadence, cargo, encoder, portal, refinery, RapidOCR, and preload
regression pass. The workspace still blocks TSX Unix sockets and network-interface discovery, so
the trade/configuration controls and real Electron/Xvfb smoke test remain assigned to GitHub CI.

**Preview 6 packaged verification passed.** Remote commit
`0af3ac6b7ab2c36ca5c3ac9e5fff3272ec516d59` passed foundation workflow `37097222184` and the
complete packaged workflow `37097222165`. The latter includes the real native Log Electron resize
smoke test, all inherited Linux contract and packaged regressions, configuration and age-band
controls, and the complete widget/sidecar integration suite. Artifact `11265430005` has outer ZIP
SHA-256 `95a9a94dbf465ef9372bf2a677bb6b6d0e780f90abc6b3ebb5c8c2c36b6da19b`. Its native archive
SHA-256 is `3c04a5d7fdcf49b83c12f66871d75697ab7dca1337d5405bae43b69734631410`.
Independent verification passed all 1,662 internal manifest entries, the embedded Preview 6
version, and the exact eleven-path Candidate 19 comparison. The archive remains field unverified.

**Preview 6 passed its normal CachyOS KDE field gate on October 12.** Gabe confirmed the native Log
worked correctly before and after restart. The complete logs show repeated held-F native hits with
focus unchanged, arrange-mode transitions that left Canvas focus unchanged, a 176-sample resize
whose requested and actual 682x338 bounds matched exactly, and later persisted 685x342 bounds after
restart. Explicit drags also finished with exact requested/actual bounds. Normal portal capture
remained active at approximately 13-17 ms. No crash, helper exit, sidecar restart, or Mining IPC
failure occurred. One independent sidecar health probe timed out and cleared on the next probe.

The field test exposed a migration-parity gap rather than an input failure. The native Log page had
no replacement for the Canvas wrapper's per-widget gear menu, and its restricted preload left the
existing `summonCog` host call as an empty function. Interacting with native Log therefore could not
surface the shared Overlay App menu.

Preview 7 restores those routes without changing focus authority. The native Log header receives a
focusless gear menu for Text size, panel/text fade, full-on-hover, reset, arrange, the Overlay App
menu, and full Settings. Appearance values use the existing `widgets.json` keys so Canvas rollback
retains them. Every renderer request passes through the restricted preload, a Log-owned sender
check, finite clamps, and a fixed action allowlist. Releasing F closes the native popover and
returns the whole window to hard click-through. The shared native chrome generator is the reusable
base for subsequent widget migrations; Preview 7 still migrates only Log.

**Preview 7 packaged verification passed.** Remote commit
`3b4160dd253031fc4bfe2660fd966df04633eee6` passed foundation workflow `38344923006` and the
complete packaged workflow `38344923010`. The latter includes the real native Log Electron menu
test, exact Candidate 19 staging and package comparison, every inherited Linux regression,
configuration controls, and complete widget/sidecar integration. Artifact `11788044663` has outer
ZIP SHA-256 `66ee8da3bd088fdc95dd72370bf22ce7e43975c0821bc34bc37edcda7fb023fe`.
The contained native archive SHA-256 is
`ff77b2c5dacdecd40f7cd48a43445941550b24ffdd84cadd91f9242902af6d74`.
Independent verification passed the artifact checksum, all 1,663 internal manifest entries, the
embedded Preview 7 version and provenance, and the intended native-menu markers. The archive
remained field unverified at packaging time.

**Preview 7 passed its native Log behavior gate on normal CachyOS KDE on October 14.** Gabe reported
that the restored menu and widget behavior worked. The complete 39-minute Electron log contains
repeated native Log latches and releases with focus unchanged, 157 Mining heartbeats with zero IPC
failures, and portal frames that remained live. The log SHA-256 is
`48fdddeec0375fe4fb20248190e6b7cd2df8531b0f1e7943a1b90bb846db73f4`.

Taskbar Quit exposed one shutdown-only fault. Electron closed the sidecar IPC routes while a
RapidOCR worker was still returning a result. The worker's `process.connected` check raced the
asynchronous pipe close, and `process.send()` emitted an unhandled `EPIPE`. Preview 8 routes every
worker reply through a callback-based send guard, treats only `EPIPE` and
`ERR_IPC_CHANNEL_CLOSED` as normal shutdown, and installs a process error listener as a final
closed-pipe guard. The default Candidate 19 Canvas launcher is unchanged.

**Preview 8 automated verification passed locally:** the new regression starts a disposable OCR
worker, begins a delayed detection, disconnects its parent, and verifies code 0 with no `EPIPE` or
unhandled error. The native-window foundation, Linux widget-hotkey exclusion, JavaScript syntax,
and repository whitespace checks also pass.

**Preview 8 packaged verification passed.** Remote commit
`858858b9625755cd16a9377bba0011df2c91c378` passed foundation workflow `38676741763` and the
complete packaged workflow `38676741432`. The latter passed checksum-pinned Candidate 19 staging,
the exact Preview 8 package comparison, every inherited Linux regression, the native Log Electron
suite, complete widget integration, packaging, and upload. Artifact `11946544458` has outer ZIP
SHA-256 `2a308d8c5b73d8ab776af5c892fd417d50f5969865b49e36708c27e528361cae`.
The contained native archive SHA-256 is
`2322a302c96406d648f6892138ab2ee7da92ea63fb2003b371d54f150f79ccc5`.
Independent verification passed ZIP and gzip integrity, the exact version and provenance, the
shutdown markers, and all 1,662 internal manifest entries.

**Preview 8 passed its normal CachyOS KDE field gate on October 14.** Gabe reported that it worked
well and taskbar Quit no longer produced the error. The complete 8-minute Electron log ends while
Mining OCR is active: the worker reports its expected shutdown cancellation, then exits without
`EPIPE`, `ERR_IPC_CHANNEL_CLOSED`, an unhandled error, crash, sidecar restart, or corrupt-file
warning. All 33 Mining heartbeats report zero IPC failures. Portal capture remains live at roughly
13-16 ms, RapidOCR records no timeout, and the native Log held-F interaction returns to hard
click-through with focus unchanged. The log SHA-256 is
`9c0acf3bb6ec99eb9687511a92625d515b98f8b6c9920463f54fe0f0b2f80d21`.

The same field log records a separate late-session RapidOCR timeout cascade during its final
83 seconds: both the 900 ms Mining worker and 5,000 ms background worker repeatedly recycled and
fell back to Tesseract. Capture stayed live, transport remained healthy until shutdown, and this
was not the cause of the taskbar error. Preserve it as a later OCR-performance behavior group; do
not combine that work with the shutdown repair.

Preview 9 migrates Infographic Viewer as the second production native window while keeping Log as
the field-proven reference. Its Canvas copy is explicitly disabled only in the opt-in launcher. The
viewer retains Fit, 1:1, reload, scrolling, and its PNG selector through a sender-validated native
bridge. It uses the shared native menu, focusless held-F latch, arrange-only drag/resize, independent
appearance and geometry persistence, and hidden-window exclusion. Each widget selects an explicit
restricted preload; an absolute-path policy prevents a renderer from choosing a relative preload.
Every other widget remains on the Candidate 19 Canvas rollback path. Capture, OCR, Mining, Hauling,
Refinery, Gamescope, and the permanent Linux hotkey exclusion are unchanged.

**Preview 9 packaged verification passed.** Remote implementation commit
`9b3046cac35447987732dc1612d9f80a7c193f84` passed foundation workflow `38680288400` and the
complete packaged workflow `38680290400`. The latter passed the checksum-pinned Candidate 19 stage,
exact approved-file comparison, both native-window Electron tests, every inherited Linux regression,
configuration and age-band controls, and the complete legacy widget/sidecar integration suite.
Artifact `11948470803` has outer ZIP SHA-256
`f9efdd78241531931b3cfa847175e4bdbdfca99ff7a150dde75ce9562574d400`. The contained native
archive SHA-256 is `943185b8e8f5c7635d94ebe00ecf8a7ee69cf7989bf60c05f3ca037018d29c02`.
Independent verification passed ZIP and gzip integrity, the exact version and two-widget provenance,
the executable preview launcher, native Infographic Viewer markers, and all 1,663 internal manifest
entries. Field status remains **Unverified**.

**Preview 9 passed its normal CachyOS KDE field gate on October 14.** Gabe reported that the
two-window preview worked well. The complete 9.4-minute Electron log shows three held-F
Infographic Viewer latches with focus unchanged and a matching return to hard click-through after
each release. Four explicit drags and three resizes completed with nonzero movement samples; every
requested bound exactly matched KWin's actual bound, including the final 3645x2084 viewer size.
Log and Infographic Viewer entered and left arrange mode together without changing Canvas focus.
The log SHA-256 is
`cb54b46a4cd0c06feb4a068fcc9d4952a9cdf910698607675f5ad4fb0fa634d3`.

Normal capture remained on `portal-pipewire-window` at a 15 ms median across 35 reported
heartbeats. All 37 Mining heartbeats reported zero IPC failures and zero pending requests. One
portal frame missed its 1,100 ms caller deadline during a large resize, used the Spectacle fallback
once, and returned to the retained portal stream on the next frame. A separate short sidecar
backlog produced four failed health probes, cleared without a restart, and preserved the last
confirmed vehicle state. No crash, helper exit, or focus transfer occurred. The log ends during
normal operation rather than recording an orderly shutdown.

The launcher's first un-timestamped banner still says Preview 7, but the authoritative startup
record and runtime behavior identify Preview 9 with both native windows. Correct that stale banner
in the next implementation milestone. Control-specific clicks such as Fit, 1:1, reload, and PNG
selection are not individually logged; their field evidence is Gabe's successful observation.

Next: after Gabe approves advancing, migrate the next read-only/reference widget on the shared
native chrome. Keep Log and Infographic Viewer as the field-proven controls, preserve the ordinary
Candidate 19 Canvas rollback, and do not combine the widget migration with capture or OCR changes.

## Alpha23 public Linux release — September 24, 2026

### Candidate 19 source checkpoint — September 24, 2026

Work branch: `agent/alpha23-candidate19-upstream-stability`, based on Candidate 18
`970eaa59b1c176ee1211c6c287ea03fac569b42c`. Gabe approved the post-v0.1.47 trade filters,
Ledger audit, location corrections, log-sharing repairs, and test improvements, but permanently
excluded per-widget hotkey editing from official Linux builds. The imported upstream commits are
`370da99`, `8eea9f6`, `403e7d8`, `d2a8576`, `54a7450`, `e8c25b0`, `8897aed`, and `1a8ead3`.
Upstream editor commit `56c74df` is intentionally excluded, not deferred for automatic import.

The source build locks existing per-widget Settings capture/clear controls and strips widget
hotkey changes from Linux config POSTs while preserving existing startup configuration. The build
rejects known upstream editor entry points. Source tests include negative controls and non-Linux
positive controls. The contract and widget handoff record the permanent exclusion.

Candidate 19 source CI run `35963406730` passed. The package step is staged from the checksum-pinned
public Candidate 18 Arch package. It selectively replaces only the five approved sidecar module
bodies plus the hauling trade UI, refusing wholesale replacement of the package-only Mining and
refinery repairs. Linux Settings, config POSTs, and all five Electron hotkey-editing IPC handlers
reject per-widget hotkey changes; startup registration and held-F behavior remain unchanged.

Local packaged static and regression checks pass through Gamescope/normal capture separation,
Mining cadence, refinery OCR, keyboard authority, pointer behavior, and preload capture. The local
live config check is blocked by the execution sandbox's `uv_interface_addresses` restriction.
GitHub CI run `36188508887` passed the full source suite, pinned-baseline verification, packaged
regressions, real Electron checks, config check, age-band controls, and widget/sidecar integration.

The CI field artifact is `10887299449`. Its outer artifact ZIP SHA-256 is
`04528d41ab3f368b6fdf26d0b43e20982feded119f4fdb0f4fb550913c612a6c`; the contained
`ArchVerse-Native-0.1.47-r31.alpha23.candidate19.tar.gz` SHA-256 is
`ff45d22c84606b94ce7aed79f84b56ea236de2f04a1334d6a6d35c2fb3ed4475`. Independent download
verification passed all 1,659 internal manifest entries.

**Field verified on CachyOS KDE for normal Wine/XWayland:** Gabe ran Candidate 19 for approximately
2 hours and 23 minutes and reported no issue. The Electron log was mistakenly named
`archverse-alpha23-candidate19Gamescope.log`, but exact session binding identifies a direct Wine
launch with no Gamescope ancestor. Its SHA-256 is
`dacdac0b5566aad0a9dffac0d23d23b3622a480b3b0cd62f5a9c8798bd495eee`. The native KDE portal
stream remained active, capture averaged about 30.8 ms, Mining OCR averaged about 179.2 ms, and
11,102 IPC acknowledgements completed with zero failures. Mining, Hauling, refinery, held-`F`, and
normal pointer behavior remained operational.

**Gamescope remains partially tested, not field verified.** Gabe stopped that test because a host
Gamescope mouse problem continued after ArchVerse closed. The partial ArchVerse log SHA-256 is
`23d4dff9250fc978d582eeab592c4ffaa1d3909ce026fba60250aa6b4c181beb`. It initially bound direct
Gamescope PipeWire node 168. A later game/session launch fell back to Electron after PipeWire node
149 returned GStreamer `not-negotiated (-4)`. Retest direct Gamescope restart/reconfiguration after
the external mouse issue is resolved.

Candidate 19 is therefore field verified only for the CachyOS KDE normal launch. Candidate 18
remains the public rollback baseline. Do not publish Candidate 19 as the replacement release before
the remaining KDE distribution and Gamescope field gates pass.

Public prerelease tag `v0.1.47-r31-alpha.23` points to release-approval commit
`3c11045011014004903113c8f4f213e6c98dd8f0` on
`agent/alpha23-candidate18-nobara-keyboard`. Publication workflow `35946226335` passed. It
downloaded the exact checksum-pinned Candidate 18 package artifacts from CI run `35937512246`,
verified their outer ZIP and native package hashes, inserted the current installer README, rebuilt
the two public downloads, and verified their complete internal manifests before publication.

Public assets:

- `ArchVerse-Linux-0.1.47-r31-alpha23-Arch-KDE.zip`, SHA-256
  `ad1ec28773fe8127248d50b8672137ac4638d703721e22ea4ca2f1f30072559c`;
- `ArchVerse-Linux-0.1.47-r31-alpha23-Fedora-Nobara-KDE.zip`, SHA-256
  `85df473a884c64ac3e47697974d1ea232584693980470335933e19d7837f0326`; and
- public `SHA256SUMS`, SHA-256
  `d04a0513d46fda48077f8e10181a707feed1fb59066368c737b2e6671251eebc`.

The public ZIPs retain the CI-built Arch package SHA-256
`8543c675437173761a04712e2e0c50468ec0261d92216f847162f950e140bc17` and Fedora/Nobara RPM
SHA-256 `556571aae92ae9471e2e30c84e08e52f8474a8bb7c2737e363cef5378021b2a0`.
The release README includes the KDE Plasma long-press alternate-character warning required for
normal held-key gameplay under Gamescope.

## Alpha23 Candidate 18 Nobara keyboard authority repair — September 23, 2026

Branch: `agent/alpha23-candidate18-nobara-keyboard`, based on packaged-verified Candidate 17
artifact `10733032746` and native archive SHA-256
`90b75e9ceb4c075eadd205284128d01a17cac2489fac8697dde32310995aab06`. Upstream remains
frozen at v0.1.47 `e482c1ce3d461b390079486115293535be9b2ab7`.

Gabe's Candidate 17 Nobara Electron log is 17,906 bytes, SHA-256
`04b50dd74826f8be34898ffb9dcc00c4dc7813a714f298d38bfe1fef342816a8`. It proves the held-`F`
failure occurs before pointer, widget, or focus logic. uIOhook reported
`XkbGetKeyboard failed to locate a valid keyboard`; evdev opened the Logitech G300s mouse's
auxiliary keyboard endpoint; and the physical SINO WEALTH keyboard failed with `EACCES` on
`/dev/input/event5`. The runtime nevertheless declared evdev authoritative and suppressed all
uIOhook transitions. No `F` down, held, released, or focus-latch event appears in the log. Star
Citizen PID binding, KDE portal PipeWire capture, widget-region publication, and OCR remained
active, so capture and session routing are not causal.

Candidate 18 keeps uIOhook active until a non-pointer physical keyboard stream successfully opens.
It groups aliases by event node, rejects mouse/trackball/touchpad-labeled auxiliary keyboard
endpoints, exposes dynamic evdev authority, restores uIOhook if the keyboard disappears, and logs
an actionable permission error. The native packages install a systemd-udev `uaccess` rule for
keyboard event devices. This grants raw-key access to the active local desktop session without
adding the user to the broad `input` group. The doctor verifies that at least one physical keyboard
endpoint is readable.

The Candidate 16 checksum-pinned Arch, Fedora/Nobara, and Debian installer work is merged into the
Candidate 18 branch and advanced to the Candidate 18 payload. The local installer detects its own
package directory automatically. Candidate 18 uses a deterministic native archive so all three
package definitions can pin SHA-256
`1c5bb72be177704ff1dc18788d9d65457e6d9965ddf68b7c8bdee6201c66495f`.

**Automated verified locally:** the exact field failure regression passes; mouse auxiliary alias
deduplication, permission denial, fallback retention, physical-keyboard promotion, and main-process
authority markers pass. All inherited static capture, session, cadence, Gamescope pointer,
normal-pointer, window-class, refinery, RapidOCR, renderer/IPC, Linux bridge, main-startup, cargo,
encoder, portal, and preload checks pass. Installer detection reports seven passing platform cases;
package definitions and workflow YAML pass; JavaScript and shell syntax and `git diff --check` pass.
The local config E2E test was blocked by this execution environment's
`uv_interface_addresses returned Unknown system error 1`; the clean CI runner passed that unchanged
test.

**Automated verified in packaged CI:** workflow `35937512246` passed against remote commit
`a645c545e599622abf7f58a752161d41910542d1`, exact tree
`7589a779a02993f27f5c7bd9431f16f121eea027`. Both the complete application job and package job are
green. Source gates, all inherited packaged regressions, the Candidate 18 keyboard failure test,
real Electron encoding, configuration and age-band controls, widget/sidecar integration, and the
deterministic native checksum passed. Debian `apt`, Arch package construction, and Fedora 44 `dnf`
dependency transactions passed. Cross-package comparison verified that the Arch, RPM, and Debian
packages preserve every native payload file and symlink.

**Packaged verified:** native artifact `10783523641`, digest
`d958ff9a33e406ae1601ebdc135a1b706206e71bb35953f908050a94745dc37a`, contains native archive
SHA-256 `1c5bb72be177704ff1dc18788d9d65457e6d9965ddf68b7c8bdee6201c66495f`.
Arch artifact `10783683341` has ZIP digest
`6d2a8a48170458b0258b961e807958a7379a0742fb2cc5848ca7592e56da17e5`; Fedora/Nobara artifact
`10784067281` has ZIP digest
`cb440ceaeac9bbf5d38549fc61a8e64d0c4ab82ecf51b828c013b78c42165ce5`; Debian artifact
`10783444428` has ZIP digest
`2ac430d0393f181740cabc7b489aa7672db2efedb078545c64e5d413c96e2c54`.

Independent download verification passed for the Fedora/Nobara artifact: ZIP integrity and digest,
its internal manifest, and RPM SHA-256
`556571aae92ae9471e2e30c84e08e52f8474a8bb7c2737e363cef5378021b2a0` all match. Both in-game
launch-mode gates were still **unverified** at the package-verification checkpoint.

**Field verified on Nobara 44 KDE:** Gabe installed Candidate 18 and completed both normal
Wine/XWayland and Gamescope sessions. `archverse-doctor` reported every runtime dependency, the KDE
portal, the Candidate 18 payload, and one readable physical keyboard as `[OK]`. The normal launch
opened the SINO WEALTH physical keyboard through evdev, rejected the Logitech G300s mouse's
auxiliary keyboard endpoint, and delivered every tested `F` down and release transition. With Star
Citizen running, held-`F` widget interaction worked.

The Gamescope run bound the exact `StarCitizen.exe` PID to its Gamescope ancestor and retained a
direct BGRx 1920x1080 PipeWire stream. Steady capture completed in 5–11 ms, Mining processing
averaged about 42–54 ms, and IPC failures remained zero. Held `F` entered the Mining widget and
panel, verified the host-pointer handoff, pinned the compositor mouse stream, and restored hard
click-through after leaving the widgets. The Star Citizen session released cleanly at game exit.
No ArchVerse crash, capture restart, permission failure, or lost keyboard stream occurred.

The only observed interruption was KDE Plasma's optional long-press alternate-character feature,
which consumes held letter keys and displays a character-selection popup. Disabling **System
Settings → Keyboard → On-Screen Keyboard → Alternate characters — Show popup when holding a key**
restores normal Gamescope gameplay. This is documented in the public installer README and is not an
ArchVerse defect.

Candidate 18 is therefore the **field-verified Nobara KDE release baseline** for both normal
Wine/XWayland and Gamescope. The Arch-family package contains the byte-identical native application
payload already proven on Arch/CachyOS through Candidate 16 and passed Candidate 18's complete
packaged regression and package-identity gates.

## Alpha23 Candidate 17 Nobara window-class repair — September 23, 2026

Branch: `agent/alpha23-candidate17-nobara-window-class`, based on packaged-verified Candidate 16
artifact `10598690018` and native archive SHA-256
`244c4da008883a3bff8143078bda85c2a4f23450e11a459f2e5cc3c303483091`. Upstream remains
frozen at v0.1.47 `e482c1ce3d461b390079486115293535be9b2ab7`.

Gabe's Nobara 44 field run produced a core dump from
`xdotool getwindowclassname 2097152`. The stack terminates in Fedora's `libxdo`
`xdo_get_window_classname` and `XFree`. ArchVerse remained open because the failed `xdotool`
instance was a child process. Candidate 16 calls that operation from two focus-ownership lookups,
so each abort can create a coredump and return an empty window class to one ownership decision.

Candidate 17 reads `WM_CLASS` through `xprop -id <XID> WM_CLASS`, matching the established normal
capture probe. A stale or vanished XID becomes an empty lookup result. The KDE portal capture,
direct Gamescope PipeWire capture, session binding, pointer sampling, focus handoff, OCR, and
widgets are unchanged. A regression verifies the exact `xprop` argument vector, invalid-XID
rejection, vanished-window handling, and removal of `xdotool getwindowclassname` from the focus
controller.

Remote repair commit `974f816f6754512362b4f5cf3c9a56e54b6e4ec0` has exact tree
`9effb01078ddf073d8acad4afdd23eae71a693d1`. Workflow run `35820400137` passed the complete
source, packaged capture/input, Electron, refinery, RapidOCR, configuration, age-band, and widget
integration gates. Artifact `10733032746` produced
`ArchVerse-Native-0.1.47-r31.alpha23.candidate17.tar.gz`, SHA-256
`90b75e9ceb4c075eadd205284128d01a17cac2489fac8697dde32310995aab06`. Independent verification
passed the artifact ZIP digest, archive checksum, and all 1,658 internal manifest entries.
Packaging is **verified**. Gabe reports that Candidate 17 no longer produces the Nobara
`xdotool getwindowclassname` crash, so that repair is **field verified**.

Gabe preserved the Nobara coredump report for PID `23113`, command
`xdotool getwindowclassname 2097152`, boot ID
`d62889cd920f4bc3be813ab1e83b475f`, and timestamp September 22 at 21:44:01 PDT
(September 23 at 04:44:01 UTC). Repeated pasted sections are the same event: PID, boot ID, command,
and timestamp all match. The crash predates the Candidate 17 repair commit at 04:56:50 UTC, so it
is Candidate 16 evidence and does not test Candidate 17.

The accompanying `sidecar(20260923-063728).log` is 11 lines, 1,102 bytes, SHA-256
`1bb1ef74c2c1dace60872edcb0ffed79b186ec552b41e1ae75c9ee9bbeb14286`. It shows successful
economy, Hauling, localization, rotated-log replay, and live `Game.log` watcher startup. The two
optional emote providers returned HTTP 404; chat explicitly continued without those emotes. The
log contains no capture, OCR, Mining, refinery, scanner, process, or fatal error. It also contains
no held-`F` input diagnostics.

The later held-`F` diagnosis and Candidate 18 repair are recorded above.

## Alpha23 Candidate 16 pointer-mode isolation — field verified September 22, 2026

Branch: `agent/alpha23-candidate16-pointer-mode-isolation`, based on packaged-verified Candidate 15
artifact `10596449945` and native archive SHA-256
`5d2e130648131faa03f9688f850bf306b5c7e39ff925971233fc735f2965da61`. Upstream remains
frozen at v0.1.47 `e482c1ce3d461b390079486115293535be9b2ab7`.

**Candidate 15 repaired and field-confirmed the refinery timer, but its normal-launch pointer path
failed.** Gabe supplied a complete Electron log and sidecar log with SHA-256
`bd47d9c85aa5e3f6b73c772ae665a69a74c6f5b0bd064e321c0c3934ff082c86` and
`fa2da1a835204df3d5c5447927c58df1bd37740eeb84e1829254ff3c63699532`. Normal native KDE
capture restored its prior portal approval without another chooser, delivered frames in 29–35ms,
and accepted one Lindinium refinery job four times. That confirms the portal restore token,
selected Star Citizen stream, normal capture, and Candidate 15 refinery parser all worked.

The same log proves a separate input-mode defect. The exact session binder reported a direct,
non-Gamescope Star Citizen PID, but held `F` still queried `gamescope-display`. The controller read
the normal Wine/XWayland host `DISPLAY` at 3840x2160 and scaled its point onto the 6360x2160 overlay.
It classified `5722,2077` as a widget, focused ArchVerse, and pinned its compositor mouse stream,
while the native click arrived at `3335,1288`. Because `F` is Star Citizen's ordinary interaction
key, this false coordinate domain made Star Citizen and ArchVerse appear to fight over the cursor.

Candidate 16 makes a verified Gamescope PID mandatory before reading or scaling a process display
as a nested pointer source. Normal Wine/XWayland sessions fall through to the existing host uIOhook
or X root pointer without scaling. Switching to a normal session clears cached Gamescope display
state. The existing focus handoff, held-`F` widget ownership, physical button forwarding, and direct
Gamescope behavior remain unchanged. A regression covers normal refusal, real Gamescope mapping,
and Gamescope-to-normal cache disposal.

Remote source commit `4f9f94c2907470fc095859ee659c465173e647e2` has exact tree
`65b213b50c2ae138754806741789f0b20441b0f5`. Workflow run `35488559407` passed the complete
source, packaged Electron, capture, pointer, refinery, RapidOCR, configuration, age-band, and widget
integration gates. Artifact `10598690018` produced
`ArchVerse-Native-0.1.47-r31.alpha23.candidate16.tar.gz`, SHA-256
`244c4da008883a3bff8143078bda85c2a4f23450e11a459f2e5cc3c303483091`. Independent streaming
verification passed all 1,657 internal manifest entries. The Candidate 15-to-16 comparison found
only the intended pointer controller, package/provenance/field-guide changes, the updated inherited
pointer test, and the new mode-isolation test; all other files and all five symlinks match. Packaging
is **verified**.

**Both launch-mode field gates are now verified.** Gabe first reported that Candidate 16's normal
Wine/XWayland run worked without an observed issue. The supplied normal Electron and sidecar logs
confirmed that the native KDE portal stream, refinery reader, widget interaction, and host-coordinate
pointer path operated together without the Candidate 15 cursor fight.

Gabe then completed a roughly 91-minute Gamescope run and reported no observed issue. The complete
Gamescope Electron log, SHA-256
`46a1a7857fc9a979c917254c01d4346658ccbba69377292a5ba879356f21f059`, and sidecar log,
SHA-256 `a4227cafd7a4a831a7174af78313adaae4016c5fcf454a8229b51d3ba1016d58`, show:

- exact Star Citizen PID binding to its Gamescope ancestor and direct `gamescope-pipewire` capture
  from PipeWire node 143 throughout active play;
- 353 capture heartbeat samples at 9 ms minimum, 62 ms median, 69 ms p95, and 79 ms maximum;
- 1,066 Mining OCR observations at 23 ms minimum, 189 ms median, 315 ms p95, and 453 ms maximum;
- 354 Mining heartbeats with zero pending or failed IPC, 265 signature detections, 159 commit
  submissions, 154 acknowledgements, and no rejected commit;
- 141 sidecar Mining signature events admitted by Game.log vehicle authority plus an exact Resource
  Signature value;
- four accepted refinery reads at LEVSKI with a decreasing timer;
- successful held-`F` interaction with Mining, Hauling, Notepad, Battaglia, Twitch chat, and generic
  widgets, followed by focus and click-through restoration; and
- successful Gamescope Location Sync to Crusader.

Non-blocking recovery evidence remains visible and must not be hidden: five bounded vehicle-gate
GET timeouts retained the last confirmed state and recovered; one RapidOCR native error recycled the
worker and used Tesseract fallback; and a final Mining commit timeout retained the newest result while
the game was quitting. After the main Star Citizen PID exited, Wine briefly exposed a transient
replacement PID outside the prior Gamescope ancestry. That exit-time race attempted one normal portal
session, which was denied, and briefly captured a fallback desktop frame before the PID disappeared.
It did not affect active gameplay, but session-shutdown cleanup is a future hardening item. The
sidecar also received four `400 bad_size` responses while trying to share a rotated 4 MiB Game.log;
local readers continued normally, so this is a separate cloud log-share defect.

Candidate 16 is therefore the **field-verified Linux integration baseline** for normal KDE
Wine/XWayland and Gamescope. It is not yet a current Arch KDE or Nobara KDE distribution release.
Fresh distro packages must still pass dependency, installation, launch, portal, direct Gamescope,
widget, and upgrade/rollback checks. Widget development may now continue from Candidate 16 under
`docs/LINUX-WIDGET-DEVELOPER-HANDOFF.md` without freezing ordinary widget UI and feature work.

## Alpha23 Candidate 15 refinery reader repair — September 20, 2026

Branch: `agent/alpha23-candidate15-refinery-reader`, based on packaged-verified Candidate 14
artifact `10592371411` and native archive SHA-256
`4b822d196d9769d67bd872732f9ca52cb59367a285eb040765fe7a6b367`. Upstream remains
frozen at v0.1.47 `e482c1ce3d461b390079486115293535be9b2ab7`.

**Candidate 14 normal KDE field capture passed, but the refinery reader failed.** Gabe supplied a
complete normal X11/XWayland Electron log and sidecar log with SHA-256
`2b5d1f166ca104ba946973610c1e82ade079609ae12a110ffb64f4706ee24615` and
`2c04bd2fcdae0267b3ce363555754d02121cc41d30d8b8d8b6f2e80864e0bc5a`. The native KDE
portal retained the selected 6270x2160 Star Citizen stream, normalized its 3786x2160 center game
view to 3840x2160, and normally delivered frames in 28–37ms. Mining and Hauling worked in the same
run. The refinery lane completed one logged slow read in 2912ms but produced no refinery result,
job, state change, or widget event. A completed OCR request therefore reached the classifier, but
the strict title/label/timer geometry did not create a job.

Gabe then supplied the exact 2048x1180 refinery frame, SHA-256
`788582f14018936d5622e1460c84b5735ca9c9d37fb937565c01bc12e022e0fa`. Candidate 14's
RapidOCR reads the default refinery crop as `REFINEMENT CENTER CURRENTBALANCE: 10.O53,914 AUEC`
and merges the countdown into `TIME REMAINING 56m 43s`. That proves the primary failure: the old
classifier rejected a duration on the label's own OCR line because it searched only a different
line to the right. The crop also trims `LEVSKI` to `KI`; Candidate 15 rejects that truncated
two-letter station instead of assigning a misleading location. The exact field OCR output is now a
regression fixture and produces a 3403-second Lindinium job.

Gabe also supplied a Candidate 14 Gamescope Electron log and sidecar log with SHA-256
`77e4327ac4cbbfe6fb9bb2dc3b30bbf3150e92e462f4fdc098ff47140b60eb39` and
`c65ad57a481756a6b7b702da5badd16235fe474159c0dd67792db666bd26d831`. Direct Gamescope
PipeWire capture remained healthy at 58–72ms. The refinery lane completed repeatedly every about
18 seconds in 2493–3176ms but never produced a job. This independently locates the Gamescope
failure after capture in the same shared refinery classifier. Candidate 15 therefore keeps the
protected Gamescope helper unchanged and applies the parser repair to both launch modes.

The existing parser required nearly exact `Refinement Center` and `Time Remaining` text, then
required an h/m/s duration on the same row, to the right, and within 560 pixels. It did not accept
days, `HH:MM:SS`, a timer merged into the label line, or a timer below the label. After 00:27:49Z,
Game.log also retained active Prospector ship-channel authority, which suppressed every auxiliary
OCR lane, including refinery, for the rest of the session. Separately, the Resource Signature
worker returned 5001 RapidOCR native errors between 01:51:21Z and 02:38:42Z. Tesseract kept Mining
functional, but the live worker was reused after each identical OpenCV function-signature error.

Candidate 15 changes only the refinery/background OCR behavior, bundled sidecar classifier, and
isolated RapidOCR client:

- Refinery titles and Time Remaining labels tolerate common OCR substitutions.
- Timers may be on the label line, beside it, or below it. Days and `HH:MM:SS` are accepted.
- A stale active vehicle state permits one refinery-only probe every 15 seconds after 12 seconds
  without a Resource Signature. An active signature lock still keeps Mining exclusive, and all
  other auxiliary readers remain deferred.
- Bounded `[ocr-refinery]` diagnostics report the engine, actual pixel region, line count, result,
  job count, rejection reason, and a capped OCR sample.
- A native RapidOCR request error discards the still-live worker. The next frame starts a clean
  worker instead of repeating one poisoned native state indefinitely.

**Automated verified locally:** TypeScript, source duration/refinery fixtures, packaged Candidate 15
refinery API and rejection diagnostics, active-authority scheduling markers, RapidOCR worker
recycling and next-frame recovery, Candidate 11 cargo rejection, Candidate 13 native portal, and
Candidate 14 portal-reply/Gamescope-isolation regressions. JavaScript syntax, workflow YAML, and Git
whitespace checks pass.

**Automated verified in packaged CI:** run `35485882713` passed against source commit
`294c05da3277722e680d722de52011ee922defb2`, exact tree
`8b761958bc98a6c7a98a712bc62eff665bde99c6`. The verified Candidate 14 archive gate, upstream
checks, inherited capture/session/cadence regressions, real Electron checks, renderer/IPC audits,
Linux bridge and main startup, configuration and age-band controls, Candidate 15 regressions, and
the complete staged widget/sidecar integration all passed.

**Packaged verified:** artifact `10596449945`, `ArchVerse-Alpha23-Candidate15-field-test`.
Artifact ZIP SHA-256 `ce68d3ef8a5cda7b03b590ece4fa805882e200875987a61b3c39c10b537376d3`.
Native `ArchVerse-Native-0.1.47-r31.alpha23.candidate15.tar.gz` SHA-256
`5d2e130648131faa03f9688f850bf306b5c7e39ff925971233fc735f2965da61`.
Independent streaming verification passed all 1656 internal file hashes. Comparison with Candidate
14 found 1646 unchanged files and five unchanged symlinks; only the eight intended refinery/OCR,
version, provenance, and field-guide files plus two Candidate 15 tests differ. Both in-game
launch-mode gates remain **unverified**.

## Alpha23 Candidate 14 KDE session-handle repair — September 19, 2026

Branch: `agent/alpha23-candidate14-kde-session-handle`, pinned to packaged-verified Candidate 13
artifact `10588907705` and native archive SHA-256
`64c5a5752e7d4a70790ddb7e967a570a153f03c77982dcec8406fe0dd6f49093`. Upstream remains
frozen at v0.1.47 `e482c1ce3d461b390079486115293535be9b2ab7`.

**Candidate 13 normal KDE field gate failed before window selection.** Gabe supplied separate
normal and Gamescope Electron/sidecar logs. Their SHA-256 values are normal Electron
`2851bafb42d896da7e01856ff25bc3e91bb31b9db861a87f159f2a1d86f849d5`, Gamescope Electron
`0db2a19ef34e8e256adfd7bfc789ba075c8afef5b8029c1212b61d2acf97f493`, normal sidecar
`9475c48f9f9f778c2b3d3c88e2d54f83c02f0cbc881190ede09f5a76aedfa0e4`, and Gamescope sidecar
`37fd6f257ffdead92632572b0e9e9b0a5552be13009da302f266d9f0e465e84b`.
The normal helper bound Star Citizen PID 51528, called `CreateSession`, and exited 119ms later with
`CreateSession returned no session_handle`; it never reached portal `Start`, so KDE had no reason
to show its chooser. The fallback then hit the known X11 MIT-SHM BadMatch and used Spectacle at a
2571ms median capture time across 46 heartbeat samples. Mining still committed four signatures.

The failure is an exact D-Bus type mismatch. XDG ScreenCast specifies `session_handle` as type `s`
for historical compatibility, although its contents are an object path. Candidate 13 requested
only type `o` from GLib, so a valid KDE string reply looked absent. Candidate 14 accepts the
required string representation, defensively accepts an object-path-typed representation, and
validates the contents with GLib's object-path validator. Missing, incorrectly typed, and malformed
portal replies now report the actual D-Bus type where available. A compiled helper self-test covers
the specification string, object-path compatibility, wrong type, malformed path, and missing value.
Real cancellation, stream termination, and one-attempt-per-game quarantine remain unchanged.

**Candidate 13 Gamescope field capture passed:** the direct Gamescope PipeWire path captured at a
61ms median across 56 heartbeat samples and committed 27 Mining signatures. Candidate 14 does not
modify either Gamescope helper, the capture router, OCR workers, input, sidecar, widgets, or
configuration. The static Candidate 14 gate retains exact hashes for both Gamescope implementations.
Normal KDE chooser appearance and native capture cadence remain **unverified in game** until Gabe
tests the packaged Candidate 14 archive. Distro publication remains disabled.

**Automated verified locally:** JavaScript syntax for the staging script and the Candidate 14
source regression, including the specification-required string lookup, content validation,
diagnostics, and Gamescope hash guards. This workspace lacks `pkg-config` and native development
headers, so strict C compilation and the executable self-test are delegated to the pinned CI job.

**Automated verified in packaged CI:** run `35468978412` passed against source commit
`8144ae7dc8df92b093f18fed9cfc1738ae351824`, exact tree
`31a9b48cd727851f0832e2a1d4349c6c4903205f`. The strict native C build and executable portal
reply self-test passed first, followed by the pinned Candidate 13 archive and manifest gate,
upstream checks, all inherited capture/session/cadence regressions, real Electron raw-frame tests,
renderer/IPC audits, Linux bridge and main startup, configuration and age-band controls, and the
complete staged widget/sidecar integration.

**Packaged verified:** artifact `10592371411`, `ArchVerse-Alpha23-Candidate14-field-test`.
Artifact ZIP SHA-256 `d4632d56cf375b2e6c1b4bf7e2e0e5b2834f5a6ed9d634a00fb2bd5e93b9808b`.
Native `ArchVerse-Native-0.1.47-r31.alpha23.candidate14.tar.gz` SHA-256
`4b822d196d9769d67e2d67bd872732f9ca52cb59367a285eb040765fe7a6b367`.
Independent streaming verification passed all 1654 internal manifest entries, 23 protected hashes,
and five symlinks without relying on the host's unreliable large-file extraction. Comparison with
Candidate 13 found only the native helper/source, Candidate 14 regression, version/provenance,
checksums, and field guide changed. Both Gamescope implementations match their protected hashes.
Normal KDE chooser appearance and native capture cadence remain **unverified in game**.

## Alpha23 Candidate 13 native normal portal capture — September 19, 2026

Branch: `agent/alpha23-candidate13-native-portal-pipewire`, based on packaged-verified Candidate 12
artifact `10532024821` and native archive SHA-256
`c7d83050f1b28299f20880f182c5acba8a3ac93993d34eb6ed28ed78f7c54d46`. Upstream remains
frozen at v0.1.47 `e482c1ce3d461b390079486115293535be9b2ab7`.

Gabe chose not to field-test Candidate 12's remaining Electron canvas/PNG path and authorized the
recommended native normal-capture replacement. Candidate 13 keeps Gamescope byte-for-byte separate.
For a normal KDE Wayland session, a small native helper requests one WINDOW through the XDG
ScreenCast portal, opens only the returned restricted PipeWire remote file descriptor, and consumes
the selected node through GStreamer `pipewiresrc`. The helper retains the approved session, stores
the portal's rotating restore token in the canonical config directory, and emits bounded raw BGRA
snapshots. A display request is cropped before raw transfer when the source geometry is known;
Location Sync still requests the complete canvas before its top-right crop. The Electron canvas,
PNG encoder, XComposite, and Spectacle do not participate in the normal steady-state path. True X11
retains its isolated Electron/X11 stream as a separate fallback.

The method remains `portal-pipewire-window`, exact Star Citizen PID/start-time binding remains, a
failed/cancelled/ended helper is still quarantined for that game process, and one live KDE chooser
still pauses screenshot fallbacks. The direct Gamescope helper, input, OCR workers, Mining catalog,
sidecar, configuration API, and widgets are unchanged.

**Automated verified:** Candidate 12 archive ZIP and internal manifest; strict `-Werror` native C
compilation; linked GStreamer element self-test; JavaScript syntax; native-helper selection and
arguments; exact raw BGRA byte/size validation; real Electron BGRA bitmap decoding; pre-transfer
display crop request; XID churn retention; PID/start rebind; all inherited capture/session/cadence
regressions; renderer/IPC audit; Linux bridge; Electron main startup; configuration controls; and
widget/sidecar integration. CI run `35459389538` passed. Tested source commit
`aa32610932c358e6730da618410210a969756320` has tree
`a61f236ef61bb318a092d3e071170f6833358266`.

**Packaged verified:** artifact `10588907705`, `ArchVerse-Alpha23-Candidate13-field-test`.
ZIP SHA-256 `de44dd018c9b322d372d908428edb0c1b61c3ca256ab01a757398d383eac7e88`.
Native `ArchVerse-Native-0.1.47-r31.alpha23.candidate13.tar.gz` SHA-256
`64c5a5752e7d4a70790ddb7e967a570a153f03c77982dcec8406fe0dd6f49093`.
All 1653 internal manifest entries and 23 protected hashes passed. Independent Candidate 12
comparison found only the intended capture files, native helper/source, raw decoder, tests,
version/provenance, checksums, and field guide. Both Gamescope helpers are byte-identical to
Candidate 12. The later Candidate 13 field result and Candidate 14 repair are recorded above.

## Alpha23 Candidate 12 normal portal latency — September 18, 2026

Branch: `agent/alpha23-candidate12-lossless-portal`, pinned to packaged Candidate 11 artifact
`10477397738` and native archive SHA-256 `60406e891af0bf881b8c041de455c087192e23608a499fc49439d0cff652bf47`.
Upstream target stays frozen at v0.1.47 `e482c1ce3d461b390079486115293535be9b2ab7`.

**Candidate 11 normal capture field gate failed.** Gabe supplied a long mixed-launch Electron
log and sidecar log with SHA-256 `126b6d04df8ad6fc5499ef695a1a774c74deda9098b24c674f46804d496571da`
and `1429f3b439174884e864844ec94497e93cf569ce7febf7d125ad6480b17b95a4`.
The Gamescope session bound PID 27064 to Gamescope PID 26566 and retained direct
`gamescope-pipewire`: 371 heartbeat samples have median capture 63ms and median tick average
370ms. The sidecar logged 21 confirmed signature events across the run, including repeated values.
Normal launches bound
PIDs 215757 and 220359 separately; KDE approved one portal stream for each, with chooser waits
around 25s and 40s. There is no evidence of repeated chooser requests for the same PID or a
competing Spectacle request before each approval. The first stream ended immediately before that
game session was released. The second remained approved but its detailed-scene nativeImage PNG encode had median
862ms (393 summaries) against a 700ms caller deadline. 326 deadlines sent capture to slow
Spectacle; 255 Spectacle heartbeat samples had median capture 2524ms and median tick average
3067ms. The portal captured usable frames with live tracks in between. XID capture returned
MIT-SHM BadMatch and cooled down. The sidecar confirmed signatures during normal capture, while
an unrelated rotated Game.log upload repeatedly returned `bad_size` at 4194316 bytes.

Candidate 12 changes only the isolated normal portal encoder and its caller deadline. Encode the
complete RGBA canvas in a standards-compliant lossless PNG with filter None and stored DEFLATE
blocks; no scene-dependent nativeImage PNG compression or libvips inside the renderer. Use a
1400ms soft deadline to retain occasional slower approved frames; keep the eight-second hard
stall quarantine and PID/start-time session binding. No Gamescope helper, input, OCR crop,
Mining catalog, sidecar, configuration or release behavior changes. Both launch modes still
require separate field tests; Candidate 12 remains quarantined pending field verification.

**Automated verified:** full Candidate 11 archive SHA and 1647-file manifest, protected
file hashes, staged Candidate 12, exact PNG RGBA/CRC and a 900ms delayed frame that now reaches
the caller, inherited chooser/session regression, renderer/IPC audit, Linux bridge and main
startup. CI run `35308592319` passed upstream checks, pinned baseline and protected-file gates,
packaged regressions, real Electron pixel decoding, configuration controls and widget integration.
Remote source commit `42e73c9f83a44a70e8efa9ee2324eb9f85d090c2` has tree
`dad5d252d1c95ed48c55fa56aacac6ca7eacbe68` (a documentation-only follow-up may advance
the branch without changing this tested source tree).

**Packaged verified:** artifact `10532024821`, `ArchVerse-Alpha23-Candidate12-field-test`.
ZIP SHA-256 `7b7c3c010ed33ba753aa35cb94d755b497368f0a3df42f93e438610f41578eba`.
Native `ArchVerse-Native-0.1.47-r31.alpha23.candidate12.tar.gz` SHA-256
`c7d83050f1b28299f20880f182c5acba8a3ac93993d34eb6ed28ed78f7c54d46`.
The 1648-entry internal manifest passed. Independent Candidate 11 comparison found only the
normal portal encoder and caller, package version/provenance, release text, checksum manifest,
and regression tests changed. A temporary Electron extraction file in the baseline comparison
directory was not a packaged file. Gamescope capture, Mining sidecar and overlay input match
Candidate 11. The first local tar extraction truncated Electron; streaming that single file
from the original tar recovered the expected manifest hash. In-game chooser appearance and actual
normal-capture cadence remain unverified; capture and signature timing must be measured in both
launch modes independently before release.

## Alpha23 Candidate 11 portal and cargo repair — September 17, 2026

Branch: `agent/alpha23-candidate11-portal-and-cargo`, based on packaged-verified Candidate 10
commit `282e7ca3b07d691309a3b231f50aafd38d2ae4b5`, artifact `10427872184`, native SHA-256
`0983ef18d0b56a0e5a1ebe8e92f641055af7cc072b962d9cd1d1f38ee2b4a8fc`. Upstream stays
frozen at v0.1.47 `e482c1ce3d461b390079486115293535be9b2ab7`.

**Candidate 10 normal-capture field gate failed.** Gabe supplied two complete Electron logs and
one short sidecar log with SHA-256 `2eb6b00322a64cd06e759d0f718955fdc1e1e515b01f05d690dcc97f2e6aba68`,
`d38ad876492a3968598ad3df2c09fc42a015002647854047653fc0b8c1b48ab7`, and
`f352a0380ec2ffba5d8d083464dfaf6bc11d69c648c40c87f3674172c4428979` respectively.
KDE portal reported a ready 3840x1322 window in both runs. Concurrent Spectacle fallback could
open a competing chooser before the portal approval finished. The first portal frame emitted a
sharp/libvips C++ assertion inside the Electron renderer; each log then recorded one 700ms frame
deadline and an outstanding frame request for the remainder of the run (184 and 314 fallback
messages). Spectacle remained functional at median 2466/2557ms capture, yielding median full
scanner ticks of 2803/2907ms; OCR medians were 162/168ms. Mining acknowledged 9 and 2 signatures
respectively with no Mining IPC failures. No direct `gamescope-pipewire` frame is in these two logs,
so Gamescope is not field-verified at Candidate 10. The second run also admitted cargo text
`EXODUS | Volume:6066000uScU | X 16,000` twice as RS 16000 while Game.log vehicle authority was
active. The exact catalog and distinct-frame guard alone cannot reject a repeated item quantity.

Candidate 11 changes only the isolated normal-window helper/parent/preload encoder, normal capture
selection handling, and mirrored local/sidecar Mining cargo admission:
- A pending KDE WINDOW selection pauses normal capture and Location Sync fallbacks. Spectacle
  cannot obscure the chooser. Failure/denial retains the existing one-attempt-per-game rule.
- The helper uses Electron `nativeImage` to encode the full RGBA canvas as PNG, converting BGRA
  explicitly without sharp/libvips in the renderer. A real packaged Electron preload test must
  run this encoder; Node-only testing was inadequate in Candidate 10.
- A crashed renderer reports a terminal error. A frame that never replies is quarantined after an
  eight-second hard deadline. Slow frames within the deadline still retain approved sessions and
  late-frame reuse; no automatic re-prompt occurs for that Star Citizen PID/start identity.
- OCR crops containing `Volume:` or SCU units cannot authorize RS values, even if the value is
  split onto another OCR line. Both local admission and the sidecar parser reject the exact field
  text. Genuine 21350 and 2000 scan examples remain admitted, with exact catalog and Game.log
  authority unchanged.
- The normal portal's successful frame uses the stream's 1600ms distinct-frame window. The
  Gamescope direct PipeWire helper, overlay input, OCR workers, widgets, and configuration are
  protected unchanged.

**Automated verified:** local chooser/stall/mode, cargo parity, encoder channel-order/budget,
preload, inherited cadence and capture/session suites. The full Candidate 11 CI run
`35173315499` passed upstream checks, pinned Candidate 10 verification, packaged regressions,
real Electron encoder and renderer checks, configuration and age-band controls, and widget
integration. Source commit `02959227ce5bd96daf6efad1bd0666f6f0f5c2c7` has exact tree
`d589ddcf886052a7271692c80fb415893270cc6d`.

**Packaged verified:** artifact `10477397738`, `ArchVerse-Alpha23-Candidate11-field-test`.
Artifact ZIP SHA-256 `e7cf113edb401c721f1b766677a0e3f1f67c9b1405c7794c79173721e80cf8e5`.
Native `ArchVerse-Native-0.1.47-r31.alpha23.candidate11.tar.gz` SHA-256
`60406e891af0bf881b8c041de455c087192e23608a499fc49439d0cff652bf47`.
Independent archive verification passed the full 1647-entry internal hash manifest and all
20 protected-file hashes. Only the intended capture, Mining admission, sidecar parser,
version/provenance and test files differ from Candidate 10. The direct Gamescope helper,
Electron runtime, OCR workers and input files match Candidate 10. This workspace initially
truncated the large Electron executable during extraction; direct archive streaming matched
its expected SHA-256, and re-extraction of that file made the full manifest pass. Provide
smaller download parts with a reconstruction checksum to address the earlier corrupt-file warning.

Candidate 11 in-game logs arrived September 18. Gamescope direct capture and Mining confirmation
worked; normal KDE capture remains too slow. See Candidate 12 above. Publication remains disabled.

## Alpha23 Candidate 10 capture cadence — September 16, 2026

Branch: `agent/alpha23-candidate10-capture-cadence`. Upstream remains v0.1.47,
`e482c1ce3d461b390079486115293535be9b2ab7`. Start from packaged-verified Candidate 9,
source `11cbca49ca9a92f17927463b544b0d0cf37b06de`, artifact `10425834446`,
archive SHA-256 `fff229eac04f64de84fa51f8ffacd9f296131b13fbfbfa391a6f80398afb83b9`.
Candidate 9 source/handoff checkpoint is `2a62056e5141d7b034f9e3f7387ee803744a88c2`.

**Candidate 9 field gate failed.** Gabe supplied normal and Gamescope Electron logs and the
fresh Gamescope sidecar log. Normal KDE approval remains latched; the approved 3840x1642 live
track spends about 1087 ms in canvas PNG encoding, repeatedly missing the 700 ms frame deadline.
Normal capture consequently uses slow Spectacle, although Mining can confirm signatures there.
Gamescope direct PipeWire is alive: node 219, 6270x2160 canvas, display crop 3786x2160, roughly
58–64 ms capture. In the mixed-mode log, complete scanner ticks take roughly 8.1–8.45 seconds,
so the existing distinct-frame fast confirmation expires before each matching read. After the wait
clears, matching frames 218 ms apart confirm. The separate fresh Gamescope log has inactive
vehicle authority (`source=none`) and no numeric OCR. Its sidecar log contains watcher/seed
messages only. Gabe subsequently supplied game(3).log, covering 01:56:55–02:02:17 UTC.
The actual packaged parser recognizes exactly one vehicle event: local MISC_Hull_B control release
at 01:59:03.158, with zero ship-channel joins or later control grants in this snapshot. The actual
packaged sidecar replay, explicitly watching this uploaded path with sync/sharing disabled, returns
active=false/source=none. This is consistent with the fresh gate; it does not prove physical on-foot
status, and the snapshot ends before the fresh Gamescope app begins at 02:02:43. A Janus maximum
publishers error is present, but its role in missing channel joins is unproven. Startup already
replays live vehicle-control and ship-channel events. Never substitute radar pixels or signature
vocabulary for Game.log authority.

Candidate 7→8 changed normal exact-XID capture to bounded MIT-SHM retry/cooldown, fixed the
portal renderer to use a trusted local file origin, and accepted the one user-approved Wayland
window source. Candidate 8→9
changed only the normal portal parent/helper/preload: stable PID/start binding, approved-session
retention and frame diagnostics. The direct Gamescope helper remained byte-identical throughout.
The eight-second remote Fabricator have-list await existed in Candidate 7 too; failed requests
left the retry timestamp stale, exposing the same wait on every scanner tick when Fabricator is
armed. Capture backend/coordinate state also leaked between normal and Gamescope game sessions.

Candidate 10 repairs this capture/cadence behavior group:
- Remote Fabricator catalogue refresh is asynchronous to the capture tick, shared with the upload
  drain, single-flight, and retried after 30 seconds on failure. Last confirmed catalogue survives.
- Exact game PID/start/Gamescope identity resets capture backend, coordinate size and probe state.
  Late probes from older sessions are discarded. Gamescope fallback upgrades try direct PipeWire
  first; normal portal/XID sources stay outside Gamescope Mining and Location Sync routes.
- Only normal-window preload encoding changes: canvas RGBA readback goes through the existing
  packaged sharp library in the isolated portal helper, lossless PNG compression level 0, one
  native worker, disabled native cache, 16-million-pixel budget and three rotating private files.
  Full canvas/coordinates, approved stream retention and distinct video-time tokens remain. Frame
  age starts at canvas readback rather than after encoding.

**Automated verified locally:** stalled remote refresh/single-flight/cooldown/cache tests; actual
capture function exercised across both mode transitions, PID reuse, Gamescope fallbacks and direct
upgrade; actual preload busy/repeated-frame/full-canvas/encoding error/track-ended tests; native
PNG exact pixel round trips at 3840x1642 and 6270x2160 plus allocation budget rejection; inherited
Candidate 6 distinct-frame confirmation and Candidate 9 session quarantine tests. Native encoding
of synthetic opaque random textures measured 38 ms and 217 ms respectively on this host. These
are encoder measurements, not field capture timings.

**Automated verified in packaged CI:** run `35047545531` completed successfully against source
`82829e36de78519079858662d00d9ebb9885ad10`, tree `90aeb950df68c9515543f9d97b4cbf2b7551baeb`.
Upstream typecheck/reppage/repscan/repname gates; native syntax and renderer IPC audit; Linux bridge
and main startup; inherited Candidate 6 confirmation, Candidate 8 XID/Gamescope, and Candidate 9
session gates; Candidate 10 cadence/mode/Location Sync, preload and native encoder gates; actual
packaged Electron retained insecure-origin negative plus secure-renderer positives; canonical
config E2E; five ageband controls; complete staged widget DOM suite including pair merges passed.
The inherited Candidate 9 preload test ran against pinned Candidate 9, while Candidate 10's preload
test exercises the new encoder transport. CI native random-texture encoding measured 13 ms and
15 ms respectively. The local canonical-config test was blocked by this host's restricted network
interface introspection; unchanged packaged config E2E passed in CI. No application workaround
was introduced for that host restriction.

**Packaged verified:** artifact `10427872184`, `ArchVerse-Alpha23-Candidate10-field-test`.
ZIP SHA-256 `64e4a7974525822c64122a0a01f621d4a8f20181497315b91cdb38ce4f31ccd5`.
Native `ArchVerse-Native-0.1.47-r31.alpha23.candidate10.tar.gz` SHA-256
`0983ef18d0b56a0e5a1ebe8e92f641055af7cc072b962d9cd1d1f38ee2b4a8fc`.
Independent archive verification checked 1644 regular files, the complete internal hash manifest,
20 protected file entries, all five unchanged symlinks, executable ELF runtime, exact new source
and test bytes, and every unchanged baseline file/mode. App changes versus Candidate 9 are only
capture.cjs, normal-window preload, the added encoder, and package version metadata. No runtime,
sidecar, OCR worker, Gamescope helper, input, widget or configuration bytes changed.

**Candidate 10 normal-capture field gate failed on September 17.** See Candidate 11 above for the
two logs, encoder crash, competing selector, slow fallback and cargo false positive. Its Gamescope
field gate remains unverified. Distro publication stays disabled.

Next step: Gabe tests packaged Candidate 11 in Gamescope and normal capture separately,
including fresh Game.log vehicle authority after seat/ship entry if authority remains inactive
aboard. Standing push authorization and best-effort advance context-capacity
notice remain in effect; no exact chat capacity meter is exposed.

## Alpha23 Candidate 9 lifecycle repair — September 16, 2026

Branch: `agent/alpha23-candidate9-portal-session-repair`. Upstream stays frozen at v0.1.47,
`e482c1ce3d461b390079486115293535be9b2ab7`. Baseline is packaged-verified Candidate 8,
remote implementation `275abd7e32bf596c555480c655b75661866ea381`, artifact `10412447176`,
native archive SHA-256 `8919ba757eee1be95e8adf2f7dfde7c658ec7060081842b75604a186ae94807f`.

Candidate 8 **failed the normal-launch field gate**. Gabe reported repeated KDE chooser openings
without persistent capture while OBS recorded correctly; Gamescope remained working. The log showed
portal readiness followed by 14 frame deadlines. The parent destroyed the approved stream after two
700 ms frame timeouts, and its session key also included an XID that changed during discovery.
The exact-XID fallback still reported BadMatch, so Candidate 8's MIT-SHM repair is not field verified.

Candidate 9 changes only the isolated normal-window parent, helper and preload. Capture approval
is bound to exact StarCitizen.exe PID plus process start ticks. Slow or repeated video frames and
XID rediscovery retain the approved session. The 700 ms caller deadline remains, but the outstanding
wire request stays occupied until its reply arrives; a recent late response can be consumed by the
next probe. Denial, initialization failure, helper death and track termination disable capture for
that game process. A new PID/start identity permits one new attempt. Bounded diagnostics distinguish
video readiness, draw, PNG encoding, blob reading and file writing, including a stalled async stage.
Repeated media time retains an identical frame token so Mining's distinct-frame guard remains.

Local lifecycle and actual-preload regression suites passed. Negative controls against the inherited
Candidate 7/8 parent reproduce both two-deadline destruction and XID-based helper recreation. The
actual preload test also identifies a stalled PNG callback and checks diagnostic-timer cleanup.
All six new CJS files and the staging script passed syntax checks; workflow YAML parsed and Git
whitespace checks passed. Implementation checkpoint: `b76b8bbd07d317523bebdfb6645746be5152bd4f`;
follow-up regression/evidence changes are recorded by the generated handoff's current commit.

Gabe explicitly approved pushing Candidate 9 on September 16, 2026 and renewed standing permission
for future ArchVerse pushes to `gbmccray32-boop/sc-overlay-for-Arch-Linux`. This resolves the earlier
automatic-review authorization block. Candidate, field-test and release gates still apply.
Remote implementation: `11cbca49ca9a92f17927463b544b0d0cf37b06de`; equivalent local source:
`b87e21580b84fceb8fca307320241f3f256ce79c`; matching tree:
`9603c3f30cbee4c028c1991ab03face24191e11e`. CI run `35043449672` passed upstream source,
protected-file staging, renderer/IPC, Linux bridge, startup, Candidate 6/8 regressions, Candidate 9
lifecycle and actual-preload regressions, real Electron secure-renderer checks, the retained
Candidate 7 insecure-origin negative control, config E2E and all five age-band negative controls.
CI run `35043449672` is **Automated verified**: every step passed, including the final complete widget
DOM suite with pair merges. Artifact `ArchVerse-Alpha23-Candidate9-field-test`, ID `10425834446`, is
**Packaged verified**. Downloaded ZIP SHA-256:
`d893bb744f3f8c7e0f1e116b76c92f240e16b764e71e4d4da9e949afe2942d49`.
Native archive SHA-256:
`fff229eac04f64de84fa51f8ffacd9f296131b13fbfbfa391a6f80398afb83b9`.
Independent verification checked ZIP integrity, native checksum, every one of the 1,639 regular-file
manifest entries, all 20 protected-file hashes, embedded version/provenance, exact Candidate 9 source
bytes and the executable x86_64 Electron binary. The downloaded app also matches every unchanged
Candidate 8 app file and symlink. Field status remains **Unverified**.
Gamescope direct PipeWire, capture.cjs, Mining admission/cadence, main input, sidecar and config
remain hash-identical to Candidate 8. A complete local app comparison also verified that only the
three intended capture files and two package-version manifests changed; all other app bytes and
symlinks are identical. This is a quarantined field candidate, not a
release. Next: normal Wine/XWayland field testing followed by Gamescope.
Live PipeWire delivery speed and exact-XID BadMatch remain unverified until fresh field evidence.

Gabe requested an advance conversation handoff notice at approximately 75% capacity. Give a best-effort
notice as the conversation grows and prepare an updated handoff before continuing a long phase.
No exact chat-capacity meter is available; do not promise an exact threshold or guaranteed timing.

## Alpha23 Candidate 8 repair checkpoint — September 15, 2026

Branch: `agent/alpha23-candidate8-renderer-x11-repair`. Upstream remains v0.1.47 at
`e482c1ce3d461b390079486115293535be9b2ab7`. Baseline is checksum-verified Candidate 7 artifact
`10379013592`, native archive SHA-256
`b3fc023c2f10cff8c1f66136b0240ea1e8cb11c937ce272a60c3e0a898aea67a`.

Candidate 7 **failed the normal-launch field gate**. Its renderer attempted getDisplayMedia from
an insecure data: document, so navigator.mediaDevices was undefined before any KDE portal request.
The exact-XID fallback also failed with MIT-SHM BadMatch. Spectacle remained around 2.5 seconds
per frame; confirmed normal-session signatures arrived about 10.7 seconds apart. Gamescope retained
58–65 ms steady capture and correct signature announcements. No KDE reinstall is supported by this
evidence. The supplied electron and sidecar logs have SHA-256
`4dad6e1f6ad2b32afcb187d589a207561c4e720277614acdfee8b8c2b94e5876` and
`1483bba409eaaf5e27432c2c934d97ab37d5c5f39b48861d3a9308e3d2525b72`, respectively.

Candidate 8 loads a trusted local file document without disabling web security. Its preload checks
the secure context and display-media capability before requesting capture. It also removes the
minimum frame-rate constraint, which the real Chromium test proved was rejected before selection.
A real packaged Electron
test reproduces the Candidate 7 failure as a negative control and requires Candidate 8 to reach the
display-media request handler. KDE's single user-approved PipeWire source is accepted even when its
name is generic; X11 continues to match the exact Star Citizen window.

Exact-XID capture retries once with ximagesrc remote=true after shared-memory failure. Each attempt
has a 750 ms deadline and SIGKILL timeout cleanup. The non-shared-memory mode is retained after
recovery; a failed episode backs off for 60 seconds and resets only for a new exact session binding.
Mining and Hauling share one single-flight capture lane. All protected Candidate 7 files other than
capture.cjs and the two normal-window helper files remain hash-identical, including direct Gamescope
PipeWire, Mining admission/confirmation/transport, main interaction, sidecar, and configuration.

Local recovery, source-contract, syntax, renderer/IPC, Linux bridge, startup, and Candidate 6
regressions passed. Full packaged Electron, upstream, configuration, age-band negative controls,
and staged widget integration passed in CI. The actual Chromium test caught and corrected the
invalid minimum frame-rate constraint; it now reproduces Candidate 7's failure and requires the
repaired renderer to reach the display-media handler. This does not prove KDE approval or live
PipeWire video delivery: those remain field gates.

| Item | Evidence |
| --- | --- |
| Remote implementation commit | `275abd7e32bf596c555480c655b75661866ea381` |
| Equivalent local implementation commit | `3218928` |
| Matching implementation tree | `d1b9de0a7d5530fac67e093756678ce060d4206b` |
| CI | **Automated verified** — run `35007279134`, all steps passed |
| Artifact | `ArchVerse-Alpha23-Candidate8-field-test`, ID `10412447176` |
| ZIP SHA-256 | `5ece8d5f56e68bbdd145a69c32b23a9a4006f4db254aca845471a0f38832d99b` |
| Native archive SHA-256 | `8919ba757eee1be95e8adf2f7dfde7c658ec7060081842b75604a186ae94807f` |
| Artifact integrity | **Packaged verified** — GitHub digest, ZIP integrity, inner checksum, complete archive manifest, embedded version, protected files, and Electron binary verified |
| Field status | **Unverified** — normal Wine/XWayland first, then Gamescope |

This is a quarantined field candidate, not a release. Next: Gabe tests normal Wine/XWayland
Mining recognition, widget delivery, announcements, and full-window Hauling display-info capture;
then confirms Gamescope remains regression-free. Supply complete electron.log and sidecar.log
from both sessions. Only after both pass may Debian/Fedora packaging and release work resume.

## Alpha23 Candidate 7 field-test checkpoint — September 15, 2026

Candidate 6 field evidence confirmed that the remaining problem was capture transport, not Mining
OCR, the exact Resource Signature catalog, widget delivery, or announcements. In the normal
Wine/XWayland session, Spectacle capture had a 2,557 ms median and Mining signature confirmation
had a 2,682 ms median. The persistent Electron window helper failed 270 times with exit code 3, so
the normal session never acquired its intended low-latency stream. Under Gamescope, direct
PipeWire capture had a 61 ms median and signature confirmation had a 262 ms median. The supplied
screenshots also showed `r_DisplayInfo` at the far right of the full Star Citizen window; the
previous center-display crop removed it before Hauling Location Sync OCR could inspect it.

Candidate 7 adds a separate native-Wayland capture helper. Electron 42.7.1 obtains a Star Citizen
window stream through the XDG ScreenCast portal and PipeWire, retaining Chromium's permitted
session state in a stable ArchVerse profile. The helper requests window sources only and runs
outside the overlay's main process. A denied or unavailable portal is attempted once per Star
Citizen process rather than generating repeated prompts or retries. On XWayland, an exact-XID
GStreamer `ximagesrc` one-frame capture is the next fallback. Normal Wayland capture therefore
prefers portal PipeWire, then exact XID, then Spectacle, then Electron monitor capture. Normal X11
prefers the persistent Electron X11 stream, exact XID, Electron monitor capture, then Spectacle.

Normal-session frames now have an explicit canvas model. A panoramic 6,270-by-2,160 stream maps
Mining to the calibrated 3,840-by-2,160 center display, while a single-display 3,840-by-2,160 game
window remains uncropped. Hauling Location Sync always receives the full Star Citizen window so
the top-right `r_DisplayInfo` text is preserved. The field-proven direct Gamescope PipeWire source,
fallback order, Mining cadence, exact catalog, distinct-frame guard, Game.log vehicle authority,
held-F interaction, Shift+F6 arrange mode, and hard click-through contracts remain unchanged.

| Item | Evidence |
| --- | --- |
| Branch | `agent/alpha23-candidate7-portal-window-capture` |
| Baseline artifact | Candidate 6 ID `10311759668`, native SHA-256 `119ad9d52f7fd4054918c0b664bfbfe28f8456adeb037ec7725d24c575200056` |
| Remote implementation commit | `eab42392488a25f43df2549d587e6ca9aa8a15d9` |
| Equivalent local implementation commit | `19b35bc3fb9e44fc33b8fc0c830da93c70840cd8` |
| Matching implementation tree | `5d94b88cab8b276171db7b5cf32feabd2c5b8249` — exact local/remote match |
| CI | **Automated verified** — run `34923404338`, every step passed |
| Artifact | `ArchVerse-Alpha23-Candidate7-field-test`, ID `10379013592` |
| Artifact ZIP SHA-256 | `c01b4f1c687afa0c8bcba1c65c42d8e19e222892dbeba882212c519c60198cce` |
| Native archive | `ArchVerse-Native-0.1.47-r31.alpha23.candidate7.tar.gz` |
| Native archive SHA-256 | `b3fc023c2f10cff8c1f66136b0240ea1e8cb11c937ce272a60c3e0a898aea67a` |
| Artifact integrity | **Packaged verified** — GitHub digest, ZIP integrity, inner checksum, complete package manifest, embedded version, and downloaded Candidate 7 regression all passed |
| Field status | **Unverified** — test normal Wine/XWayland first, then verify Gamescope remains regression-free |

Candidate 7 is a quarantined field candidate, not a release. In a normal KDE Wayland session, the
portal prompt must be limited to the Star Citizen window. Success reports
`portal-pipewire-window`; systems without portal capture may report `x11-window`. Mining should
recognize, commit, display, and announce signatures inside the requested 100–900 ms field target,
and Hauling Location Sync should read the far-right `r_DisplayInfo` text. The follow-up Gamescope
test must continue to report `gamescope-pipewire`. If both paths pass, the next checkpoint is
Debian- and Fedora-family packaging followed by the release gate.

## Alpha23 Candidate 6 implementation checkpoint — September 13, 2026

Candidate 5 field evidence separated the capture paths. Direct Gamescope PipeWire recognized,
committed, displayed, and announced Mining signatures at the intended fast rate. In a regular
Wine/XWayland launch, Electron recognized 40 valid signatures but every result remained
`pending-distinct-frame`: the fixed 1,600 ms confirmation window expired before Spectacle could
produce a distinct second frame. The sidecar, widget, and announcer were healthy.

Candidate 6 retains the mandatory distinct-frame false-positive guard and gives each observation
its own bounded deadline. Direct `gamescope-pipewire` and the isolated persistent window stream
remain at 1,600 ms. Screenshot fallbacks derive their window from measured capture time, capped at
15 seconds; the regression reproduces the observed 10.7-second gap and confirms only a matching
value at the same location on a distinct frame. The regular Wine/XWayland helper now binds to the
active game's exact X11 window ID, reports bounded source inventory and exit details, and retries
every 10 seconds. Non-Gamescope Spectacle no longer invokes main-process Electron source discovery
as a periodic upgrade probe. The direct Gamescope PipeWire implementation is byte-identical to
Candidate 5.

| Item | Evidence |
| --- | --- |
| Branch | `agent/alpha23-candidate6-normal-capture-confirmation` |
| Baseline artifact | Candidate 5 ID `10303164663`, native SHA-256 `aa14e095aae1b864cd6f18c72837db800c7955802cdfd1a1d6266743d8b5c380` |
| Application source commit | `881ef37b4317df4d47e8f9d20d2cd1c647e2982b` |
| Workflow-triggering commit | `15777ea63604ea3df21c73603d2dfb8af1e34269` |
| CI | **Automated verified** — run `34739798304`, every step passed |
| Artifact | `ArchVerse-Alpha23-Candidate6-field-test`, ID `10311759668` |
| Artifact ZIP SHA-256 | `ccb6ccfc224d1b0b141eab5cbb393299983fc8935d6723cfc29728844f6ecd55` |
| Native archive | `ArchVerse-Native-0.1.47-r31.alpha23.candidate6.tar.gz` |
| Native archive SHA-256 | `119ad9d52f7fd4054918c0b664bfbfe28f8456adeb037ec7725d24c575200056` |
| Artifact integrity | **Packaged verified** — GitHub digest, ZIP checksum, inner checksum, complete manifest, embedded version/provenance, and Candidate 6 regression passed after download |
| Field status | **Unverified** — Candidate 6 requires a regular non-Gamescope Mining test, then a Gamescope regression test |

Workflow run `34739715484` failed only because the Candidate 5 self-test correctly rejected the
new Candidate 6 version after staging. Candidate 5's version-specific gate now runs against the
Candidate 5 baseline before staging; run `34739798304` passed the corrected workflow. Candidate 6
is a quarantined field candidate, not a release.

## Alpha23 Candidate 5 implementation checkpoint — September 12, 2026

Candidate 5 advances the packaged Candidate 4 Linux runtime to the developer's latest tagged
release, `v0.1.47` at `e482c1ce3d461b390079486115293535be9b2ab7`. The release's exact
changelog, package version, full-precision Verse Finder age timestamp, strengthened age-band widget
assertions, and five negative controls are now present. This closes the previously documented
clock-dependent age fixture exception.

The developer's REP-page synchronization was already present in the Alpha23 server and data but
had remained visibly disabled because its capture consumer had not been reconciled with Linux.
Candidate 5 enables it as an opt-in feature. Linux REP scanning uses its own adjustable crop and the
existing isolated auxiliary OCR worker. It sends crop-local text to `/api/rep-read`, reads the REP
progress bars from the same crop's pixels, and returns those results through `/api/rep-scan`.
Game.log vehicle authority still defers every auxiliary OCR lane while Mining is active, so REP
cannot consume the latency-critical Resource Signature worker or alter Mining cadence.

| Item | Evidence |
| --- | --- |
| Branch | `agent/alpha23-candidate5-upstream-0147` |
| Upstream target | Developer tag `v0.1.47`, commit `e482c1ce3d461b390079486115293535be9b2ab7` |
| Baseline artifact | Candidate 4 ID `10290507069`, native SHA-256 `c8b11e378016e123ae0c59252b33ebb3f19781cb8a756caff7ebbdf87e82e82d` |
| Local source tests | **Automated verified** — TypeScript; REP-page and REP re-baseline suites; exact upstream file hashes |
| Local packaged tests | **Automated verified** — full Electron/server syntax; renderer/IPC audit; Linux bridge; packaged main startup; Candidate 5 contract and bar-reader test; real-sidecar REP-route and Mining-parser test |
| Remote packaged source | `0745c087d27efc656e2318d6ddb578d8fc650385` |
| Equivalent local checkpoint | `0d3862d24e2a7b3413893057677b975b951157ea` |
| Matching source tree | `ce9d7af278e44630b7ecd07ff6a80a978592e8dc` — exact local/remote match |
| CI | **Automated verified** — run `34712283860`, all steps passed |
| Artifact | `ArchVerse-Alpha23-Candidate5-field-test`, ID `10303164663` |
| Artifact ZIP SHA-256 | `ca3a99ac83528e5eee3853a47faee389b4b2b40e90e330adcb9bd01612822960` |
| Native archive | `ArchVerse-Native-0.1.47-r31.alpha23.candidate5.tar.gz` |
| Native archive SHA-256 | `aa14e095aae1b864cd6f18c72837db800c7955802cdfd1a1d6266743d8b5c380` |
| Artifact integrity | **Packaged verified** — GitHub digest, ZIP integrity, inner checksum, all 1,629 manifest entries, embedded version/provenance, Candidate 5 contract, REP routes, and Mining parser verified after download |
| Field status | **Field tested; candidate failed normal-session Mining gate** — Gamescope was fast and complete; regular Wine/XWayland recognized signatures but never committed them |

Candidate 4's `250/350/500 ms` distinct-frame Mining cadence, exact RS catalog, persistent
Wine/XWayland stream, direct Gamescope PipeWire path, Game.log session authority, held-F input,
Shift+F6 arrange mode, hard click-through, focus ownership, and one-cursor behavior are protected by
source markers and Candidate 4 hashes. Workflow run `34712129232` failed only because its test
harness launched the bundled Electron binary without `--no-sandbox`; all earlier gates passed. The
replacement wrapper added that test-only switch without changing the candidate, and final run
`34712283860` passed every gate. Next: Gabe field-tests Candidate 5 in a normal non-Gamescope
session and then Gamescope, verifies Mining first, then tests the opt-in REP-page scan while on foot.

## Alpha23 Candidate 4 field-test checkpoint — September 12, 2026

Candidate 3 was field-tested in a normal Lug-Helper Wine/XWayland launch without Gamescope. Mining
worked for several signatures, focus-latch recovery held, and OCR itself remained fast: 399 Mining
reads had a 26 ms median and 55 ms p95. The complete Electron log nevertheless showed two defects:

- Repeated `desktopCapturer.getSources()` calls intermittently blocked Electron's main process for
  7–10 seconds. The Candidate 3 JavaScript deadline could not fire because the compositor call
  blocked the same event loop that owned the timer.
- OCR text `DISABLED IN ATMOSPHERE | 60 30 100 | A | 87 | 188` was joined across plain whitespace
  into a false `30100` signature and announced.

Candidate 4 starts from the exact checksum-verified Candidate 3 artifact. A separate Electron
helper now discovers the exact `Star Citizen` Wine/XWayland source and retains one MediaStream.
Source discovery, PNG encoding, stale-frame detection, and stream restart run outside the ArchVerse
main process. The main process waits at most 700 ms for a requested frame. On KDE Wayland, a warming
or unhealthy stream falls back to the asynchronous Spectacle path before trying main-process
Electron monitor capture. A healthy helper is reprobed every second and promoted without an app
restart. The helper disables hardware acceleration and is bound to the exact game PID plus `/proc`
start ticks. Direct Gamescope PipeWire and its existing fallback order are unchanged.

Mining acquisition now targets 500 ms. A first exact-catalog result narrows the crop and schedules
a 250 ms confirmation pass. The same value must appear near the same screen location on a distinct
source frame before `commitMining` becomes true. Confirmed tracking targets 350 ms. Plain whitespace
cannot group digits inside one OCR line; comma, dot, apostrophe, colon, compact digits, and an exact
adjacent `1–3 digits + 3 digits` OCR-box split remain supported. Capture method and elapsed capture
time are now included in each Mining heartbeat.

| Item | Evidence |
| --- | --- |
| Branch | `agent/alpha23-candidate4-persistent-window-mining` |
| Baseline artifact | Candidate 3 ID `10182826990`, native SHA-256 `1df91bcf116816f7fcff43d25dd317b87ffee0bec7c590742659d8cbb870de3f` |
| Remote packaged source | `e8c7946bb04c828dbb29f615087728d571f5690b` |
| Equivalent local checkpoint | `b25ce1545910dc06497d9cc8643c5590d27f6752` |
| Matching source tree | `0cba444edc627b657da9cd6de0fc9eaa212bf766` |
| CI | **Automated verified** — run `34670191831`, all steps passed |
| Artifact | `ArchVerse-Alpha23-Candidate4-field-test`, ID `10290507069` |
| Artifact ZIP SHA-256 | `2f3aaa8f2352e0ff2e74e1a67bf23ad98b6dcf4914956f0ed0d4e34bc9d4839c` |
| Native archive | `ArchVerse-Native-0.1.46-r31.alpha23.candidate4.tar.gz` |
| Native archive SHA-256 | `c8b11e378016e123ae0c59252b33ebb3f19781cb8a756caff7ebbdf87e82e82d` |
| Artifact integrity | **Packaged verified** — GitHub digest, inner checksum, full manifest, embedded version/provenance, parser, confirmation, capture-contract, and real-sidecar tests passed |
| Field status | **Unverified** — persistent Wine/XWayland MediaStream behavior requires Gabe's in-game test |

Next step: field-test Candidate 4 first in the same normal non-Gamescope Lug-Helper session used for
Candidate 3. Confirm `[window-stream] ready`, capture promotion to
`electron-star-citizen-window-stream`, 250/350/500 ms Mining cadence, and
`pending-distinct-frame` before the first commit of each new value. Then test Gamescope and confirm
`gamescope-pipewire` remains authoritative. Candidate 8k remains the rollback build.

## Alpha23 Candidate 3 implementation checkpoint — September 11, 2026

Candidate 2 is now field tested. Mining recognized valid signatures and the narrow configured
Resource Signature region was intentional. The supplied Electron log also showed two defects:

- An F-created interaction latch survived after Hub/Settings use because the shell retained stale
  modal ownership. Empty-canvas clicks were ignored, and F, Shift+F6, and Alt-Tab did not reliably
  return click-through until another external window won focus.
- In a normal non-Gamescope KDE Wayland session, exact Star Citizen window capture intermittently
  consumed 8.1–8.6 seconds even though Mining OCR normally needed only tens to hundreds of
  milliseconds. Fast operation returning after focus transitions was correlation, not an OCR wake
  requirement. Direct Gamescope PipeWire did not show this failure.

Candidate 3 is implemented locally from the checksum-pinned Candidate 2 artifact. An empty-canvas
mouse-down now clears stale shell modal ownership and releases an F latch when no real drag, edit,
or arrange mode owns input. Global arrange and Mining-only interaction explicitly supersede an F
latch. A non-Gamescope Star Citizen window request is single-flight and deadline-bounded at 500 ms;
after a timeout, a five-second circuit breaker lets Electron monitor capture proceed. A true
Gamescope session and direct persistent Gamescope PipeWire retain their prior behavior.

Mining acquisition adds a 48x24-pixel margin at 3840x2160 around the saved region to tolerate HUD
drift between ship and planet-side layouts. A locked signature remains clamped inside the exact
saved region. Complete metre and kilometre tokens are removed before RS catalog matching so the
margin cannot admit a nearby target distance as a signature.

| Item | Evidence |
| --- | --- |
| Branch | `agent/alpha23-candidate3-focus-capture-hardening` |
| Baseline artifact | Candidate 2 ID `10136153055`, native SHA-256 `23a6a5723db22f35004f75aff357a8abdb836518fd06c596a123edec4afe4f17` |
| Local automated checks | Syntax for all packaged Electron JS; Alpha23 renderer and Linux bridge audits; packaged main startup; Candidate 8k supervision; Candidate 8j 120-request real-sidecar soak; Candidate 3 focus/capture/parser regression |
| Local config E2E | Blocked by the workspace runtime: `os.networkInterfaces()` returned `uv_interface_addresses` error; unchanged server code, to be rerun in GitHub CI |
| Remote packaged source | `8ddeadc9c602c8db0cd82e535f564e9288aa15f8` |
| CI | Run `34556433971`, all steps passed |
| Artifact | `ArchVerse-Alpha23-Candidate3-field-test`, ID `10182826990` |
| Artifact ZIP SHA-256 | `d77fc5d54c793c15d2b22b54866f9f4b26e28a0135d53e7db96a54bef58ae233` |
| Native archive | `ArchVerse-Native-0.1.46-r31.alpha23.candidate3.tar.gz` |
| Native archive SHA-256 | `1df91bcf116816f7fcff43d25dd317b87ffee0bec7c590742659d8cbb870de3f` |
| Field status | **Field tested; candidate failed overall** — normal Wine/XWayland capture repeatedly stalled for 7–10 seconds and one whitespace-joined false `30100` was announced |

Candidate 3 is automated, packaged, and field tested, but it did not pass the field gate. The downloaded artifact matched GitHub's digest,
the inner archive checksum passed, the embedded package and provenance versions matched, and the
complete package manifest verified. Candidate 4 supersedes it for the next field test. Candidate
8k remains the rollback build.

## Overnight checkpoint — September 8, 2026 UTC

### September 9 renderer and package reconstruction

Recovered remote checkpoint `07477ec` after the workspace reverted to Candidate 8h. The interrupted
uncommitted renderer changes were not present and have been reconstructed from frozen upstream.
The canvas build now retains Linux OCR-region editing, dynamic interaction regions, the Candidate
8k first-F DOM classifier, and forced region refresh. Log and Verse Finder lifecycle controls are
ported at explicit Candidate 8k shell seams. The staging scripts preserve the checksum-pinned 8k
Mining parser, vehicle authority, inline commit, and one-shot durable Location Sync alongside the
new backend. Capture and its Mining/PipeWire/transport/watchdog helpers are hash-checked unchanged.

Local evidence: production server build, TypeScript check, staging anchors, and Candidate 8k
supervision regression pass. The workflow now tests the staged Alpha23 sidecar with the sustained
Mining transport regression and canonical-config E2E. Those new CI results are pending. No field
package has been approved or delivered. Remaining gates include complete shell/IPC/renderer runtime
checks, reputation OCR integration, the upstream age-band test exception, and downloadable packaging.
Gabe authorized continued work through field-test readiness; no additional go-ahead is needed.

### Alpha23 Candidate 2 field-test checkpoint — September 10, 2026

Candidate 1 received an in-game diagnostic session. Its integrated Mining parser, exact catalog,
Game.log vehicle authority, and asynchronous commit path worked: the supplied logs contain accepted
signatures from `2,000` through `17,200`. The regular non-Gamescope session exposed a capture
regression, however. It cached `spectacle-wayland`; each frame took about three seconds, Mining
opportunities stretched beyond the configured rate, and seven one-shot Location Sync reads failed.
After Star Citizen restarted under Gamescope, direct `gamescope-pipewire` capture recovered and two
Location Sync reads resolved Crusader successfully. Candidate 1 is therefore field-tested but not
approved as a release.

Candidate 2 repairs only that failure group. On KDE Wayland the capture order is now direct
Gamescope PipeWire, exact Star Citizen window, Electron monitor, then Spectacle. A cached Spectacle
fallback periodically probes for a faster source so a game surface that appears after launch can be
adopted without restarting ArchVerse. An exact non-Gamescope Star Citizen window is treated as the
complete game canvas instead of receiving a panoramic Gamescope crop. Mining targets 600ms while
locked and 800ms during in-vehicle acquisition; the latest-frame scheduler remains single-flight.

| Item | Evidence |
| --- | --- |
| Branch | `agent/alpha23-candidate2-default-capture-latency` |
| Remote packaged source commit | `fc988a7d30e3dc87b4c408f761d585bd203fb410` |
| Equivalent local commit | `c494da0559b5029a6b6e582057f3849f86b4b2bd` |
| Matching source tree | `9bde588e0cae51d937955e75acf68f0dd11d77ca` |
| Candidate workflow | Run `34435600250`, all steps passed |
| Artifact | `ArchVerse-Alpha23-Candidate2-field-test`, ID `10136153055` |
| Artifact ZIP SHA-256 | `abcfb29abecd949571309b763a57ab24b0877a951361755720af08794ee8d6c9` |
| Native archive | `ArchVerse-Native-0.1.46-r31.alpha23.candidate2.tar.gz` |
| Native archive SHA-256 | `23a6a5723db22f35004f75aff357a8abdb836518fd06c596a123edec4afe4f17` |
| Field status | Field tested; Mining generally worked, but focus trapping and intermittent 8-second normal-session capture stalls failed the candidate |

Automated and packaged verification passed staging, complete Electron syntax checks, Alpha23
renderer and bridge audits, packaged main startup, Candidate 8k supervision, the Candidate 8j
120-request real-sidecar soak, Candidate 2 capture/cadence assertions, canonical config E2E, all
pairwise widget layouts, the outer artifact digest, the inner archive checksum, and the complete
package manifest.

Next step: test Candidate 2 in a normal non-Gamescope launch first. Record the selected capture
method, verify r_DisplayInfo Location Sync and RS recognition without F/Alt-Tab/config focus, and
measure `capture`, OCR, and heartbeat timings. Then repeat under Gamescope and confirm
`gamescope-pipewire` remains authoritative. Candidate 8k remains the rollback build. Candidate 2 is
a quarantined field candidate, not a release.

### Alpha23 Candidate 1 field-test checkpoint — September 9, 2026

Alpha23 Candidate 1 is automated and packaged verified. It remains unverified in game.

| Item | Evidence |
| --- | --- |
| Branch | `agent/alpha23-upstream-fbe3fae-integration` |
| Packaged source commit | `de1a1f1cd97d8a4e39a5616cb4544769032b7fb9` |
| Upstream target | `fbe3faedb38c82d11650ef6424e4037a9806cf95` (`0.1.46`) |
| Baseline | Candidate 8k artifact `10024814784`, SHA-256 verified |
| Full integration audit | Run `34363998487`, all steps passed |
| Candidate workflow | Run `34363998224`, all steps passed |
| Artifact | `ArchVerse-Alpha23-Candidate1-field-test`, ID `10109267555` |
| Artifact ZIP SHA-256 | `370574dbce02ffe666f1e70aebc1202680ac1437d4c7033ee52662c2791e4404` |
| Native archive | `ArchVerse-Native-0.1.46-r31.alpha23.candidate1.tar.gz` |
| Native archive SHA-256 | `49e142e86ca6d32d52557f78a73c0300a6037ce41a2f343bce94df08a787d15b` |

Automated gates cover upstream source and widget suites, the built sidecar, canonical config API,
Candidate 8k supervision, the 120-request Mining transport soak, all packaged renderer scripts and
IPC registrations, first-F classification, forced region refresh, capture-module evaluation,
packaged main startup, and full pairwise widget layouts. Independent download verification matched
the GitHub artifact digest, native checksum, complete package manifest, embedded version, and the
four protected Candidate 8k Mining file hashes.

Candidate 1 ports Log, Verse Finder, the expanded Hauling renderer, the upstream 0.1.46 backend,
and the newer canvas architecture. It retains Candidate 8k capture, result transport, Game.log
vehicle authority, direct Gamescope PipeWire stream, sidecar supervision, and one-shot Location
Sync. Reputation screen scanning is visibly disabled in this candidate because the upstream
capture consumer has not yet been reconciled with Linux Mining's exclusive OCR scheduler.

Next step: Gabe field-tests Candidate 1 using `FIELD-TEST.md` and supplies complete `electron.log`
and `sidecar.log`. Candidate 8k remains the rollback build. Do not approve a release from this
checkpoint; Candidate 1 is a quarantined field candidate.

### Resumed checkpoint

Gabe authorized GitHub CI execution of the loopback regression. The dedicated workflow
`Alpha23 Linux Config Regression` passed at remote commit
`d7790a76847605811ad176c4026f9019080745ab`: run `34291326179`, job `102278286861`.
It built the merged sidecar and passed the real config API assertions for canonical directory
precedence, locked F/hold/Shift+F6 controls, Mining/Balanced/Lightweight profiles, disk persistence,
and bidirectional Resource Signature region updates. The earlier local approval cancellation is
superseded for this validation by the authorized CI result. The full integration audit also started
as run `34291326114`; its result has not yet been checked. Next development group: renderer/preload
reconstruction, retaining the Candidate 8k packaged Mining baseline. No Alpha23 field package yet.

The saved branch was recovered from GitHub after the workspace reopened on Candidate 8h.
Audit #8 for `8ebdecd82c9a0c5aaca66a225fbafdb8fc5bce24` is now verified successful:
run `34183388450`, job `101926835112`. All configured steps passed, including the merged
server build, pinned Candidate 8k provenance, and Candidate 8k baseline checks. The existing
upstream age-band assertion exception remains; this is not an unconditional full-suite pass.

The merged server also built locally after dependency installation. Added
`tools/archverse-config-e2e.mjs` to exercise the real bundled config API with isolated canonical
and conflicting legacy directories. Local execution was stopped by a network-approval cancellation;
its runtime assertions are unverified. Do not treat the new test as passed or silently bypass the
approval. Next: resolve the loopback-test execution approval, run this regression, then continue
renderer/preload reconstruction. No Alpha23 field package exists yet.

Gabe requested a pause and a durable handoff for tomorrow. No further field test is requested tonight.

- Resume branch: `agent/alpha23-upstream-fbe3fae-integration`.
- Last pushed implementation: `8ebdecd82c9a0c5aaca66a225fbafdb8fc5bce24`.
- Equivalent local implementation: `29baad4a7600d96c6335511d51a29565be4ef952`.
- Matching implementation tree: `e72198cb1160cb71b8d4ae5bbc1714ceefe7c38b`.
- Local Git and remote commit IDs differ because the authorized GitHub API published equivalent
  trees. Do not force-push local history over remote history.
- Phase 1 imports upstream 0.1.46 backend, data, tests, and tools. Electron and renderer source
  trees were retained from the pre-merge branch. This is not a reconstructed Candidate 8k package;
  package-only Mining fixes must still be preserved when assembling Alpha23.
- Audit #7, run `34182810868`, job `101925141159`, failed during the merged server build:
  `canonical Linux config root: expected exactly one anchor, found 0`.
- Upstream moved config declarations into `src/server-config.ts`. The last implementation adds
  `applyArchVerseServerConfigSourcePatches` and its esbuild loader, leaving runtime patches in
  `applyArchVerseServerSourcePatches`. Local syntax and patch-anchor checks passed.
- The replacement CI result for `8ebdecd` has NOT been checked. Do not call it CI-green or assume
  that an Alpha23 archive exists. No Alpha23 field candidate has been delivered.
- Audit #7 passed the configured upstream and merged-source tests before the build failure.
  The upstream widget run reported 53 suites and 1,390 assertions with one failure:
  `the band really matches the age it prints`, expected `stale`, actual `ancient`.
  The workflow currently allows this one named failure with matching suite/assertion totals.
  The earlier explanation that a fixture expired is an inference, not a completed root-cause test.
  Review the age-band calculation and test before treating that exception as permanent.
- Full config/runtime regression coverage for the split patch remains pending; the prior promise
  of tests for both source layouts was not implemented. Only current-source anchor checks ran locally.
- Candidate 8k remains the packaged, field-reported working Mining/base fallback. GPU-crash
  investigation is deferred at Gabe's request; do not change GPU settings or launcher scripts.

### First action tomorrow

Inspect the Actions run for implementation commit `8ebdecd82c9a0c5aaca66a225fbafdb8fc5bce24`.
Read its failed step and complete relevant logs if it failed. Finish the split-config build and
regression gates before porting the renderer/preload group. Then reconstruct and test a package
from the pinned Candidate 8k artifact, preserving its Mining transport, capture, and supervision
contracts. Keep the upstream target frozen at `fbe3faedb38c82d11650ef6424e4037a9806cf95`.

This checkpoint is documentation-only. Use `[skip ci]` when publishing it so it does not start
another audit merely to save the session. Work resumes when Gabe returns; no background development
or overnight monitoring has been scheduled.

## Current state — September 8, 2026

| Item | Current value |
| --- | --- |
| Repository | `https://github.com/gbmccray32-boop/sc-overlay-for-Arch-Linux` |
| Current packaged candidate | `0.1.44-r31.alpha22.candidate8k` |
| Candidate branch | `agent/alpha22-candidate8k-sidecar-supervision-repair` |
| Packaged source commit (remote) | `233c5a47c0b6b1c23fbc2a9951f1675f3cfc8bd8` |
| Equivalent local checkpoint | `3e24e41228a9619310642a16b4f84e1997a31c5e` |
| Remote/local tree | `838e0157d99f466ac909949491441765fe7eef1a` — exact match, including executable modes |
| CI workflow | `Alpha22 Candidate 8k Sidecar Supervision Repair` |
| CI result | **Automated verified** — final branch-head run `34138147146` succeeded |
| Artifact ID | `10024814784` |
| GitHub artifact | `ArchVerse-0.1.44-Alpha22-Candidate8k` |
| Artifact ZIP SHA-256 | `f19954bb2b6678c7195d7a50dd5cddcde4c6c2996f0baba482fc34dbce9277f5` |
| Native archive | `ArchVerse-Native-0.1.44-r31.alpha22.candidate8k.tar.gz` |
| Native archive SHA-256 | `56f57fa9ce688f0488b461882741d3c4bac5ac7beaba4034706ea67488302f17` |
| Artifact integrity | **Packaged verified** — downloaded artifact, GitHub digest, ZIP integrity, inner checksum, embedded version, syntax, Candidate 8j baseline/soak tests, and Candidate 8k supervision tests passed |
| Candidate 8i in-game status | **Field tested, failed** — September 6 log contains 331 Mining localhost timeouts and about 82.6 minutes of failure windows in a 148.2-minute run; OCR and direct PipeWire remain fast when the route is healthy |
| Latest field-tested candidate | Candidate 8k; Mining and base operation reported working by Gabe |
| Candidate 8j in-game status | **Mining field verified; candidate failed overall** — Mining recognized and committed several signatures at the intended 1200/900 ms rates, but the watchdog caused two unnecessary sidecar restarts and eventually exhausted the ordinary crash budget |
| Candidate 8k in-game status | **Field verified for Mining and base operation** — Gabe reported both working well after the long-session test. The separate display freeze is being handled as a KWin/AMDGPU/Overdrive and recurring `kscreen-doctor` system issue; no ArchVerse change is justified by that evidence. |
| Active integration branch | `agent/alpha23-upstream-fbe3fae-integration` |
| Frozen upstream target | `fbe3faedb38c82d11650ef6424e4037a9806cf95`, upstream version `0.1.46` |
| Upstream delta | 285 non-merge commits after `v0.1.44`; 12 commits after the prior frozen `aecabc2c` target |
| Immediate next step | Validate the Phase 1 upstream `0.1.46` backend/data source merge in CI, then reconstruct the renderer and Electron IPC group before staging Alpha 23 Candidate 1 from the exact Candidate 8k package. |

The branch `agent/archverse-continuity-handoff` contains continuity infrastructure only and starts
from Candidate 8f. Candidate 8k branches from Candidate 8j and rebuilds from its exact
checksum-verified artifact produced by run `34043540649`.

## What Candidate 8f changes

Candidate 8f starts from the exact verified Candidate 8e artifact at commit
`92ccdc08fc6d0b936f0ccb1a234e046b205f5923`. Its build verifies the pinned Candidate 8e run,
artifact identity, digest, head commit, and tarball checksum before applying the Candidate 8f patch.

Candidate 8f changes Mining authority as follows:

- Game.log ship-channel membership and granted vehicle-control tokens establish vehicle presence.
- Vehicle-control requests alone do not establish presence.
- Vehicle-control release and ship-channel departure remove the corresponding presence state.
- Mining acquisition uses a 1,200 ms vehicle cadence.
- A Mining result requires both active vehicle presence and a current valid RS total.
- Accepted results identify their method as `gamelog-vehicle+rs`.
- The radar/Scan Mode detector is not part of the Mining authority path.
- The older `pipewire-radar+rs`, radar latch, and radar-led numeric fallback paths are removed.
- Direct Gamescope PipeWire remains the preferred frame source. Removing radar authority does not
  remove the PipeWire capture contract.

The Candidate 8f self-test exercises on-foot startup, ship enter/leave, vehicle request, vehicle
grant, vehicle release, theme separation, and current Mining signature catalog controls.

## Latest field evidence

The latest uploaded runtime evidence is `archverse-candidate8i-electron.log`, created September 6,
2026. It is a 148.2-minute Candidate 8i field run.

Observed Candidate 8i behavior:

- Direct Gamescope PipeWire remains the capture source. Broad-crop OCR normally completes in about
  247–258 ms, and locked-crop OCR normally completes in about 36–67 ms.
- The repaired catalog and parser commit real `2000`, `3400`, `3900`, `7200`, `10000`, and `14000`
  values. The persistent PipeWire producer and dedicated Mining OCR worker are effective.
- The log contains 331 Mining localhost timeout lines and 20 failure runs. The interval from each
  first failure to recovery totals about 82.6 minutes, or 55.7% of the 148.2-minute session.
- Candidate 8i introduced a persistent vehicle-presence SSE connection on the same global localhost
  fetch stack used by Mining commit traffic. The stream ends at roughly five-minute intervals;
  stream reconnect failures and Mining POST failures correlate in the field log.
- The exact low-level failure inside the shared local transport was not proven without a matching
  sidecar log, but the Candidate 8i regression is isolated above PipeWire and OCR. The Candidate 8i
  automated test mocked the SSE instead of running it concurrently with sustained real-sidecar
  POST traffic, so the test could not reproduce this failure class.
- Focus is not the authority or the root cause. Mining recovered at `04:07:00Z` while ArchVerse
  still owned focus; Star Citizen regained focus at `04:07:13Z`. Another outage continued until
  `05:06:20Z` even though Star Citizen regained focus at `04:54:48Z`.
- Pressing `F`, showing the scan area, or Alt-Tabbing can coincide with a recovery or crop refresh,
  but none is a valid Mining wake-up action. Game.log vehicle presence plus an exact current RS
  value remain the only Mining authority.
- Candidate 8i's message that a “bounded OCR attempt failed” combines OCR, local parsing, and the
  awaited sidecar request. In the failing windows OCR usually completed before the 8-second
  `/api/screen-read` timeout, so the message attributed a transport failure to OCR.

Candidate 8i does not pass the Mining field gate. Candidate 8j preserves its fast PipeWire/OCR work
and removes the shared-SSE and awaited-sidecar failure paths.

## What Candidate 8g repairs

Candidate 8g starts from the exact Candidate 8f artifact and makes the current RS catalog
authoritative from OCR parsing through Mining state:

- Restores the original `2000`-step debris/harvest vocabulary through 12 panels (`24000`).
- Removes the stale `30000` OCR parser ceiling and accepts exact catalog values through `120000`.
- Removes the stale `25800` tracker ceiling after exact current-catalog admission.
- Retains colliding catalog possibilities instead of guessing one resource.
- Commits a valid Linux Mining read inside the successful `/api/screen-read` request, using the
  sidecar's authoritative Game.log vehicle state.
- Keeps the older `/api/mining/scan` path as a compatibility fallback, but it is no longer the
  normal Linux commit path.
- Keeps direct Gamescope PipeWire, held-`F`, click-through, one cursor, OCR isolation, and all other
  frozen Linux contracts unchanged.

The Candidate 8g regression test starts the real sidecar and proves that on-foot `2000` remains
blocked, while in-vehicle `2000`, `32000`, and `120000` parse and commit. It also rejects non-catalog
values and checks the Candidate 8f vehicle/capture contract markers.

## What Candidate 8h repairs

Candidate 8h starts from the exact Candidate 8g artifact from run `33833003367`, artifact
`9922339513`, outer digest
`c786d3a6b5c636bbe80cc774ccc58be529a7f9add36ee3d70a09749dbd37edb3`, and native archive
checksum `37846d4e330f7f248be3acd518a0c388537cef0e9f79a1b186b945eb5529584e`.

It changes only the diagnosed Mining liveness and false-positive paths:

- A failed `/api/vehicle-presence` request retains the last confirmed Game.log state and uses
  bounded retry instead of turning an IPC timeout into a false vehicle departure.
- Every Mining `/api/screen-read` response returns the sidecar's current Game.log authority state.
  Capture reconciles it immediately, and the sidecar still rechecks that state before every inline
  commit, so on-foot reads remain fail-closed.
- Repeated auxiliary OCR failures use a 15–120 second exponential backoff instead of launching an
  8–9 second RapidOCR/Tesseract fallback on every scanner tick.
- Coordinate-shaped decimal groups are rejected before RS parsing, including the exact Candidate
  8g field strings. A standalone `48.000` signature and a valid `3,400 | 90° STRONG` read remain
  accepted.
- The legacy fallback diagnostic now logs `vehicle=0` only when vehicle authority is actually
  inactive; a successfully handled inline commit no longer falls into that rejection branch.
- The package description and Linux porting contract now identify Game.log vehicle presence plus an
  exact current-catalog RS value as Mining authority. Radar and focus remain observational only.

The Candidate 8h self-test exercises transient IPC failure, retry backoff, inline departure
reconciliation, on-foot refusal, in-vehicle acceptance, all observed coordinate false positives,
and the preserved dot-grouped/strength-text cases against the real sidecar. CI also reruns the
Candidate 8g regression before applying Candidate 8h and checks the direct Gamescope PipeWire,
held-`F`, click-through, one-cursor, session-binding, and OCR-isolation markers.

## What Candidate 8i repairs

Candidate 8i starts from the exact Candidate 8h artifact from run `33945862290`, artifact
`9963305922`, outer digest
`0f7b66b319729f91d9bab6eaed454b598661f9c8164a6c14dbfe95a7d539b48c`, and native archive
checksum `763da3b0b460de8becda1f16f1a082824c0640326cb23760d1d55a5b2b6cfada`.

It restores the developer's warm-reader execution model and adds Linux-specific controls:

- One persistent `gst-launch-1.0` pipeline subscribes directly to the exact Gamescope PipeWire node
  at three frames per second. Its leaky one-frame queue and four-file ring keep only recent frames.
- GStreamer crops the desktop panorama to the calibrated Star Citizen display. Electron retains the
  dynamic user-configured Resource Signature crop so region changes do not restart the stream.
- Mining owns one restartable RapidOCR worker with a 900 ms request deadline and a bounded 600 ms
  Tesseract fallback. Every auxiliary reader shares one separate background worker.
- While Game.log says the player is in a ship or ground vehicle, auxiliary OCR is suspended. It
  cannot compete with Mining even before the first signature is recognized.
- A self-scheduler starts the next read from the prior tick's start time. A slow tick cannot overlap
  the next tick or add a second full polling delay. Stale frames and stalled OCR workers are dropped.
- Vehicle presence is pushed over one local server-sent-event stream. A bootstrap GET remains for
  startup, while disconnects retain the last Game.log-confirmed state until the sidecar reconciles a
  real vehicle exit.
- Numeric admission now rejects distress/wreckage, elevator/hangar, cargo/storage, identifier, and
  coordinate contexts. Ambiguous lines containing more than one distinct signature are rejected.
- A structurally clear value outside the exact current RS catalog is logged as an unclassified
  observation but never committed. Exact catalog membership remains authoritative.
- Heartbeat telemetry includes capture time, frame age, crop/OCR time, queue depth, and worker
  restart counts so any remaining field delay has a measurable stage.

The Candidate 8i regression launches the actual packaged sidecar from its packaged server directory,
proving it loads its own Mining data. It verifies latest-frame selection, timeout-driven worker
replacement, pushed vehicle transitions, on-foot refusal, in-vehicle `2000` acceptance, safe
preservation of `26000` and `5959`, and rejection of the exact false contexts from the field log.

## What Candidate 8j repairs

Candidate 8j starts from the exact Candidate 8i artifact from run `33995752456`, artifact
`9978005577`, outer digest
`17726d343fd388e387a131640d2a9af883e66b2ddd51e643048ade59a1418dec`, and native archive
checksum `0fe867952ecad62060eb39b835e13a086076598eba70a654566e021768d436ec`.

It keeps Candidate 8i's fast capture and OCR path, then removes the field-proven transport hazard:

- Vehicle presence returns to bounded cached GET requests over independent loopback HTTP
  transactions. Candidate 8j removes the experimental vehicle-presence SSE client and endpoint.
- Mining classifies the OCR lines locally with the same exact catalog and false-context rules used
  by the sidecar. A valid read locks the crop and selects the 900 ms cadence immediately.
- The authoritative `/api/screen-read` commit is asynchronous. One request may run and one newest
  result may wait; a 650 ms failure retains the latest read with bounded retry instead of blocking
  the capture/OCR tick for eight seconds.
- The sidecar still repeats parsing and rechecks its current Game.log vehicle authority before
  every state change. A stale in-vehicle capture state cannot authorize an on-foot commit.
- Mining uses exact Linux rates: 1,200 ms for in-vehicle acquisition and 900 ms after a valid
  signature. Small timing changes no longer cause 909/913/941 ms scheduler flapping.
- OCR failures and commit-transport failures have separate log prefixes. A compact 15-second
  Mining heartbeat is written directly to `electron.log`, so it remains visible when the sidecar
  cannot receive diagnostics.
- Repeated Mining transport failures trigger a separate short `/api/instance` health probe. Only
  three consecutive failures of that independent probe may restart the owned sidecar child.
- The regression test uses the real packaged sidecar for 120 Mining commits interleaved with 120
  vehicle-presence reads under the 650 ms deadline. It also forces a hung commit route, proves that
  `submit()` remains immediate, preserves the newest result, verifies recovery, and exercises the
  watchdog threshold.

## Candidate 8j field result

Candidate 8j's September 7 field evidence proved that the Mining repair works: it recognized and
committed `3200`, `100000`, `14400`, `36000`, and `87000` signatures at the intended acquisition
and locked rates. The full Electron and sidecar logs also isolated a separate supervision defect.
Successful Mining requests did not clear accumulated watchdog strikes, the restart cooldown did not
expire the old failure episode, and deliberate watchdog `SIGTERM` exits consumed the same five-exit
budget as spontaneous crashes. After five controlled recoveries, Electron stopped respawning the
sidecar. The sidecar log contains no spontaneous exception that explains those exits.

## What Candidate 8k repairs

Candidate 8k starts from the exact Candidate 8j artifact and changes only sidecar supervision:

- Every successful Mining transport call clears the active watchdog failure episode.
- Failure strikes expire after a 10-second healthy gap and cannot accumulate across hours of play.
- A controlled restart requires at least three independent health-probe failures spanning at least
  10 seconds of continuous failure.
- A new child receives 15 seconds of startup/readiness grace, and controlled restarts have a
  60-second cooldown to prevent a recovery loop.
- A watchdog-requested termination is tracked separately and does not consume the five-exit
  spontaneous-crash budget.
- The ordinary crash budget resets after the sidecar remains stable for 60 seconds.
- Candidate 8j's Mining capture, OCR, catalog, scheduler, commit transport, Game.log authority, and
  direct Gamescope PipeWire implementation are hash-locked unchanged.

The Candidate 8k self-test proves that stale strikes expire, successes reset the failure episode,
startup grace holds, a continuous outage causes one controlled restart, cooldown prevents another,
and watchdog recovery does not consume the crash budget.

## Candidate 8k field-test gate

1. Play normally for a long session and confirm Mining keeps Candidate 8j's exact 1200 ms
   acquisition and 900 ms locked cadence.
2. Confirm RS values continue to recognize and commit without pressing `F`, showing the scan area,
   or Alt-Tabbing as a wake-up action.
3. Confirm successful Mining traffic prevents old watchdog strikes from causing a later restart.
4. Confirm ordinary transient route failures do not restart the sidecar.
5. If a genuine continuous sidecar outage occurs, confirm it produces one controlled recovery only,
   followed by startup grace and cooldown rather than a restart loop.
6. Confirm controlled watchdog recovery does not raise the ordinary sidecar crash count.
7. Preserve the complete `electron.log` and `sidecar.log`, including normal startup and shutdown.

Gabe subsequently reported Candidate 8k Mining and base operation working. This does not establish
that every individual test case above was exercised; retain that distinction for release approval.

The planned Candidate 8j field gate was:

1. Start on foot. Confirm Mining does not accept or announce an RS value.
2. Enter a ship. Confirm `/api/vehicle-presence` becomes active from the ship channel.
3. Without pressing `F` and without opening “show scan area,” scan a `2000` debris/harvest signature.
   Confirm acquisition runs at exactly `1200ms` and changes to exactly `900ms` after the read.
4. Scan several ore signatures, including one above `30000` if available. Confirm the log reports
   `commit=queued`, then a matching `[mining-commit]` acknowledgment with `result=used`. Confirm it
   does not use the compatibility `/api/mining/scan` request.
5. Leave the ship. Confirm vehicle presence clears and Mining refuses new values.
6. Enter and exit a ground vehicle. Confirm control grant activates presence and release clears it.
7. Hold `F` over widgets, type or click, leave the widget, and release `F`. Confirm focus and
   click-through recover without a second cursor.
8. Confirm the capture source remains `gamescope-pipewire` and identifies a Gamescope PipeWire node.
9. Confirm auxiliary OCR reports `deferred-for-mining` while vehicle authority is active and resumes
   after leaving the vehicle; it must not consume the Mining lane.
10. Visit a location that exposes decimal navigation coordinates. Confirm the coordinates are not
    accepted or announced as an RS value.
11. Confirm location sync remains responsive during the Mining test.
12. Run longer than the prior five-minute SSE failure interval. Confirm `[mining-heartbeat]` remains
    present in `electron.log`, Candidate 2's 600/800 cadence stays stable, and no repeated `[mining-ipc]`
    timeout run appears.
13. If the sidecar becomes unresponsive, confirm three failed independent health probes precede one
    owned-sidecar restart and the newest Mining result is acknowledged after recovery.

If a case fails, preserve the log and create one candidate that addresses only that failure group.

## Upstream target and porting order

On September 12, 2026, Gabe approved advancing the current candidate to the developer's most recent
release while preserving every Linux contract. The frozen release target is now:

- Repository: `https://github.com/SubliminalsTV-Projects/sc-overlay`
- Tag: `v0.1.47`
- Commit: `e482c1ce3d461b390079486115293535be9b2ab7`
- Commit date: September 8, 2026
- Upstream package version: `0.1.47`
- Subject: `Merge: tool ageband — negative controls for every age-band assertion`

Candidate 5 stages from the checksum-verified Candidate 4 package rather than rebuilding Linux
runtime work from source. Keep this target frozen until Candidate 5 is field tested. Candidate 8k
remains the known field-tested rollback build.

## Binding Linux decisions

- Gabe explicitly authorized Charlie/Codex on September 4, 2026 to push completed ArchVerse project
  work to the configured origin, including future ArchVerse branches and commits. Candidate,
  field-test, release, and deployment gates still apply.
- Linux behavior is the non-negotiable baseline. Upstream features may enhance it but may not
  regress it.
- Held `F` is the Linux widget interaction path in the current tested runtime.
- `Shift+F6` is the Linux arrange shortcut in the current contract.
- Hard click-through, one native cursor, focus ownership, and physical pointer forwarding remain.
- Direct Gamescope PipeWire is the permanent first-choice Mining capture path when Gamescope owns the
  active Star Citizen session.
- Gamescope is optional. Default Star Citizen launches must retain functional fallback capture.
- RapidOCR remains crash-isolated and resource-bounded, with Tesseract as fallback.
- Mining values use the canonical exact signature catalog. Do not invent nearest-number matches.
- `SC_TRACKER_CONFIG_DIR` owns Linux config state.
- Game.log and screen capture are read-only inputs. Do not add process injection or game-memory reads.
- Privacy, tokens, network access, and OCR features remain local-first and opt-in.
- The panoramic Gamescope launcher's PipeWire source string is a protected Linux contract.
- ArchVerse is not currently started or killed by Gabe's Star Citizen launcher scripts. Keep the
  launcher independent unless Gabe asks to restore integration.
- Full UI translation work remains separate. The existing upstream blueprint language-file parsing
  and localization fixes remain in the application baseline.

See `linux-port/PORTING_CONTRACT.md` for the complete validation matrix.

## Superseded status files

These files remain useful as history, but they are not current status authorities:

- Root `README.md`: describes upstream Windows usage and does not identify Candidate 8j.
- Packaged Candidate 8f `README.md`: inherited Alpha 21 text.
- `linux-port/ALPHA-STATUS.md`: records the Alpha 17 checkpoint.
- `docs/R31-INPUT-DESIGN.md`: records an older Right Alt design that was superseded by the tested
  held-`F` and `Shift+F6` Linux contract.
- `docs/NATIVE-PACKAGING.md`: describes the Alpha 21 three-distribution package checkpoint.

## Distribution status

The latest packaged-verified native deliverable is Alpha23 Candidate 18. Candidate 14's normal KDE portal
capture, Mining, and Hauling are field-working, while Candidate 13's direct Gamescope capture passed
its field test. Candidate 15 repaired the shared refinery classifier without replacing either capture
path. Candidate 16 isolates normal host pointer coordinates from Gamescope's nested coordinate
mapping. Candidate 17 replaces the crashing Nobara `xdotool` class probe without changing either
capture path. Candidate 8k remains the older rollback whose Mining and base operation Gabe reported
working.

Candidate 18 is publicly released for Arch-family KDE and Fedora/Nobara KDE under tag
`v0.1.47-r31-alpha.23`. Automated package builds, native package-manager dependency transactions,
metadata checks, and byte-for-byte payload identity passed. Nobara 44 installation, normal
Wine/XWayland, Gamescope, physical-keyboard held-`F`, direct PipeWire capture, focus handoff, and
click-through are field verified. Debian/Ubuntu remains a packaged test artifact and is not part of
this public release.

## Candidate 16 KDE packaging checkpoint

- Branch: `agent/candidate16-kde-packaging-installer`
- Package source commit: `a48573fa3a41406dc9c78a2c550542098b8d433b`
- Source payload commit: `4f9f94c2907470fc095859ee659c465173e647e2`
- Source payload workflow: `35488559407`
- Source archive SHA-256:
  `244c4da008883a3bff8143078bda85c2a4f23450e11a459f2e5cc3c303483091`
- Green package workflow: `35811665101`
- Arch artifact: `ArchVerse-Candidate16-Arch-KDE-test1`, ID `10729789786`, ZIP SHA-256
  `7aa6b6aa381e308ff537fbe245986c37f39b63355e8115956e8b5aff7d4bd80e`
- Fedora/Nobara artifact: `ArchVerse-Candidate16-Nobara-KDE-test1`, ID `10730480457`, ZIP SHA-256
  `8521abffe34f28283b0940ab5fefb0a252d8bd20ee53f25e56c4b1a8c48c1b7d`
- Debian/Ubuntu artifact: `ArchVerse-Candidate16-Debian-KDE-test1`, ID `10730635092`, ZIP SHA-256
  `2e3277144b82b90cf9cec0f2aadd542c04e09d328858561b081ce800fa71df4e`
- Artifacts expire on December 22, 2026 unless promoted or rebuilt.

The installer detects Arch, Fedora/Nobara, or Debian/Ubuntu families, accepts KDE X11 and KDE
Wayland with XWayland, verifies the selected package checksum, delegates installation to the native
package manager, and runs `archverse-doctor`. It deliberately rejects Hyprland, unsupported
desktops, native Wayland without XWayland, non-x86-64 systems, and non-glibc systems. Hyprland stays
reserved for the separate Omarchy port.

Automated evidence from workflow `35811665101`:

- exact Candidate 16 archive provenance and checksum passed;
- 7 installer/doctor platform and checksum-manifest cases passed;
- Arch `pacman`, Fedora `dnf`, and Ubuntu `apt` dependency transactions passed;
- all application files and symlinks in the Arch, RPM, and Debian packages matched the verified
  Candidate 16 payload byte-for-byte;
- each package's internal `SHA256SUMS` passed; and
- package metadata and all three GitHub artifact uploads passed.

Independent evidence for the final Arch artifact:

- downloaded ZIP matched GitHub's artifact digest;
- ZIP integrity and internal package SHA-256 passed;
- package SHA-256 was
  `3b3c52daf513dcd7bc2b68cf7221e15a577dfd74c1c7b24682e0bb5c8a0056ec`; and
- a simulated CachyOS KDE Wayland/XWayland install selected the Arch package, verified its checksum,
  and produced the expected `pacman -U --needed --noconfirm` command with exit status 0.

Next single step: install the Arch-family artifact on Gabe's CachyOS KDE system, run
`archverse-doctor`, then exercise normal KDE and Gamescope separately before promotion.

## Continuity maintenance

- Update this file only from evidence, repository state, or an explicit decision from Gabe.
- Keep the current baseline and latest field-tested baseline separate.
- Record exact branch names, full commits, workflow runs, artifact names, checksums, and tests.
- Move completed work into a short decision-history entry instead of deleting the reason for it.
- Run `tools/update-archverse-handoff.sh` after the update.
- Replace the existing persistent `ARCHVERSE-HANDOFF.generated.md` after each meaningful project
  change. Do not create another handoff file with the same purpose.
- Upload `ARCHVERSE-HANDOFF.generated.md` to a new chat when direct repository access is unavailable.
