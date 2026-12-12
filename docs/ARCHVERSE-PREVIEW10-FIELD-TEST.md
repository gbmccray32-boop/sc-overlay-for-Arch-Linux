# ArchVerse Alpha 23 · Candidate 19 · Preview 10

On Hyprland, including Omarchy, First-time setup offers to hide compositor
title bars on ArchVerse cards. Choose **Yes, hide title bars** to back up and
update your Hyprland config, or **Keep title bars** to leave it as it is.
A config that already contains the ArchVerse rule skips this question.


Preview 10 adds SC Feed as the third independent window beside Log and Infographic Viewer.
The primary field target is Omarchy with Hyprland and XWayland on x86-64. The desktop and window
handling use the existing XWayland backend. The Arch package has a separate launcher entry and
uses a separate Preview 10 profile. Independently opened Log, Infographic Viewer, and SC Feed
use native windows. Existing tab groups retain their Canvas frame during this stage of the migration. The portable archive keeps the same Linux runtime for
CachyOS/KDE, Nobara/Fedora KDE, and Debian KDE.

## Release 6 native-only test

The Arch launcher starts the native-only test. Portable users can pass `--native-only`
to `./bin/sc-blueprint-tracker-window-preview`. This mode never creates the desktop Canvas.
It opens Mission & BP Tracker and exposes the enabled standalone widgets and the previous
native windows through their own movable windows. The gear menu changes appearance per
widget. F gates input in normal and arrange modes. When the pointer crosses a widget
edge or F is released, clicks pass through to the window below. Press Shift+F6 to show
the arrange handles, then hold F while dragging or resizing. Native-only layout has its
own file, `widget-window-native-only.json`.

This test uses the existing standalone rendering for the newly hosted widgets. The
Canvas-specific integrations for OCR indicators and setup, keyboard editing, browser
views, and optional tab groups have not been ported to it. Unlock Alerts has no independent
surface in this test. The existing update and known-good Canvas launchers remain available
in the portable archive for comparison.

## Install on Omarchy

Verify the downloaded files with `sha256sum -c SHA256SUMS` from their directory.
Install the Preview 10 package with `sudo pacman -U ./archverse-overlay-preview10-*.pkg.tar.zst`.
Open **ArchVerse Preview 10** from the app launcher or run `archverse-preview10` in a terminal.
Close any other ArchVerse instance first. The preview profile and its log are under
`~/.config/sc-blueprint-tracker-preview10/` (or under `$XDG_CONFIG_HOME`).
If needed, set the LIVE game log location in setup. Keep the verified game launch settings,
including any Gamescope options, for comparison with your previous run.

For a portable install, extract the archive and run `./bin/sc-blueprint-tracker-window-preview`
from its extracted directory. To use a separate profile, set
`SC_TRACKER_CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/sc-blueprint-tracker-preview10"`
before launching. The ordinary `./bin/sc-blueprint-tracker` launcher opens the Candidate 19 Canvas.

## Release 18 card and theme test

- In Configuration, use Auto for the overlay theme. Open Mission & BP Tracker,
  Mining Scanner, Infographic Viewer, and a utility card such as Journal. Change
  ships and confirm that cards already open and cards opened afterward use the
  same resolved theme.
- Press Shift+F6, hold F over a card, then hold the left mouse button and drag
  from the card body. Check over Star Citizen and over the desktop. Release the
  button and check that the position holds. The stand-alone cards have no title
  strip in either mode. Their gear is available during held-F interaction.
- Press Shift+F6 again to resume normal card controls. Check the infographic
  buttons and confirm that input passes through when F is released.
- Verify that Mining Scanner still recognizes a known signature. Separately open
  the Refinement Center with an active job and check the card for its timer.

## Field test on Hyprland

1. Open the Widgets menu and enable Log, Infographic Viewer, and SC Feed. Idle SC Feed should be
   invisible and its screen area should pass clicks through to Star Citizen.
2. Press Shift+F6. The SC Feed sample card should appear. Move it by its header, resize it from
   the lower-right corner, and change Text size and fades from its gear. Check that each window
   has independent settings. In arrange mode, click a normal app through an empty part of the
   Canvas and confirm that app receives the click. Exit arrange mode and verify the sample disappears. Restart and
   confirm the size, position, and appearance persist.
3. When a real SC Feed card arrives, hold F and try its gear, alert settings, and dismiss.
   Verify the game keeps focus, there is one cursor, and releasing F restores hard click-through.
   Disable SC Feed and check that its former screen area still passes input through.
4. Repeat held-F checks with Log and Infographic Viewer. Check that Game.log events appear in Log
   and the viewer still supports Fit, 1:1, reload, and PNG selection.
5. In the existing Gamescope setup, scan mineable signatures and check the log for
   `gamescope-pipewire` and `Gamescope PipeWire node <id>`. Compare capture and OCR timing
   with a run using the same setup. Then test without Gamescope to exercise the existing
   fallback. Save the complete `electron.log` after each run because the preview launcher
   starts a new log.

Hyprland compositor behavior and in-game timings require field verification. Report the session
type, game launch mode, widget being tested, and the complete log for any failed case.
