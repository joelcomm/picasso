# Picasso's World

**One artist. Four ways of seeing.** Walk in: https://joelcomm.github.io/picasso/

A walkable Cubist world in the browser: four rooms, joined in a loop, each entered through a door you simply walk through.
Original artwork in the spirit of Cubism; no painting is reproduced. No image, model or font files: everything you see is drawn in code.

```
                 blue door, left of the café
   THE STREET  --------------------------------->  THE BLUE ROOM
   warm Cubist street and plaza                     night, candle, an old guitarist
        ^                                                  |
        |  white door, beside the blue one                 |  the door with warm light round its edges
        |                                                  v
   THE LINE ROOM  <------------------------------  THE ROSE CIRCUS
   every thing is one black line                    a small tent at dusk
                 a door drawn on the canvas, between two benches
```

The blue door is shut until you come within about six metres. The white door is not there at first: that wall has an ordinary window. It appears
once you have come out through it, and from then on you can walk the loop in either direction. (The Tour resets this every lap.)

## Run it

**Online:** https://joelcomm.github.io/picasso/

**As one offline file:** `npm install && npm run build`, then double-click `picassos-world-standalone.html`.

**From source** (no build step, any static server):

```
npm start                      # then open http://localhost:5199
# or: python3 -m http.server 5199
```

After changing the source, rebuild the single file with `npm install && npm run build`.

## Controls

| | Desktop | Phone |
|---|---|---|
| Walk | WASD or arrow keys | on-screen stick |
| Look | drag; the view follows the mouse (Q / E also turn) | drag; you pull the picture |
| Tour | Tour button or T (Esc or click leaves) | Tour button |
| Music | starts when you enter; button or M to switch it off | button |

| Room | Make it happen | What it does | The way on |
|---|---|---|---|
| Street | walk to the plaza centre, or click a character | the picture shatters and rebuilds | blue door |
| Blue Room | go close to the old guitarist, or click him | rose colour spreads, then drains into the next door | follow the light on the floor |
| Rose Circus | step into the ring, or click the acrobat | the tent folds into brown and grey planes, then softens again | the drawn door opens onto white |
| Line Room | stand still in the small circle for 3 seconds, or click the dove | every line lets go and redraws itself as the street | the door they gather round |

In the Line Room, walk right up to a figure and its line slides to the floor; back away and it redraws itself.

**Recording the Tour:** put a 16:9 window in full screen and press Tour. One lap is 150 seconds through all four rooms. The last frame runs into the
first, so it loops until you press Esc. UI and cursor are hidden, and the music follows the rooms.

**Address shortcuts:** `#blue`, `#circus`, `#line`, `#plaza` start you there. `#fps` adds a frame-rate readout, `#bench` times 60 frames flat out, and they combine:
`#bench-circus`. If a device can't hold about 48 fps, the picture softens instead of stuttering.

## How the faces rearrange (`src/face.js`)

Each face is a single drawing of flat shapes, redrawn every frame from two numbers:

- `turn` (-1 to 1): the angle you are standing at. 0 is face-on, ±1 is profile.
- `near` (0 to 1): how close you are. Closer pulls the planes further apart.

1. **The profile line.** Forehead, nose, lips and chin form one line. Face-on, it runs down the middle and divides a light half
   from a dark half. As you walk round, it slides to the edge and becomes the head's outline in profile.
2. **The eyes migrate.** Each eye's position is a function of `turn`. In profile both sit on the same side, at different sizes and heights.
3. **The mouth** is dragged toward the profile edge and tilts. Ears, cheeks, hair and hats swing on the same number.
4. **Why it never glitches.** `turn` comes from the sine of the viewing angle, so it is continuous all the way round, and it passes
   through a critically damped spring, so it cannot snap or overshoot. Every shape keeps a fixed identity, so colours and brushwork never
   reshuffle mid-move. There are exactly two `eye()` calls in the file, so a third eye is impossible.

The figure itself is a shallow relief that turns to follow you but lags by up to 23°, so its layers slide over one another.

## How the buildings fold (`src/buildings.js`)

A façade is a folding screen. From along the street its leaves zigzag so half of them face you; from the front it opens flat.
A side wall hinged at each end swings out to show the flank beside the front. Roofs tip up when far away.

As you come near a gap between two houses, the flanks either side of it swing shut, so nothing looks walkable that isn't.

## How the rooms connect (`src/doors.js`, `src/portal.js`)

- **One coordinate system, four scenes.** Each room is its own `THREE.Scene`, built exactly where the space behind its door is. Rooms may overlap,
  because only one is drawn directly; that is what lets the chain bend back on itself and close. There is one camera and one player position, so crossing
  teleports nothing.
- **Live view.** The next room is drawn with the same camera into an off-screen picture, limited to the doorway's rectangle, and the doorway shows it
  pixel for pixel. A clip plane removes anything in front of the doorway on the far side.
- **No pop.** The doorway surface is a shallow box, not a sheet, so the camera is already inside it at the moment of crossing.
- **Cost.** A room updates only while one of its doorways is on screen, at half rate from a distance. At most two neighbours are drawn.

## The rooms

- **Air.** Each room owns an "atmosphere": fog, lamps, light beam, chalkiness, clock speed. `src/paint/material.js` applies it before the room is drawn.
- **Blue Room** (`src/blueroom.js`). The same faces with `sad` turned up. The rose memory mixes each colour toward its warm twin inside a growing radius.
- **Rose Circus** (`src/circus.js`). The same pen with its corners rounded (`Pen.soften`) and `soft` faces. The canvas is secretly cut into planes from the start;
  the fold tilts those planes, turns the rounding off and swaps the palette, then runs backwards.
- **Line Room** (`src/lineroom.js`). A drawing is a list of 3D control points, always resampled to 460 points on one ribbon, so any line can become any other. Heads are part
  of the same line: two loops for eyes, moved by the same viewing angle as every other face.

## The music (`src/audio.js`, `music/`)

Each room has its own track, trimmed to a seamless loop and levelled so the Line Room is the quietest. The next room's music starts faint and muffled about two metres
from its door, the two are level on the threshold, and the one you left closes up behind you within about three seconds. Each track picks up where you last heard it. The Blue Room's opens up while the room
is rose; the circus waltz sags out of tune while the tent is folded. `tools/soundtrack.py` renders the Tour's sound through the same mixer.

To replace a track, save a new loop under the same name with half a second of itself repeated at each end, and put its length in `TRACKS`.

### Adding a room

Write a module that returns `{ name, scene, figures, obstacles, reliefs, air, update, collide }`, add its door to `src/doors.js`, and list the room and door in `src/main.js`.

## Code map

```
index.html            page, title card, buttons
src/main.js           loop, rooms, doors, modes (title / walk / tour), adaptive resolution
src/doors.js          where every door is
src/portal.js         live doorways, the two-door house, doorway collision
src/world.js          the street: layout, ground, props, sea, hill, sky
src/blueroom.js       the Blue Room
src/circus.js         the Rose Circus
src/lineroom.js       the Line Room
src/buildings.js      folding façades, windows, doors, lettering
src/face.js           the rearranging face, hair and hats
src/characters.js     figures and their loops
src/birds.js          pigeons, and the street's dove
src/interactions.js   walking, collision, picking, the shatter
src/tour.js           the 150-second camera path: timed keys, cubic splines
src/audio.js          music per room, crossfades, synthesised effects
music/                four seamless loops, one per room
src/paint/, post.js   pen, paint shader, brush texture, canvas finish
src/palette.js        the paintbox, small maths helpers
tools/                standalone build, screenshots, Tour renderer, checks
```

`tools/loopcheck.py` checks the seams, walks the loop both ways, wanders at random for collision gaps, and compares the Tour's first and last frames.
`tools/flow.py` checks controls, interactions, sound and the offline file. Both need Playwright and the server on port 5199.
To retime or reroute the Tour, edit `KEYS` in `src/tour.js`.

three.js is included in `vendor/` under its MIT licence.
