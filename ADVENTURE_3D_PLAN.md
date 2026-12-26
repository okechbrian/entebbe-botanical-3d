# Guardians of Entebbe — 3D adventure implementation plan

**First release goal** — Play The White Flash from the first glimpse to the final photograph in one continuous, freely navigable 3D rainforest. The player should enjoy moving around the clearing even before there is an objective.

**Local playtest build** — Story opens `/expedition/3d` directly. The earlier illustrated prototype is still accessible at `/expedition`. Its completed trail names are read separately from new photos. The [story brief](GAMEPLAY_PLAN.md) supplies the mystery and chapter ideas.

Jump the root, crouch under the branch, stand again and reach the ring. Face the gold handholds and press E to climb, then steer along the log. Alternatively turn left at the ring and follow three gold leaf markers and directional calls, then the final pair of leaves. At the observation point press F and drag to frame the monkey and tail. Press Space to photograph it. Touch buttons provide the same actions. Esc opens the journal and settings. Return to the fork from the journal to try the other path.

This build uses procedural movement and a simplified 3D animal. The saved images are compressed scene thumbnails in local browser storage, with session-only fallback. There is no cloud sync, automatic mid-mission restore or live device camera. The visual cue order is fixed. The listening trail doesn't yet require identifying the five-note sequence. Remaining work includes animation and wildlife polish, physical phone testing and performance measurements.

The circuit uses a purpose-built local terrain with a shared height profile, fixed-step movement, circular body footprint and height checks against simplified solids. It does not model the actual terrain at n37. Complete the marked crossings in order, then step into the gold ring. Open Pause for sensitivity, left-handed layout, camera easing, reset and return to Gardens. Use `npm test` for simulation tests and `python tests/adventure_browser.py PORT` against a local production server for the Chrome playthrough.

## What the player should feel

Stand still and orbit the ranger through a full circle. Turn toward a rustle, run toward the camera, double back around a trunk, then look up without moving your feet. A white tail crosses a sunlit gap overhead. You can lose sight of it, find a better angle and get it back in frame. The game never takes over your steering to put you on a path.

Every challenge takes place in the world. Menus, captions, journal text and a small aiming reticle can overlay the scene. No timing bars, illustrated trail selection, separate rhythm board or fixed photo slots. Use an original ranger, animation, wildlife, environments and sound.

## Starting point and boundaries

| Existing code | Implementation decision |
| --- | --- |
| `src/app/expedition/page.tsx` | Keep the Story URL and current entry from the home page. Build behind a local opt-in such as `/expedition?play=3d` until both paths pass. Then replace the illustrated game as the default and remove obsolete assets and tests. |
| `GardenCanvas.tsx` | Reuse React Three Fiber, terrain, atmosphere, lighting and quality settings. Add an explicit adventure scene variant. Only one player controller and one camera writer can mount at once. |
| `ExplorerCharacter.tsx` and `src/app/page.tsx` | Leave spline movement, queued turns, lane changes, automatic camera return and global tour controls in Tour and Runner. Adventure owns its input and world position. Never infer story movement from GPS or request location access. |
| `TerrainAndShore.tsx` and `BotanicalFoliage.tsx` | Build a stable playable surface and shared placement records. Quality currently affects terrain resolution and tree counts. Keep solid trunks, ledges, ground and puzzle sightlines identical across presets. Scale decorative vegetation separately. |
| `RangerAvatarMesh.tsx` | Use the current ranger for the first movement trial. Evaluate its joint range before committing to traversal animation. Preserve outfit identity if a new skinned model is needed. |
| `entebbe.white-flash.v1` | Import valid completed trail names into a versioned local save. Preserve the original key. Old discoveries remain visible without claiming the player completed new physical challenges. |

## Build order

### 1. Prove movement and camera in one clearing

**First reviewable build.** Place the ranger near the rainforest around n37, subject to a terrain check. Mark a short circuit with two trunks, a slope, a root, a low branch and an overhead target. Use simple 3D geometry before investing in final art. Provide pause, reset to safe ground and return to Gardens.

1. Add an adventure scene branch in `GardenCanvas`. Omit runner entities, navigation ribbons and GIS markers in that branch. Keep the Story route independent of the home page's swipe and keyboard handlers.
2. Create `src/lib/adventure/input.ts` for input intent and `motor.ts` for simulation. Combine forward and right vectors from camera yaw on the ground plane. Clamp diagonal speed, keep analog magnitude, ease acceleration and braking, and turn the body by the shortest angle toward travel. Looking around while idle must leave facing unchanged.
3. Use a fixed simulation step with bounded catch-up and a single update order of input, movement, collision, pose, camera. Keep per-frame data in refs. Publish only meaningful changes such as checkpoint or objective to React. Clear held inputs on blur, pointer cancellation and pause. Resume without a time jump.
4. Start with a capsule against a ground mesh and simple solid obstacles. Resolve slopes, sliding along walls, head clearance and landings. Check fast motion against thin obstacles. Use the same surface for visible ground and foot contact. Evaluate a physics library only if the prototype cannot reliably handle the test circuit.
5. Add an independent orbit camera with unlimited yaw, bounded pitch, adjustable sensitivity and manual recenter. Sweep a small volume from the shoulder pivot to the desired camera position. Pull in promptly near walls and ease back out. Keep the ranger visible at close range and keep leaves from blocking the view. Offer reduced camera motion.

| Action | Desktop | Touch |
| --- | --- | --- |
| Move / walk | WASD, hold Q to walk | Left stick, partial tilt to walk |
| Look / recenter | Mouse drag, R to recenter | Drag right side, recenter button |
| Sprint / jump | Shift / Space | Sprint toggle / jump |
| Crouch / interact | C / E | Crouch / contextual action |
| Aim / shutter | Toggle F, click to shoot | Camera toggle, shutter |
| Pause | Escape | Pause button |

Track touch pointers separately so movement, looking and jumping can overlap. Keep controls clear of screen cutouts and allow left-handed layout. Add interaction and camera controls as those abilities arrive.

**Pass before continuing** — Walk a figure eight, rotate the view twice while idle, reverse direction on a slope, jump a root, crouch under a branch and back against a trunk. No automatic steering, camera clipping through solids, standing inside a branch, stuck inputs or faster diagonal running. Repeat on desktop and touch. Let a new player try the circuit without instructions and record where they lose control.

### 2. Give the ranger weight and reach

- Blend idle, walk, run, sprint, turning, takeoff, airborne, landing and crouch using actual velocity and ground state. Match stride to distance. Add footfall sounds by surface and a grounded contact shadow.
- Build one low ledge and one fallen log. Detect hand reach, a clear landing and overhead clearance before offering a mantle. Align hands and feet to authored anchors. Allow backing out before committing. Use the motor as the sole source of displacement to prevent double movement.
- Make balance a steering challenge on the log. A slip brings the player to the nearest safe bank. Offer wider balance tolerance as an assist. Keep climbing limited to visibly reachable surfaces.
- Review the current mesh in close-up. If it cannot support believable handholds, use an original or licensed rigged GLB with documented rights, animation clips and a lighter mobile version. Retain the simple rig for development.

**Pass** — Approach the ledge from both sides, reject a blocked landing, cross and fall from the log, and recover without restarting. No teleporting through geometry, sliding in place or camera jumps during transitions.

### 3. Build The White Flash in the landscape

Author a compact virtual loop with a shared start and finish. The mapped n19–n21 alternatives are roughly 62 m and 712 m. Use the garden as the setting and author a shorter fictional side trail for Story only. Never alter the GPS graph or imply the new crossing exists on site.

| Beat | What the player does | How the world responds |
| --- | --- | --- |
| First glimpse | Look up and follow movement through the canopy. | A branch bends, a white tail crosses the gap and directional rustling repeats if missed. |
| Fork | Physically walk either way or turn back. | A fallen trunk frames the shortcut. Moving leaves and a repeating call draw attention down the other path. Record a route only after its challenge is completed. |
| Shortcut | Jump exposed roots, crouch under a branch, mantle and cross the log. | Clearance and footing determine success. A slip resets only the crossing. |
| Listening trail | Locate three canopy perches by sound and movement, then follow the matching call. | The original low/high motif becomes a spatial clue. Synchronized leaf motion and directional captions make it playable muted. A wrong turn reveals a hint. |
| Clearing | Slow down, crouch and choose a sightline. | Sprinting sends the colobus to a nearby perch. Waiting brings it back. It cannot disappear permanently. |
| Photograph | Aim freely in 3D and take a virtual photograph. | Check target visibility, projected size and unobstructed sightline to body and tail. Explain missed shots and allow immediate retakes. Optional aim assistance slows tracking near the subject. |
| Discovery | Inspect the captured image and replay the recovered sound. | Add the route evidence to the journal. Water and reeds hint at Lakeshore. Let the player return to the fork or keep exploring. |

Implement mission events separately from animation. Use stable trigger IDs, safe checkpoints and a wildlife sequence with repeatable perches. Save the active checkpoint, discoveries and completed trail evidence independently. Store a small rendered thumbnail in IndexedDB with a text-only fallback if storage fails. Capture only the game scene. No physical camera, microphone, leaderboard or account required.

**Pass** — Complete both trails in either order, switch paths before finishing, miss the first sighting, try a photo through a trunk, retry successfully and reload the journal. No duplicate rewards or lost prior discoveries. No cut away from the 3D scene to resolve a challenge.

### 4. Polish, test and switch Story over

- Use a few distinctive tree silhouettes, readable roots, natural light gaps, animated foliage and a deliberately staged canopy. Test every required clue in rain, at sunset, on low quality and muted. Keep critical landmarks visible.
- Measure frame times on a named desktop and a real mid-range phone. Initial targets are 60 fps desktop and 30 fps phone during a sustained circuit. Record device, resolution, preset, frame-time spikes and heat after ten minutes. Reduce shadows, pixel ratio, distant detail and post-processing before sacrificing gameplay cues.
- Add Vitest coverage for yaw wrap, diagonal speed, slopes, clearance, pause, checkpoint recovery, photo occlusion, route completion and save migration. Compare simulations at 30, 60 and 120 render frames per second.
- Replace `tests/white_flash_browser.py` timing-button checks with actual keyboard, pointer and multi-touch paths through Story. Keep the existing Tour, Runner, GPS and leaderboard regressions. Run `npm test` and `npm run build`. Browser emulation does not establish real phone performance.
- Observe first-time players. Can they find the fork, understand why the animal moved, recover after falling and deliberately choose a second route? Fix unclear staging before adding instructions. Switch the default only when both paths and previous modes pass. Keep deployment a separate decision.

## After the first chapter

Expand the same controller to free exploration. Build Heritage landmark alignment, Medicinal Garden close inspection, Arboretum shadow navigation and Lakeshore birdwatching. Add binoculars, additional outfits, longer climbs, swimming with safe exits and the final dawn sound puzzle as their environments are ready. Keep physical GPS walks self-paced on mapped trails. Virtual stunts and timed challenges stay in the game.

**Next review** — Try the full chapter without coaching. Check whether the fork reads clearly, the controls feel responsive, and the player can find and photograph the animal without hints. Physical device tests require an accessible approved build.
