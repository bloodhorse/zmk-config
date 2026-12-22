# lily58-zmk

bekh's Lily58 keyboard config, and the Karabiner half that turns its QWERTY
scancodes into Gallium on the mac. Forked from mctechnology17's zmk-config and
stripped to the Lily: `boards/shields/lily58` is what's left of upstream, and
it's never built (ZMK's in-tree shield of the same name wins, `docs/board.md`).
The rest is ours: `config/lily58.*`, `oled/`, `tools/`, `docs/`, `stats/`,
`russian-gallium/`, `keylayout/`, `pad/`, `zephyr/`.

This file is also the front door for any keyboard question on bekh's desk: the
global CLAUDE.md routes every session that touches keys, chords or bindings here.

## The chain, finger to action

1. **The board** (this repo): layers and hold-taps, emitting QWERTY scancodes,
   some of them baked chords. A chord nobody types by hand, only one seat
   sends, is a *wire*: ugly is fine there, and F13–F20 are the best wires.
2. **Karabiner** (`docs/karabiner.md`): turns those scancodes into Gallium,
   chords included, gated per device and by the `gallium_off` / `game`
   variables.
3. **shitd** (`~/tower/forge/hyprshit/config/keys`): the desk's global chords,
   heard on an HID tap *after* Gallium, so they name Gallium letters. Under
   secure input (a password field) the tap is blind and only its carbon twins
   fire.
4. **macOS and the apps**: their own hotkeys (iTerm's drop-down, the
   screenshots, mission control).
5. **The mini** takes the same board through keyd on Arch, which does its
   Gallium in `[main]` and its own `[fuck]` layer on held F20; anything bound
   on the mac may have a keyd or Hyprland twin there, kept by hand.

**`docs/chords.txt` is who holds what across 3 and 4** (`make chords`); grep it
before seating or binding anything. "hyper" means ctrl+alt+cmd+shift.

bekh's side of it: he reads and speaks Gallium, and with a modifier held the
keys are **still Gallium**, since Karabiner translates chords. His fingers
remember a Cyrillic-era habit of transposing to QWERTY under a modifier, so
when a chord he binds by name "doesn't fire", check the log for its Gallium
twin first: the physical E sends `d`, so alt-e landed on alt-d. A chord he
presses from muscle memory belongs on an F-key, which Gallium leaves alone.
Keyboard sessions start ad hoc, from whatever project he's in.

## The one thing to understand first

**The board is the source of truth, not this repo.** The live keymap lives in
ZMK Studio's flash settings on the board, and Studio's saved state overrides
the keymap file, even after a reflash. `config/lily58.keymap` is a mirror kept
by hand, and a Studio GUI edit never reaches it.

**Working order, every session: dump the board → change the board → bring the
file up to it → `verify`.** bekh edits in Studio between sessions and during
them, so the keymap file and these docs are stale by default. Whatever drift
`verify` finds is bekh's edits, not noise: fold it in.

```bash
.venv/bin/python tools/zmkctl.py dump      # all layers as grids
.venv/bin/python tools/zmkctl.py verify    # MATCH = the mirror is true
```

Layer content is always runtime (RPC, seconds). Only a genuinely new behavior
needs a build and a flash, and that path is in `docs/board.md`.

## Setup

```bash
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python zmk-studio-api
```

Left half on USB (only the central exposes the port). **ZMK Studio's GUI holds
the port exclusively and relaunches itself to grab it again. Standing
authorization: kill it, don't ask, before every `zmkctl` call:**

```bash
P=$(lsof -t /dev/*.usbmodem* 2>/dev/null | head -1); [ -n "$P" ] && kill $P
```

Kill by the PID, never `pkill -f zmk`: the shell matches its own pattern.
Studio may hold the port as `/dev/cu.usbmodem…`, not `tty.`, hence the glob;
a `zmkctl` that hangs or says "busy" is Studio holding the other one.
Killing Studio loses nothing, but **a Studio edit bekh hasn't saved lives
only in the board's RAM**: `dump`/`verify` read it as if it were real, and the
next reboot or flash drops it back to the saved cell (FUCK+e went that way).
When `verify` finds drift right before a flash, fold it into the file *and*
re-set it with `zmkctl` (which saves) before bekh double-taps.

## Two alphabets

Karabiner rules, `config/lily58.keymap` and every `zmkctl dump` are QWERTY
scancodes. Karabiner turns them into Gallium, and bekh reads and speaks
Gallium. **Never tell bekh a key by its name in the file: translate**, or bekh
presses the wrong key and a correct binding looks broken.

| file / karabiner | q w e r t | y u i o p | a s d f g | h j k l ; | z x c v b | n m , . / |
|---|---|---|---|---|---|---|
| **what bekh presses** | b l d c v | j y o u , | n r t s g | p h a e i | x q m w z | k f / ; . |

The `/` seat (QWERTY `,`) is Gallium's `'` on paper; the live rule sends it as
`/`, shift `|`. Digits, number-row symbols, modifiers and thumbs are the same in both.
**Chords go through the table too**: Karabiner translates cmd, ctrl and alt
chords, baked or held. So a cell `LA(LG(C))` is alt+cmd+m. Keypad and arrows
read literally.

## Adding a binding

bekh says the intent in his words ("put Finder on FUCK+e"). Then:

1. `grep` `docs/chords.txt` for the chord.
2. A line in hyprshit's `config/keys`, spelled with the Gallium letter:
   `alt-x …` for a Space chord, `fuck-x …` for a pinky one, `shit-x …` for
   an outer thumb. The board isn't
   touched. Only something no chord can reach gets a board seat (`zmkctl`,
   which saves), on an F-key. A symbol that must come out the same in both
   languages is a `type` line (`shit-shift-2 type @`): shitd types the
   character itself, under any input source. Before reaching for one, ask
   the layout (`keylayout/dumplayout com.apple.keylayout.RussianWin json`):
   RussianWin hides more than it shows on option and option+shift (`@ # $ ^
   &` on option + 2 3 4 6 7, `| < >` on option+shift), and a Karabiner
   keycode works in password fields where shitd is blind.
3. `make chords`, and commit both repos.
4. Ask "mini too?": a fuck or shit chord there is a line in keyd's
   `[fuck]` / `[shit]` (`docs/layers.md`).

## Map

- **Working the board** → `docs/board.md`: before any RPC edit, build, flash,
  settings wipe or keymap push. Holds the hold-tap ladders, the hex chord
  encoding, the Studio/api traps and the keymap-drawer force-push dance.
- **Karabiner** → `docs/karabiner.md`: before touching any rule, or deciding
  whether something belongs on the board or in macOS. Karabiner is a git repo
  in place, and the agent commits after every edit. The shit rules and the
  number row are generated by `tools/shit_rules.py`; never hand-edit them.
- **The layers** → `docs/layers.md`: before seating anything. What's on each
  layer, where the doors are, and the rule that decides seats (the right hand
  is on the mouse; left hand only).
- **Thumbs and holds** → `docs/dual-role-thumbs.md`: before putting a hold on
  any key or retuning a term. Mechanism limits, keypress measurements, why
  the thumb row is what it is.
- **Which chords are taken** → `docs/chords.txt`: grep it before binding or
  seating any chord. Generated by `make chords` from hyprshit's keys, macOS's
  shortcuts (the untouched defaults too), iTerm's hotkey window, Karabiner's
  chord rules (the layout tables skipped, letters above the mod-combos sent
  through Gallium) and `docs/chords.hand`, the hand list for app hotkeys no
  script can read. The board's seats are not in it yet. Regenerate before every
  grep, it takes a second and nothing runs it on its own. Spelled as shitd hears it,
  after Gallium, so a letter there goes back through the table above before
  bekh presses it.
- **Russian Gallium** → `docs/russian-gallium.md`: bekh's own Russian layout,
  optimized for this board with Cyrillic letters on their Gallium twins. The
  interactive page (`russian-gallium/layout.html`), the scorer, the pins and why
  each one is where it is. Read it before any Russian typing question.
- **Russian and symbols** → `docs/musings_over_ru_layout.md`: before touching
  the number row or anything cross-language. Holds the custom ЙЦУКЕН
  `.keylayout`, built and never cut over; its generator is how Russian Gallium
  gets baked once it stops moving.
- **Measurements** → `stats/keycount-2026-07.md`: when arguing a layout
  choice. Don't argue from feel.
- **The screens** → `docs/oled.md`: before changing what the OLEDs show.
  Five patterns per half (storm, wire, blade, gem, aurora), driven by both
  hands, switched by fuck+1 (left) and fuck+0 (right); aurora is the dimmed
  night screen, and blade's cut crosses both halves. Designed in `oled/live.js`
  and previewed in `oled/emu.html`, ported to `oled/fw/screen.c`. Idle
  blanking is 10 min.
- **The three-key pad** → `pad/README.md`: the temu pad with a knob (F17 the
  couch key, F13, F18). `pad/pad` rewires it from the shell, no vendor page.

## Resume pointer

The mirror was true at the last good `verify`, and the board hasn't been
touched since. Five layers: 0 `ground`, 1 `CURSE`,
2 `HEAVEN`, 3 `shit`, 4 `FUCK`. Space holds a real alt, HEAVEN is on Enter, CURSE is a dead slot.
Wired; Bluetooth isn't paired. **The pinkies hold F20, the outer thumbs F19**:
fuck and shit are shitd's own modifiers on the mac and keyd layers on the
mini; slots 3 and 4 are empty (`docs/layers.md`, which also has the F-row rule).

**On the mac the digits live on a held 3 and on shit, and the number row is the media row**
(all Karabiner, `tools/shit_rules.py`, `docs/layers.md`). shit + the right
block is a numpad (Gallium y o u / h a e / f / ;, 0 on the right cmd thumb),
shit + shift + numpad digit types `@ # $ ^ &` in both languages (shitd
`type`). The bare number row is brightness −/+, rewind, play, forward, mute;
**4 5 6 bare are eaten and free, waiting for bekh to name them**.
**The held 3 is the numpad door bekh uses** (the shit thumb is a bad reach):
3 + the block types digits, 3 + left cmd + the block the symbols, in both
languages, cmd and 3 in either order. shit's numpad stays as the back way;
retiring it is bekh's call. shift +
the row is eaten wherever the numpad's shift gives the same thing (English
1–6 8 9 0, Russian 1 5 8 9 0; Russian keeps its `" № ; :`, shift+7 stays
`?`), so the hand unlearns the row. shit + the row is a real F1..F10, shit +
`]` `[` volume. The board still sends digits; cmd, alt and fuck digits are
untouched. Under Russian, shift+esc types ё. **The old alt numpad is eaten
for training**: alt + the right-hand block does nothing, which blocks any alt
chord on those nine seats until bekh frees them; alt+- is still `'` / э.

**The bottom-right symbols match across languages**: shift on the `/` seat
is `|` in both, Russian shift on я `,` `.` types `: < >` like English's
shift on `; , .`, and fuck + the `/` seat is `\` in both (Karabiner,
`docs/karabiner.md`). Russian capitals of я and ы need caps lock.

**Every door is balanced, term 280, no idle window** (`mtb280` on Space and
the pinkies, `ltb280` on Enter): the regime bekh's hands know. Hold-preferred
with an idle window, and balanced at term 200 with one, were both tried and
both felt wrong (`docs/board.md`). Don't retune the doors without bekh asking.

Next, each waiting on bekh's go:

- **The chord index learns the rest:** the board's seats joined to each chord
  (which board seat sends which chord), and the mini
  (keyd + Hyprland binds over ssh) as a parity view of what has no twin there.
- **The chord cleanup:** one table of every multi-modifier chord; bekh calls
  each one a wire (keep, or move to an F-key) or a hand chord (rename to
  something natural now that alt is under the thumb). A talking session.

Open:

- **GitHub Actions is switched off on the repo** (the fork banner on the
  Actions tab): firmware builds locally with `tools/build.sh`
  (`docs/board.md`), but the keymap drawing still waits on bekh's re-enable
  click.
- **The screens:** bekh lives with the storm by day (a strike every ~8 keys,
  `STRIKE_EVERY`) and the aurora at night. The tesseract and topo are parked in
  the emulator waiting for a change he hasn't named yet (`docs/oled.md`).
- **Not pressed through yet:** the held-3 numpad feels good to bekh; still to
  confirm are its symbols in both languages (Russian `#` and `$` go through shitd), with cmd before 3 and after it, left cmd+3 alone still reaching the app; alt + the right-hand block doing nothing,
  alt+- still `'` / э and alt+shift+- `"`, Space + the right cmd thumb as
  alt+cmd; the rest of the bottom-right symbols (fuck + `/` → `\` in both,
  English shift + `/` → `|` if that wasn't the language bekh tried,
  `: | < >` outside kitty, Enter + `/` unchanged); the shifted number row (eaten in both
  languages, Russian's `" № ; :` alive, shift+7 still `?`, cmd+shift+3/4/5
  and alt+shift+5 still firing), shift+esc → ё under Russian (lowercase, and
  not к), alt+`=` /
  alt+shift+`=` (shitd's launchers), every fuck chord through the real board,
  and every fuck and shit chord on the mini. Pressed through on the mac: the
  shit numpad and its symbols in both languages, the bare media row,
  shit + the row (a real F1, seen in `kitten show-key -m kitty`), and Russian
  `: | > <` on shift + я ы . , in kitty. The alt on
  Space is in daily use (alt-w, alt-tab, alt-d in shitd's log).
- **fuck and shit chords move under Russian input.** shitd names a key by
  its keycode through the ASCII layout, the English Gallium rule translates
  under fuck and shit, and Russian Gallium steps aside for both. So under
  Russian a fuck-x / shit-x letter chord fires on the key's QWERTY name:
  fuck + bekh's e (Finder) arrives as fuck-l (the Mi Monitor dim). Known,
  not fixed, waiting on bekh.
- **`zmkctl verify` hangs** right after a clean `dump`, chained or alone
  (python holding `/dev/cu.usbmodem…`, no Studio running). Undiagnosed; the
  next try found the board off the cable.
- **The mini has no twin** for the shit numpad, its symbols or the media row:
  keyd's `[shit]` has no numpad and the row there still types digits.
- bekh wants blank keycaps on the number row; that's his hands.
- Karabiner cleanup: the list is in `docs/karabiner.md`, waiting on bekh's picks.
- CURSE's slot is free for a new tenant; HEAVEN pos 2's stray `0xCE` is undecided.
- The Arch machine was wired against the old baked alt cells; its alt
  bindings need re-deriving from "hold Space + the key bekh calls X → alt+X".
- Parked, in bekh's words: alt+Z fullscreen sim, "think later". And 6 and 7
  as the "six seven" keys, a joke he liked.
