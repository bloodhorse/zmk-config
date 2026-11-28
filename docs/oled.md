# The screens

Both halves carry a 0.91" SSD1306, 128x32, mounted portrait. They show our own
status screen, and no info at all: bekh looks at them for the vibe, and he
turned down layer names, wpm, battery and a language flag.

## What's on them

Five patterns, the same five on each half, cycled in this order:

- **storm**: slow rain, sixteen drops, most of them streaks, falling as a
  background that never hears the keys. Over it, lightning: every keypress
  strikes with a chance of one in 8 (`STRIKE_EVERY`), so a bolt lands about
  every 8th key and never on the beat. A strike flickers (strike, dark, strike
  again) and crumbles away over ~0.8 s; a hit during a strike queues the next.
  The lightning is bekh's favourite.
- **wire**: ticker tape crawling up out of a punch; every key punches a row of
  five holes, bursts pull the tape through fast, pauses leave it blank.
- **blade**: black glass, and every 25–35 keys (either hand, counted on the
  central) one katana cut crosses **both** screens. The two screens are windows
  on one strip (left glass, a 12 px gap nobody sees, right glass), and one
  straight line runs through all of it, high on one screen and low on the
  other; the far screen lights a frame later, when the stroke gets there. The
  gap is a lie (the real one is ~30x wider, and an honest line would be nearly
  flat), and the eye can't tell. The cut sweeps in, flashes, opens into a slit
  widest in the gap, leaks light, closes, dissolves: about 1.2 s.
- **gem**: nice_oled's crystal, 16 frames at ~17 fps, its long axis down the
  strip, as the old peripheral screen showed it, without the battery and
  bluetooth rows.
- **aurora**: the night screen, bekh's pick for a dark room. Thin rays standing
  on a wavy hem that sits low, 15–30 px off the bottom; solid at the hem,
  thinning upward in dashes. Keys make the rays near a spot flare. **While it
  shows, the panel dims as far as it goes** (below).

The left starts on storm, the right on gem. **fuck+1 turns the left screen,
fuck+0 the right** (either pinky). Each half saves its pick (`oled/pick` in
settings), so it survives a reboot and a flash; a new pattern goes at the end
of the enum (or into a dead one's slot, as blade took the stars'), so saved
picks keep their meaning. **Both hands drive both screens.** Idle blanking is
10 min.

## Dimming

The SSD1306 can be dimmed for real, not just dithered. Contrast alone
(`display_set_contrast`, Zephyr's default 128) barely shows: 16 was "barely
noticeable". Aurora sets contrast 0 and also writes two raw commands straight to
the panel over i2c: precharge `0xd9` 0x11 (lit: 0x22, the dts `prechargep`) and
VCOMH `0xdb` 0x00 (lit: 0x20, the driver's init). `contrast()` in `screen.c`
switches it on mode change; any pattern can opt in. The emulator has a contrast
slider to judge it.

## How it works

- `oled/live.js` is where patterns are designed: small programs, one tick per
  50 ms, drawing a 32x128 1-bit buffer, written in plain integer math and one
  xorshift so they port to C line for line.
- `oled/fw/screen.c` is that port, and the whole screen: an `lv_img` fed from a
  portrait buffer turned a quarter turn on the way out, an `lv_timer` at 50 ms,
  and a push to the panel only when the frame changed. It listens to
  `zmk_position_state_changed` for the keys and the switcher.
- **The keys reach both halves.** A half natively hears only its own matrix.
  The central hears both (the peripheral's presses arrive as events with a
  non-local source) and hands each of its own presses across by invoking
  `&scr_k`, a zero-param behavior with global locality, so the split carries
  it to the peripheral with the position in the event. One small message per
  left-hand keypress.
- **The switcher lives in `screen.c`, not the keymap.** The board doesn't know
  fuck (the pinkies send F20 and the mac makes fuck of it), but the central
  sees the pinky positions (24, 35) go down, so pinky held + pos 1 calls
  `oled_screen_next()` and pinky + pos 10 invokes `&scr_r`, which the split
  hands to the right half. The mac still gets F20+1 / F20+0, bound to nothing
  (`docs/chords.hand` lists them as the board's).
- **The blade's cut crosses the split as one byte.** The central counts keys
  and invokes `&scr_c` (zero-param, global, so it runs on both halves) with a
  seed in the event's position. The BLE split carries position as a `uint8_t`,
  so the seed is 0–255, and each half derives the same cut (lean, height,
  steepness) from it with the same xorshift, the emulator included (`cutOf`).
- `&scr_l` / `&scr_r` (Studio: "Left Screen", "Right Screen") are also
  bindable on any key; nothing binds them now. Behavior ids 45, 46, 47
  (`scr_k`), 48 (`scr_c`). Node names stay under 9 characters: the split hands a behavior to
  the peripheral by name.
- `oled/gen.py` bakes the frame animations (1-bit 32x128 portrait, supersampled
  8x, thresholded) into `oled/frames.js` for the emulator, and the one the
  firmware uses (`gem`) into `oled/fw/frames.{c,h}`.
  The gem's source is `oled/assets/crystal.c` (MIT, credited in the file).
  Run: `uv run --with pillow python oled/gen.py`.
- Code comes in through the module's cmake (`zephyr/CMakeLists.txt`); the
  behaviors' bindings live in `dts/bindings/`, found through `dts_root` in
  `zephyr/module.yml`.
- Then `tools/build.sh`, `make flash` (`docs/board.md`).

## The emulator

`oled/emu.html`, opened in bare. Both panels big plus a schematic Lily at true
scale. Live patterns and baked loops in one list per half; typing anywhere on
the page is keypresses; a simulated typist; speed up to 600x so the burn map
can live through a day; a `strike` button (lightning, and a blade cut across
both panels); the strike rate and "cut every" sliders; a contrast slider; an
"each hand drives its own screen" box (off: both hands drive both, as the board
does). For a live pattern the burn map counts since reset. A change goes
emulator first, then `screen.c`. Its page script's functions are globals
(`tickLive()`, `press()`, `draw()`, `reset()`, `sides`), so a bare `eval` can
fast-forward hours or step frames and grab the canvases.

**Parked in the emulator, not on the board**, for bekh to come back to:
`topo` (contour lines of a slow four-sine plasma, keys drop rings; "too much
lines"), `tesseract` (a 4d cube turning only through yw and zw from a fixed
tilt, a quarter off the glass; "something should change"), `flight` (a bending
wireframe corridor; "claustrophobic", out), and the old `stars`.

## What the glass confirmed

- **Rotation**: the panel is landscape; portrait is a quarter turn clockwise,
  so portrait (x, y) lands on landscape (127 − y, x). Portrait up is the same
  on both halves.
- **Palette**: the panel node has `inversion-on`, so in LVGL white is dark and
  black is lit. The image is `LV_IMG_CF_INDEXED_1BIT` with index 0 white,
  index 1 black, a set bit lit, and the screen's background white.
- Flash: left 41%, right 32%. The gem's frames are most of the baked cost.

## Gotchas

- **The display must run on its own thread** (`ZMK_DISPLAY_WORK_QUEUE_DEDICATED`
  in `config/lily58.conf`). On the system work queue every frame's i2c push
  stalls the matrix scan, and the board goes sluggish and drops quick double
  taps. nice_oled's defconfig used to set this quietly, so dropping the shield
  dropped it too.
- **Nothing static on the glass.** A pixel lit all day burns in; check every
  design on the burn map. The gem lights some pixels in every frame (100%);
  it ran that way for months under nice_oled, and the fix if it ever matters
  is a slow drift.
- **Motion everywhere is too much.** A stream of stars down the whole strip
  bothered bekh within minutes: peripheral vision is built to catch motion.
  What works is motion the hands cause (the brain discounts it) or a slow
  background.
- **A timed lightning never fires.** Strikes on a clock (about two an hour,
  more with a typing "charge") were impossible to see; striking off the keys
  is what made it.
- **Dead ends, so nobody walks them twice:** sand (every key a grain piling
  up; the pile's bottom rows lit ~99% of the day, and bekh called it
  bollocks), specks drifting in the lightning's sky ("weird"), the gem
  stretched lengthwise (doubled lines), a single endlessly spinning star (it
  distracted), matrix rain and noise (5 characters wide reads as noise;
  noise is agitated).
- **A die feels broken; a count feels right.** The blade first rolled one in
  30 per key, and the gaps (3 keys, then 90) read as eaten presses to a steady
  typist. It now counts 25–35. The lightning keeps its die: bolts every few
  keys don't show the gaps.
- **More dead ends, from the night screen:** three single-pixel stars as a
  pilot light on the blade's black ("looks like dust"); the aurora sunk to the
  literal bottom edge as a slow fire with heat creeping up ("too hard"; he
  wanted the same aurora, just lower); bamboo for the blade to cut (rejected
  before it was built). Black alone is lame too: the night screen needed to be
  populated and dim, which is what the contrast hack made possible.
- **`verify` hangs or says "No response" with the cable on the right half.**
  Both halves enumerate a usbmodem port (the Studio snippet is in both builds),
  and only the left answers RPC.
- **What's out there was already tried.** nice_oled's menu and the QMK
  collections hold nothing better for a vertical 32x128.
