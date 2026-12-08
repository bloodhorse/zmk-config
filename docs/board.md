# Working the board

How a change gets onto the Lily58 and stays true: RPC vs build, flashing,
`zmkctl`, and the Studio/api/CI traps that have already cost time.

## Runtime or build

- **Runtime**: `&kp`, `&mo`, `&tog`, and any binding of a behavior that
  already exists in firmware. Set over Studio RPC with `tools/zmkctl.py`; it's
  live in seconds and reverts in seconds.
- **Build**: a genuinely new behavior (a mod-morph, a hold-tap with a new
  flavor or term, a `conditional_layers` node). Edit the keymap,
  `tools/build.sh` (local, ~40 s for both halves), `make flash`, **then bind
  over RPC** wherever a cell had been edited before. A conditional_layers node needs no rebinding,
  because it lives in firmware, not settings.

Hold terms are tuned at runtime because the hold-taps come as ladders,
compiled once at several terms:

- `ltb200…ltb360`: layer hold, balanced, quick-tap 200. Enter = `ltb280 2 RET`.
- `mtb240/280/320`: mod hold, balanced, quick-tap 200. Space =
  `mtb280 LALT SPACE`, both pinkies `mtb280 F20`.
- `ltp100/150/200`, `mtp100/150/200`: layer and mod hold, hold-preferred,
  term 280, quick-tap 200, the ladder on `require-prior-idle-ms`. Unbound:
  tried on every door and it backfired.
- `mtbi200`: mod hold, balanced, term 200, quick-tap 200, idle 150. Unbound:
  tried on Space alone and bekh called it horrible.
- `gtog*`, `motog`: unused. They stay compiled because pruning shifts ids.
- `scr_l`, `scr_r`, `scr_k`, `scr_c`: the screens' behaviors, ids 45–48,
  appended after the ladders (`docs/oled.md`).
- `wordl`, `wordr`: HEAVEN's word jumps, mod-morphs on cmd, appended last
  (`docs/layers.md`).

Retuning a key is rebinding it to another rung:
`zmkctl set 0 53 mod_tap_balanced_320 LALT SPACE`. Hex params carry no
padding: page `07` then the id, `0x07002C`; `0x0700002C` is refused.

Balanced, the regime on every door:

```text
other key pressed AND released while held -> hold, no wait
held key released first (fast roll)       -> tap
held alone past the term                  -> hold
released alone within the term            -> tap, on release
```

The term's only real job is how long a solo press may dwell before the tap is
forfeited. If spaces vanish, go one rung up.

Hold-preferred with a prior-idle window, tried and dropped:

```text
pressed within the idle window of the last key -> tap, on press, no hold possible
any other key pressed while held               -> hold, at once, release order irrelevant
held alone past the term                       -> hold
released alone within the term                 -> tap, on release
```

After a pause longer than the window, a roll off a door into the next key is
a hold, and on Space that fired constantly. Balanced with term 200 and the
idle window (`mtbi200`) on Space felt worse still. Both stay compiled only
because pruning shifts ids.

## Studio's saved state

- Studio's flash settings **override** the keymap file's defaults, even right
  after a reflash. The file only starts mattering on the day of a build, so it
  has to be true before one.
- Saved state holds only the cells someone edited. An untouched cell follows
  the firmware default and picks up a new keymap value on flash with no RPC.
- Saved bindings reference **behavior ids**, which come from devicetree order.
  Appending new behaviors at the end of `behaviors` leaves every saved binding
  intact. Pruning or reordering shifts the ids under them, so don't.
- A Studio GUI edit never reaches the repo. `verify` is the only bridge.

## zmkctl

```bash
.venv/bin/python tools/zmkctl.py dump                 # all layers as grids
.venv/bin/python tools/zmkctl.py verify               # MATCH / MISMATCH vs the keymap file
.venv/bin/python tools/zmkctl.py get L POS            # one cell
.venv/bin/python tools/zmkctl.py behaviors            # id + node name of every behavior
.venv/bin/python tools/zmkctl.py kp L POS NAME|0x…    # plain key press, saved
.venv/bin/python tools/zmkctl.py trans L POS…         # back to transparent, saved
.venv/bin/python tools/zmkctl.py set L POS NODE P1 P2 # custom behavior, saved
```

Positions are row-major: `0-11` number row, `12-23` top, `24-35` home, `36-49`
bottom incl. the center keys 42/43, `50-57` thumbs (left 50-53, right 54-57).

`verify` compares all 58 positions on every bound layer as numeric
`(page, id, mods)`, never display names. If it says MATCH, a reflash or a
settings wipe costs nothing but BT bonds.

- **Baked chords go in as hex.** The api's `Keycode` enum only knows named
  values, so `LA(LG(C))` raises `ValueError` through `KeyPress`. `kp` sends any
  `0x…` as `Raw`. Layout: mods in the top byte (LC 01, LS 02, LA 04, LG 08,
  right-hand mods 10/20/40/80), then page `07`, then the id. So `LA(LG(C))` is
  `0x0C070006`.
- `set` takes keycode names for both params (`set 0 53 mod_tap_balanced_280 LALT SPACE`).
  A zero-param behavior is set by its display name with `0 0`
  (`set 0 36 "Left Screen" 0 0`).
- `kp` knows the api's enum names, not the keymap's: `LSHFT` is refused, so
  modifiers go in as hex (`kp 0 36 0x0700E1`).
- The usbmodem node moves between ports. `zmkctl` globs for it and
  `ZMKCTL_SERIAL` overrides.

## Building

`tools/build.sh [left|right]` is the CI matrix run on this mac: west
workspace in `~/.local/share/zmk-ws`, Zephyr SDK 0.16.3 (arm only) in
`~/.local/share/zephyr-sdk-0.16.3`, both outside `~/tower` so syncthing never
sees the gigabytes. It copies `config/` into the workspace, re-runs `west
update` only when `west.yml` changed, and drops `lily58_{left,right}.uf2` in
`firmware/`. `PRISTINE=auto` for an incremental build. GitHub Actions on this
fork is off and nothing depends on it.

- **`boards/shields/lily58/` is never built.** ZMK ships its own in-tree
  `lily58` shield with the same names, and its board root wins, so our copy
  of the dtsi, overlays and Kconfig is dead weight. The panel node there is
  identical to ours. Code of ours goes in through the module's cmake
  (`zephyr/CMakeLists.txt`, `build: cmake: zephyr` in `module.yml`), never a
  shield folder's `CMakeLists.txt`.
- **ZMK leaves LVGL's widgets off.** Anything beyond the core needs its
  switch in the conf (`CONFIG_LV_USE_IMG=y` for the screen); without it the
  link fails on `lv_img_*`.
- `west.yml` still fetches the nice_oled family on `main`, unpinned and
  unused since the shield list dropped `nice_oled`.
- **Rebuilding the workspace from scratch:** the venv needs west, Zephyr's
  python requirements, and `setuptools<81` plus `protobuf` and
  `grpcio-tools` (nanopb's generator still imports `pkg_resources`, and the
  Studio protobuf step dies without it). brew gives ninja, dtc and ccache.
- **Flash only what `tools/build.sh` made.** The old uf2s in `~/Downloads`
  came from some other tree (they blanked the screens at 30 s while every
  build of this one says 2 min); `firmware/` is the only source.

## Flashing

Only the left half (central) exposes Studio's serial port, so all `zmkctl`
work happens with the left half on USB. The bootloader mounts as
`/Volumes/NICENANO`. A background loop that waits for the mount and copies
`lily58_{left,right}.uf2` in turn lets bekh just double-tap.
The board can't be read once it's in bootloader mode, so run `verify` before
bekh double-taps.

- **A copy the instant the drive appears is refused** (`cp: Permission
  denied`): macOS hasn't finished mounting it. `make flash` waits 2 s after
  the mount; a hand copy a few seconds later goes through.

## Traps

- **A `trans` over a whole layer (58 cells) can time out on the save**
  (`No response from device`), Studio having grabbed the port back. It's
  idempotent: kill Studio and run it again, then `verify`.
- **Wiping saved settings: ask at the moment of doing it, even when it's in
  the plan.** `settings_reset.uf2` erases the saved keymap AND every Bluetooth
  bond, including the halves' bond to each other, so wiping one half forces
  the same wipe on the other. The api's `reset` call should restore the keymap
  to firmware defaults without touching bonds. It's untested here, so try it
  first. Either way `verify` must say MATCH first.
- **Layers are Studio-GUI-only, and they're sticky.** The api (`zmk-studio-api`
  0.5.1) has get/set key, save, discard and reset, but no add, rename, remove
  or reorder. Adding or naming a layer is bekh in the GUI, then the agent binds
  cells over RPC. Read names back from `get_keymap_bytes` (the printable runs,
  in slot order). A layer deleted in Studio comes back on a reflash while the
  keymap file defines it. One added in Studio can't be deleted from the GUI at
  all: removing it takes a build without it plus a reset of the saved keymap.
  This firmware has no spare layer slot, so a sixth layer is a build.
- **A layer Studio created holds zeroed bindings, and they fall through.** Its
  cells read back as `Unknown { behavior_id: 0 }`, which acts as `&trans`, not
  `&none` (ZMK v0.3.0 `behavior.c` returns 1 for a missing behavior). `verify`
  names them `&none` only as a convention. In the keymap file, write them as
  `&trans`.
- **A `conditional_layers` node owns its then-layer.** ZMK deactivates the
  then-layer whenever the if-layers aren't all held, so any other door to that
  slot opens and closes in the same tick, silently. None is compiled in now.
- **Studio holds the serial port exclusively**, and it relaunches itself and
  grabs the port again mid-session. Re-run the kill (in `CLAUDE.md`) before
  every `zmkctl` call.

## Pushing the keymap

- **GitHub can silently switch Actions off on this repo, because it's a
  fork.** It did once ("Workflows are not currently being run on this fork due
  to the scale of GitHub Actions usage"): pushes landed, nothing built, the
  drawer never amended, and the API still reported Actions enabled; only a
  `gh workflow run` (422, "Actions has been disabled") or the Actions tab's
  banner tells. Before counting on a build, check
  `gh run list --limit 1` shows a run for the latest push. The re-enable
  button is on the repo's Actions tab, owner only; it has no API.
- **The keymap-drawer Action rewrites the commit you just pushed.** On any push
  touching `config/*.keymap` it regenerates `keymap-drawer/lily58.{svg,yaml}`,
  amends them into your commit and force-pushes. After every keymap push, wait
  for the run, then `git fetch origin && git reset --hard origin/main`. Never
  merge or pull: the remote commit already contains yours.
- **Push once.** A second push within ~40s makes the drawer's
  `--force-with-lease` amend fail: the commits land, the run goes red, and the
  SVG is silently stale. Stack local commits and push them together. If it
  happened anyway:

  ```bash
  gh workflow run "Draw ZMK keymaps" --ref main   # wait for it, then:
  git fetch origin && git reset --hard origin/main
  ```
