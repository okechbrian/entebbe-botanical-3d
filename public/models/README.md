# Field ranger

Story, Explore and Runner load /models/ranger-field.glb through the shared Three.js rig. The game uses the baked local GLB. It does not call a third party to load or generate a player.

## Source and licence

The face, neck, forearms and articulated hands are a fitted derivative of the [MakeHuman HM08 base](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data) with the African female young adult target and matching expression units. The original assets identify Data Collection AB, Joel Palmius, Jonas Hauquier and Manuel Bastioni among their creators and rights holders. They were released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). See the [MakeHuman asset licence](https://static.makehumancommunity.org/about/license.html).

The [official CC0 system pack](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) supplies the young_african_female skin, bob01 hair, eyebrow007 and eyelashes01. The export masks the unused skin atlas, reshapes the fringe to clear the eyes, and fits the assets to our game rig. Only the MakeHuman source components are covered by this notice. The existing uniform, gear, eyes, game code, animation and new hat and cuff geometry have separate origins.

## Rebuild

Run the following from the repository root with Python 3 and Blender 5.3 available.

```sh
python scripts/fetch_ranger_sources.py
blender --background --factory-startup --python-exit-code 1 --python scripts/blender_field.py -- --licensed
```

Repeat the licensed command with --mobile after --licensed to stage .data/mh-ranger/candidate-mobile.glb. Copy the reviewed export to public/models/ranger-field-mobile.glb. This version uses the base face and finger surfaces with all pose targets and a 1024px skin atlas. Coarse pointers and screens up to 760 CSS pixels wide request it first. Custom avatars keep their own URL.

Running the Blender script without the licensed option generates ranger-legacy.glb and woodland.glb. The licensed option stages only the playable ranger.

The fetcher verifies scripts/ranger_sources.json and caches the original data under .data/mh-ranger. The first download includes a 267 MiB system pack. Only the selected members are extracted. The Blender build stages .data/mh-ranger/candidate.glb. Inspect the seated hair, sleeve joints, mouth, hands and eyelashes before copying it to public/models/ranger-field.glb. Run tests/rangerPerformance.test.ts and tests/autoRigHumanoid.test.ts against the exported file.

Expression and Digits share the skin texture. Brows and Lashes follow the face targets, Strands responds to the three hair channels, and FieldKit attaches to the spine. The live shader uses light-dependent eye reflections, alpha-tested hair cards and a repeatable skin detail map. Keep the original ranger.glb as the outfit source.

## Motion source

Walking, jogging, running and jumping use the [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/), funded by NSF grant 0196217. Subject 02 takes 01, 03 and 04 and subject 09 take 01 were converted to BVH by Bruce Hahne, obtained from the [CMU dataset mirror](https://github.com/una-dinosauria/cmu-mocap/tree/master/data/002). CMU permits inclusion in commercial products and prohibits direct resale of motion data. Only derived, retargeted cycles are included here.

From the project root, run `node scripts/field-motion.mjs path/to/02_01.bvh path/to/02_03.bvh path/to/09_01.bvh path/to/02_04.bvh` to regenerate the phase-aligned joint samples. Root translation is discarded. Gameplay controls heading, distance and jump trajectories. The run loops while the single jump uses vertical velocity to advance from launch to landing.

### Captured movement transitions

The data used in this project was obtained from mocap.cs.cmu.edu.
The database was created with funding from NSF EIA-0196217.

The [Carnegie Mellon Graphics Lab database](https://mocap.cs.cmu.edu/) and the [BVH mirror index](https://github.com/una-dinosauria/cmu-mocap/blob/master/cmu-mocap-index-text.txt) identify the recordings below. These short clips are retimed to the game motor. The walking and running loops remain distance-driven.

| Movement | CMU take |
| --- | --- |
| Standing run start | 104_53 |
| Walk into a run | 127_04 |
| Acceleration into a faster run | 16_55 |
| Easing down from speed and ordinary braking | 16_08, two windows |
| Sudden stop | 127_05 |
| Running cuts to the left and right | 16_51 and 16_53 |
| Sharp planted reversals | 102_29, two windows |

Use the original 120 Hz BVH files from the mirror's data directory (subject folders 016, 102, 104 and 127). Keep them outside public. Run `node scripts/field-motion.mjs --transitions .data/moves` with the eight named BVH files together in that directory. The generator prints source hashes and writes only retargeted joint channels to src/lib/character/transitions.json. Run tests/capturedTransitions.test.ts after regeneration.

In development, browser Performance marks prefixed with `ranger:` identify the latest activation of each take. The shared rig blends torso, pelvis and limb motion before terrain foot placement. Runner uses running cuts on lane changes. Free movement can also trigger planted reversals. No capture translates the player or changes collision timing.

### Jumping, obstacle clearance and recovery

Use `node scripts/field-motion.mjs --traversal .data/moves` to regenerate src/lib/character/traversal.json. Use these additional 120 Hz CMU BVH recordings from the same mirror and follow the attribution above.

| Take | Use |
| --- | --- |
| 127_21 | Running jump and ordinary landing |
| 127_25 | Hands-free hurdle over a low obstacle and running landing |
| 104_13 | Loss of balance and recovery |

The clips retain torso, leg, elbow and shoulder motion, including independent arm spread. The running jump blends over the original 02_04 jump. The base obstacle jump blends with a captured reach and a two-arm contact solver near the obstacle. Takeoff selects a clearance pose from a forward approach to the Story root, a mapped Explore bench or a Runner root. It grants no clearance or stunt points. Vertical velocity sets the airborne phase. Ground contact selects the corresponding landing, or a stumble if the ranger clipped a root. A stumble can also follow a hard blocked sprint or a Story slip. Slides, climbing, gliding and seating interrupt these actions.

Use tests/capturedTraversal.test.ts for contact timing, action interruption, bench approach and Story obstacle coverage.

### Ledge, vault and swim motion

The [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/) supplied the motion data. The database was created with funding from NSF EIA-0196217. Use the 120 Hz BVH conversions named by take ID in a local folder and run `node scripts/water-motion.mjs .data/moves` to regenerate waterMotion.json.

- 01_12 supplies the reach and pull at the ledge. 01_09 supplies climbing and support.
- 125_01 supplies the simulated swimming entry. 126_10 supplies a repeating freestyle stroke.
- 127_23 supplies a forward reach combined with the existing obstacle jump and the support pose.

These are composite actions. The game controls displacement, blends clips by distance from the timber rim and solves arm contact to reachable targets. The fictional training crossing follows e13 in Runner, Explore and Story. It does not represent a real swimming location. In the deeper section, tap Dive or press U to submerge by up to one metre. Tap Surface or press U to come up. The edge forces resurfacing before hand contact. This visual depth offset is shared by the character, camera and world pose. The Story motor keeps its original ground reference. See tests/surfaceMotion.test.ts and tests/immersion.test.ts for coverage.

### Ranger expressions and secondary motion

The Blender field build runs scripts/ranger_performance.py to create neutral, relative shape keys on Ranger, FieldDetail, Strands and Digits. Keep sparse targets and their names when re-exporting. The shared Three.js rig applies these deltas before skeletal skinning. Finger bends interpolate through intermediate poses. Hair ribbons use damped motion. The vest uses two 3 × 4 particle panels with fixed-step Verlet integration, pinned upper rows, stretch and shear constraints and a local shirt contact plane. Six hem samples plus global sway and billow drive the matching Blender shapes on the body and trim. The skin shader approximates scattering with a warm diffuse wrap on the atlas. Run tests/rangerPerformance.test.ts after rebuilding the GLB.
