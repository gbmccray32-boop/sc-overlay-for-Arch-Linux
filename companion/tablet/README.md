# ArchVerse tablet companion

## Flight MFD

On the PC, install the companion's Node dependencies with `npm ci` and build
the layout engine with `cargo build --release --manifest-path native/Cargo.toml`.
Extract the official CIG SDK schema outside the repository. Enable Game
Telemetry in Star Citizen and keep Local Services Access set to **Local Only**.

Set `ARCHVERSE_TABLET_STATE_DIR` to a private directory outside this checkout,
`ARCHVERSE_TABLET_CLIENT_IP` to the tablet's LAN IPv4 address, and
`ARCHVERSE_TABLET_LAYOUT_ENGINE` to the compiled `archverse-tablet-layout`
executable. From this directory, run:

```sh
npm start -- "$PC_LAN_IP" "$TLS_CERT" "$TLS_KEY" "$SDK_PROTO_ROOT" "$PASSPHRASE_FILE"
```

The SDK root contains `sc/game/telemetry/v1/api.proto`. Use a TLS certificate
trusted by the tablet and keep the TLS key, telemetry passphrase file, and
pairing state on the PC. Open the printed HTTPS address on the tablet and
enter the one-time pairing key shown in the terminal.

Optional ship meshes live in `$ARCHVERSE_TABLET_STATE_DIR/ship-models/`.
Its `index.json` maps local model IDs to labels under `models` and normalized
ship names or classes to model IDs under `aliases`. The optional `fleetYards`
map associates a model ID with its FleetYards ship-page slug for attribution.
The optional `fleetYardsAliases` map lets the local FleetYards mesh take
precedence over another local model. Use only models you have permission to
display. Without a mesh, Flight MFD uses its original schematic.

## iPad3 Ship Controls MFD

This local companion uses CIG's documented Telemetry API. Read the
[Star Citizen Developer Terms](https://github.com/cig-oss/starcitizen-sdk/blob/main/LICENSE)
and the [Telemetry API documentation](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/)
before enabling the feature. ArchVerse is an independent, non-commercial
companion. Contact the ArchVerse maintainer through the repository for
support or privacy questions.

Configure `ARCHVERSE_TABLET_SHIP_CONTROL_CLIENT_IP` with iPad3's reserved
LAN IPv4 address and allow HTTPS TCP 8448 from only that device. Its
pairing key and session are separate from the other tablets and live under
`ipad3/` in the private tablet state directory. The game passphrase stays
on the PC. Keep CIG Local Services Access set to **Local Only** and enable
**Game Telemetry Actions** in Star Citizen to use the buttons.

The page shows controls from a curated subset of the running game's official
action list. At the pilot seat, tap **Arm controls**. Each command button sends
one action. Losing the seat, opening the game menu, or hiding the browser tab
disarms the page. Game rejection is displayed and never retried automatically.
Live vehicle, door and system readings show what the game reports. Power
toggles control available systems. The current action list does not expose
numeric power-pip allocation. No command history or game telemetry log is
stored by this feature. To remove the device, remove its launcher setting and
firewall access, then remove its private pairing directory after stopping the server.

## iPad4 Hauling MFD

From Mining & Salvage, open **Hauling MFD** in the header. The page reuses
iPad4's pairing and switches back through **Mining & Salvage MFD**.
It reads the ArchVerse desktop Hauling solver over loopback and displays its
pickup and delivery sequence, active contracts, progress, cargo hold, and
existing commodity plans. The ship override, route priority, starting point,
contract selection, and confirmed SCU are saved in Safari for this tablet.
A stop name saved on the MFD goes into the desktop Hauling widget's existing
shared place-name store. The tablet never sends commands to Star Citizen.
