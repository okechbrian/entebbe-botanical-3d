# Entebbe Drive

## The first drive

Choose the black Polo or a Toyota Premio. Pull out near Kitooro Market, pass the taxi park, take a familiar turn into Kiwafu and follow the road towards Nakiwogo. Turn off the suggested route, park, reverse, try another street and return after dark. A resident should be able to guide a friend through the drive by describing landmarks without looking at a minimap.

Build one continuous world at real distances. Players can drive without starting a mission, switch their preferred vehicle at a garage, park at the Gardens and continue the existing adventure on foot. Return to the parked car with its settings intact. Keep Stage and Circuit available as separate closed events. The existing fictional rally course is never a source for public streets.

## Evidence and limits

- The [2021 municipal development plan, section 4.11.1 and appendices III–IV](https://nppb.go.ug/wp-content/uploads/2023/05/ENTEBBE-Municipality-Final-Physical-Development-Plan-REPORT.pdf) reports 140.22 km of roads. Use this to estimate scale and reconcile names. Recalculate current coverage from a dated road inventory. Do not assign surfaces from the historical totals.
- The [council project schedule](https://entebbe.go.ug/wp-content/uploads/2025/12/Projects-FY-2024-25.pdf) identifies 4.3 km for Kitooro–Kiwafu–Nakiwogo. The [council project library](https://entebbe.go.ug/gkma-projects/) lists strip maps and an asset inventory. Plans describe intended work. Verify construction, drainage, turn restrictions and surface changes in the field before depicting them as complete.
- [URA motor vehicle statistics](https://ura.go.ug/en/research-publications/statistics/statistics-on-motor-vehicle-data/) cover imports and registrations. [UBOS Table 4](https://www.ubos.org/wp-content/uploads/publications/08_2026ICT_and_Transport_Report_Report_Q3_2025_2026.pdf#page=9) reports 12,540 cars, 50,489 motorcycles and 3,162 tricycles newly registered privately nationwide in Q3 FY 2025/26. These are flows, not the active fleet or a traffic ratio.
- [Daily Monitor on common models](https://www.monitor.co.ug/uganda/business/auto/where-you-can-find-the-best-selling-cars-5130704) and [the Hiace](https://www.monitor.co.ug/uganda/business/auto/the-hiace-is-a-user-friendly-van-4125100) support the shortlist. No verified Entebbe model ranking yet.

## Choose cars from evidence

1. Seek aggregate counts from URA and the Ministry of Works and Transport by make, model, body type, model-year band, registration year and geography where available. Keep active stock, new registrations and imports separate. Never request owner or plate records. Record whether geography describes registration or actual operation.
2. Sample Kitooro, Kiwafu, Nakiwogo, central town, the Gardens approach and a public airport approach. Count passing vehicles in 20-minute morning, midday and evening windows on two weekdays and a weekend day. That gives 54 windows or 18 observer-hours. Record direction, vehicle class, model family where identifiable, broad generation, colour and unknowns. No identifiable imagery needed. Repeat thin samples and flag roadworks or unusual events.
3. Use local counts within each place and time band for traffic. Keep parked vehicles separate. Report sample sizes and unknown shares. Never force a national percentage onto a street. Choose playable models using observed frequency, a local player vote and distinct driving roles. Confirm the generation and trim before building the cockpit.

| Delivery | Proposed vehicles | Purpose |
| --- | --- | --- |
| First playable | Existing black five-door 2006 Polo BTS, right-hand-drive automatic Toyota Premio | Contrast a familiar manual with an everyday automatic. Offer both immediately. |
| First traffic | Hiace commuter taxi, boda motorcycles, passenger saloons and wagons, pickup, delivery van | Show real stopping patterns and vehicle scale from the first drive. |
| First garage expansion | Corolla Fielder, Hiace, RAV4, Hilux | Wagon, passenger service, SUV and load-carrying pickup. |
| Local vote | Vitz, Spacio, Sienta, Wish, Probox, Forester, Prado, other observed favourites | Select by local evidence. Consider a rideable boda separately once two-wheel physics are ready. |

Save favourite, colour, camera, transmission preference where supported, seating and last safe parking location. Keep street and competition setups separate. For each playable model verify dimensions, turning circle, drivetrain, gear ratios, braking and suspension. Model right-hand-drive interiors where appropriate, mirrors, working controls and distinct engine audio. Use original Blender assets, permitted references and fictional plates. Clear branding and asset rights before release.

## Build the map once, then extend it

| Order | Area | What proves it works |
| --- | --- | --- |
| 1 | Kitooro Market and taxi park through Kiwafu to Nakiwogo | Full corridor, genuine side streets, a verified alternate route, landing approach and return trip. |
| 2 | Central Entebbe, Gardens gate, Victoria Mall, public approaches to the zoo and lakeshore | Drive from Kiwafu, park, walk into the existing Gardens and resume in the same vehicle. |
| 3 | Lugonjo, Katabi, Manyago, Bugonga and remaining neighbourhood streets | Residential junctions, schools, shops, hills, local parking and drainage. Audit gaps against the municipal boundary. |
| 4 | Public airport access, Kitooro connections and remaining municipal roads | Accurate access limits, signage, drop-off where permitted and complete public-road audit. Exclude restricted interiors and private access. |
| 5 | Optional extension towards Abayita Ababiri, Kisubi and beyond | Add only after the municipal network passes the coverage and performance checks. |

These are production packages, not separate levels. Confirm local spelling variants, boundaries and public access in the inventory. Distinguish footpaths, gated drives and roads under construction from public car routes.

### Accuracy workflow

1. Freeze a dated [Uganda OpenStreetMap extract](https://download.geofabrik.de/africa/uganda.html). Clip to municipal limits with a buffer. Preserve source IDs, names, aliases, one-ways, barriers, turn restrictions, road layers, buildings, water and land use. Plan [OSM attribution and ODbL compliance](https://www.openstreetmap.org/copyright). Track permissions separately for municipal and photographic sources.
2. Reconcile with the road register and field observations. Maintain a record per segment and structure with source, observation date, location, confidence, access, dimensions, surface, reference rights and review status. Never invent missing connections or names. An unnamed real street stays unnamed.
3. Verify every junction from each public approach. Record lanes, medians, cambers, bumps, culverts, drains, crossings, kerbs, signs, lights, taxi stops and boda stages. Use licensed elevation data for terrain and measured profiles for road details. Keep planned improvements separate from observed conditions.
4. Place buildings on verified footprints. Prioritise exact street-facing landmarks and shopfronts, then walls, gates, roofs, poles, wires, trees, painted signs and road wear. Use original modular parts matched to references. Mark approximate facades in the review inventory, never as surveyed replicas. Avoid identifiable people, number plates and private details.
5. Publish coverage internally by area, including reviewed public kilometres divided by inventoried public kilometres, junctions reviewed, buildings matched, missing streets and unresolved changes. Validate new construction before updating a released district.

## Engineering sequence

- Start with a standalone Drive Entebbe entry and a shared garage. In [race.ts](src/app/rally/race.ts) the current Stage and Circuit are ordered tracks. Extract vehicle motion and controls behind tests. Keep checkpoints, race clocks, opponents and race recovery in rally mode. City driving uses world coordinates, surface contact and collisions. A missed turn triggers optional rerouting, never steering correction or teleportation.
- Convert geographic coordinates to metres using a shared anchor with [the Gardens GIS](src/data/gardens-gis.json). Check gate alignment and heading before joining worlds. Build road surfaces, intersection meshes, collision geometry and a directed lane network offline. Test real dead ends, legal turns, layer separation, parking and loading across tile borders.
- Start with 256 m streaming tiles and tune on phones. Preload adjacent tiles in all directions and farther along the travel direction. Load collision before visual detail. Instance repeated assets, simplify distant buildings and traffic, and unload old tiles. Reuse [adaptive quality](src/app/rally/quality.ts), weather, mirrors, lights and driver animations. Keep city downloads out of the initial Gardens page.
- Implement left-side traffic, yielding, queues, indicators, taxi stops and re-entry, boda movement, pedestrian crossings and parked cars. Tune densities from observations. Use the same map for routing, traffic and navigation. No device GPS required.
- Add optional jobs in the world. Deliver market goods to a verified Kiwafu stop without damage, pick up passengers at marked stages, meet a ferry arrival and guide visitors to the Gardens. Reward route knowledge, smooth braking, accurate parking and passenger comfort. Keep timed races on closed courses and city scores separate from rally times.

## Milestones and release tests

1. **Map audit.** Deliver source register, annotated road network, missing-data list, field survey sheet and vehicle count template. Choose two known junctions and one verified side-street return before detailed modelling.
2. **Driving prototype.** Greybox Kitooro through Kiwafu to Nakiwogo in the Polo. Prove free turns, reverse, parking, alternate routes, real distances and streaming. Run current rally tests unchanged.
3. **Recognition test.** Finish one busy Kitooro junction and a quieter Kiwafu stretch to production quality. Recruit five residents for a blind navigation test. Target four of five recognising both locations and reaching the destination without map prompts. Fix recurring wrong turns before expanding the art pass.
4. **First playable district.** Complete the corridor, add the Premio, mixed traffic, changing weather and one optional delivery. Verify both directions, every legal junction movement, all included side roads, day/night visibility and save/resume.
5. **Town rollout.** Connect the Gardens, expand by district and repeat the same reviews. Target sustained 30 fps on a selected mid-range Android phone and 60 fps on the reference desktop, with a 20-minute wet evening drive, no missing collision or forced reloads. Record device, frame times, memory and download sizes. Treat targets as unverified until measured.

Release a district as complete only when every inventoried public street is accounted for, all playable connections are verified, and missing or approximate infrastructure is explicitly documented. Estimate wider production cost after measuring survey and art hours per kilometre in both the busy and residential samples.
