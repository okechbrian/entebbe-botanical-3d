# Rally · Entebbe Free Drive

Open /rally, select Free Drive, choose the car and light, then Start drive. The gold line goes from the Kitoro Road junction along Kiwafu Road, turning left onto Nakiwogo Road at the north end and finishing at the ferry. The white dot is the start, the blue dot the landing. Side streets are optional. Press R to recover on the nearest street. Red and white barriers mark the simulation limits.

## Source and extent

[OpenStreetMap contributors](https://www.openstreetmap.org/copyright) © 2026. The adapted database in [entebbe-drive.json](public/rally/entebbe-drive.json) is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Snapshot retrieved 27 December 2026. The garage includes attribution and a download of this database. No external map service, phone GPS or credentials are needed to play.

The reference route uses [way 48598670](https://www.openstreetmap.org/way/48598670) from node 614132393 to 611186826 and the final section of [way 181609144](https://www.openstreetmap.org/way/181609144) to [the ferry node](https://www.openstreetmap.org/node/611186814). It measures 3,289.53 metres. The municipal project length uses a different scope. The current playable network covers 14.62 km including this line. Not every residential lane is included.

## Refreshing the data

The importer takes three local OSM XML extracts. See the bounding boxes at the top of [the importer](scripts/entebbe_drive.py). Keep raw files under ignored .data and out of the published game. Run `python scripts/entebbe_drive.py` from the repository root. Check the two ways still join, review geometry changes and update the simulation test only after reconciling any route length changes. Run `npm test -- tests/entebbeDrive.test.ts`.

- Origin is latitude then longitude. Horizontal coordinates are metres east and south of the Kitooro start.
- Spine contains ordered [x, z] points. Streets contain [x, z, endX, endZ, OSM way ID, name, width in metres, paved, highlighted, start barrier, end barrier]. The final four flags are 0 or 1.
- Buildings contain a level count and alternating x, z outline coordinates. The importer filters small conflicts near roads. Appearance and missing levels are approximations.

## Field review

Confirm the actual surface and width at each junction, the sharp ferry turn, current works and access restrictions before extending coverage. Road markings, trees, lamps, facade details, the simplified shoreline and flat elevation are illustrative. Buildings, endpoint barriers, parked vehicles, roadside shop and stall fronts, walls and electricity poles have collision segments. Drains, signs, wires, lamps, trees and produce are scenery. The first version has no ambient traffic or enforcement of one-way rules. Use it for gameplay only.

## Kitooro and Kiwafu streetscape

The district uses the same OSM extract as the road network. The following points in metres are from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under ODbL 1.0. Names on signs are abbreviated where appropriate. The Entebbe Municipal Council confirms [Kitooro Market](https://entebbe.go.ug/kitooro-market/) and [Kitooro Taxi Park](https://entebbe.go.ug/kitooro-taxi-park/). Other shop listings have not been checked for current operation.

| Place | OSM reference | x, z |
| --- | --- | --- |
| Kitooro Market | node 4535945174 | 62, -257 |
| Kitooro Taxi Park | node 3952573393 | -15, -184 |
| JK Supermarket | way 816821725 | 16, -126 |
| Bata | node 664584090 | -47, 54 |
| Airgate Supermarket | node 10628410505 | 130, 29 |
| Homely Restaurant | node 3247479995 | 138, 26 |
| Beauty Reflections | node 664584107 | 223, -9 |
| Eden Pharmacy | node 664584100 | 230, -12 |

M, T and JK on the rotating map indicate the market, taxi park and JK Supermarket. From the start, take the first right onto Nyondo Road, then turn left towards Gabunga Road and the market. The gold route continues to Nakiwogo.

The market arcade, taxi stands and road-facing signs are original approximations. The trade signs along Kiwafu Road describe typical services. Their positions, compound walls, cable spans and drainage are generated in available space and require field review. Free Drive omits parked vehicles and motorcycles, including their collision barriers. The taxi park remains a landmark.

Run `python scripts/entebbe_facades.py` with Blender 5.3 bpy to regenerate `public/rally/entebbe-fronts.glb`. Its 15 original modules use vertex colours. The opening 500 m uses shop counters, steel grilles, folding doors, shade hoods, ventilated windows, porches and compound gates. Three.js fits an arcade and a pedestrian entrance to the market approach off Nyondo Road. The mix of stalls and lock-ups follows the [municipal market description](https://entebbe.go.ug/kitooro-market/). The frontage, finishes and individual trades are illustrative.

## Kitooro elevation study

The first stretch uses an illustrative 5.2 m ridge with a crest 100 m north of the origin. Its profile follows local Z across intersecting streets and fades back to the flat base at 270 m north and 20 m south. It is not surveyed elevation. Horizontal road positions and route distances still use the source map.

## Free Drive surface sources

The street renderer loads the original 1K JPEGs below only in Free Drive. The materials are available under [Poly Haven’s CC0 asset license](https://polyhaven.com/license).

- [Asphalt 02](https://polyhaven.com/a/asphalt_02) supplies diffuse and OpenGL normal maps. Weather, dust at the shoulders and lane wear are computed in the road shader.
- [Corrugated Iron 04](https://polyhaven.com/a/corrugated_iron_04) supplies the roof surface.
- [Plastered Wall](https://polyhaven.com/a/plastered_wall) supplies plaster variation on compound walls, shops and masonry.

The texture choices, roof pitches, upper storeys and landscaping are artistic approximations. Road centrelines, building footprints and the underlying OSM extract are unchanged.
