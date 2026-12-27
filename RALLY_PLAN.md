# Red Earth Rally | Entebbe

An original dirt rally inside the Three.js Botanical Gardens adventure. The ranger walks up to a rally car under a canvas service tent. A marshal counts down. Gravel strikes the wheel arches as the car breaks out of the trees. Two minutes later, the player is chasing their own dust trail and trying to save half a second on the last bend.

**Design choice** — Start with a timed, single-car special stage. The player races the clock, a local rival time and a personal best ghost. Keep the road clear so the driver can read the surface and commit to corners. Add a spectator-friendly short loop later if that matches the remembered event.

## Stage 01 · Forest to water

![Proposed game course](RALLY_ROUTE.svg)

The proposed line follows 19 connected unpaved service segments in [the garden map](src/data/gardens-gis.json). It passes through all five zones. The 1,977.02 m total uses the stored segment lengths before smoothing. This is a fictional closed course inspired by local rally memories. The historical layout, road widths and real-world access are unverified.

| Sector | End marker | Driving challenge | Signature moment |
| --- | ---: | --- | --- |
| Rainforest to Heritage | 619 m | Learn how early to lift on loose dirt, then set up the exit toward Heritage. | Sunlight catches hanging dust as the car leaves deep shade. |
| Heritage through Medicinal Garden and Arboretum | 1,294 m | Brake before the turn, rotate on gravel, then unwind the steering between the palms. | A marshal shows the first time gap. The ghost reveals what a cleaner exit buys you. |
| Lakeshore finish | 1,977 m | Carry speed around the shore loop without cutting the junctions. | Water flashes between trunks, then a flying finish and a controlled stop at the time board. |

Course nodes in order, with split gates at n6 and n0

`n22 → n23 → n21 → n20 → n19 → n6 → n8 → n7 → n3 → n2 → n1 → n0 → n9 → n10 → n17 → n11 → n14 → n13 → n12 → n31`

Build a separate drivable ribbon from the service-road centerline. Inspect gradients, sight lines, crossovers, trees and run-off in the chase camera. Widen tight sections only in the race scene. Tape off unused turns, remove walkers from the stage and place spectators behind barriers. Reserve a virtual run-out beyond n31. Recalculate gates and pace notes after adjustments. Keep GPS and the walking map untouched.

## The run

1. Walk up to the car in free roam or open `/rally` directly. Load the driving scene on demand. Store the ranger's return position and preserve adventure progress.
2. Choose **First run** or **Beat my ghost**. Start with one original all-wheel-drive compact rally car. Give it a roll cage, a visible crew, a Ugandan-inspired livery and working brake lights.
3. Use landscape touch steering with adjustable assist, throttle, brake and handbrake. Support keyboard and gamepad. Start with a stable rear chase camera, a look-back button and optional hood view.
4. Show the next bend and distance, speed, stage clock and a brief signed gap at each split. Trigger co-driver calls by speed and distance. Keep visual cues usable with audio muted.
5. Require ordered directional gates. Give a clear wrong-way cue. Recover to the last safe pose with a visible five-second penalty. Pause freezes physics, timing and replay.
6. At the finish, show three sector times, the biggest loss and a one-tap retry. Save a valid best run locally by course version, car and conditions. Offer a return to the ranger at the tent.

**Reason to come back** — Earn a bronze finish, silver for a clean target time and gold for beating the local rival. Set targets from playtests. After the dry stage, unlock **After the Rains** with damp braking zones and **Last Light** with headlamps and reflective markers. Win all three to earn a crested-crane livery. Lock conditions per timed run for fair comparisons.

## Visual and driving targets

Use [Kigali Drive](https://drive.instant.rw/) as a visual reference for the vehicle, lighting and recognizable location. Review actual driving captures at matching screen sizes. Use original or appropriately licensed models, textures and recordings.

- **Car** — Detailed wheel arches, metallic paint, reflective glass, tyre deformation cues, independent suspension travel and dirt accumulating low on the body. Keep the wheels in contact across crests.
- **Road** — Layer red earth, loose gravel, packed tyre lines and damp margins. Let the rear tyres throw dust according to wheel slip. Wet ground trades dust for spray and dark tracks.
- **Place** — Reuse garden foliage, sky, shadows, water and time-of-day systems. Frame three comparison shots at the forest exit, palm avenue and lake bend. Keep every braking marker visible in bright sun and deep shade.
- **Handling** — Build a dedicated fixed-step vehicle simulation with four suspension contacts, load-dependent grip, speed-sensitive steering, braking weight transfer and recoverable slides. Tune on a test bend before committing to a physics package. Keep the camera horizon stable while the body rolls.
- **Sound** — Blend engine load and RPM, gear changes, gravel impacts and tyre slip. Lower the engine briefly during calls. Let the crowd fade into birds and water after the stop.

## Build order and acceptance

| Phase | Deliverable | Proceed when |
| --- | --- | --- |
| 1 · Prove the line | Drive the full route with a simple car and gates. Prototype the tightest turns. | The stage can be completed in both touch and keyboard trials without clipping, skipping a gate or getting stuck. |
| 2 · Prove the look | Polish the first 619 m with the hero car, suspension, shadows, dust and sound. | Compare chase footage with the reference. Confirm controllable slides, legible turns and stable frame times on a named midrange phone and desktop. |
| 3 · Finish the rally | Complete the three sectors, calls, recovery, local ghost, medals, results and adventure return. | Test gate order, reverse crossings, penalties, pause, retries, ghost sync, save migration and return position. Run the existing suite and production build. |
| 4 · Add conditions | Wet and dusk runs, rival times, livery and final optimizations. | Complete repeated runs on physical Android and iPhone devices. Confirm visibility, audio recovery, thermal stability and unchanged walking, flight and GPS flows. |

Target 30 fps on midrange phones and 60 fps on desktop. Use compressed textures, instanced scenery, distance-based detail and a limited shadow radius. Scale reflections, particles and resolution first. Preserve driving response and road visibility. Stream rally assets only on entry.

The main art dependency is a suitable detailed car with independent wheels and usable material rights. The first review should show a playable corner and a timed split. Defer multiplayer, global rankings, a garage and additional cars until the driving feels right.
