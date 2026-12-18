"""Local tour GPS regression using bundled GIS and a mocked geolocation watcher.

python tests/gps_navigation_browser.py --url http://127.0.0.1:3001
Requires Python Playwright and installed Chrome. Never reads device location.
"""
import argparse
import heapq
import itertools
import json
import math
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:3001')
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
gis = json.loads((root / 'src/data/gardens-gis.json').read_text(encoding='utf-8'))
nodes = {n['id']: n for n in gis['nodes']}
origin = gis['meta']
lon_scale = 111320 * math.cos(math.radians(origin['originLat']))


def world(lat, lon):
    return ((lon - origin['originLon']) * lon_scale, -(lat - origin['originLat']) * 110574)


def nearest(point):
    return min(nodes, key=lambda k: math.hypot(nodes[k]['x'] - point[0], nodes[k]['z'] - point[1]))


start = nearest(world(0.0633621, 32.4752436))
goal = nearest(world(0.0602343, 32.4776618))
adjacency = {k: [] for k in nodes}
for edge in gis['edges']:
    adjacency[edge['from']].append((edge['to'], edge, True))
    adjacency[edge['to']].append((edge['from'], edge, False))
sequence = itertools.count()
queue = [(0, next(sequence), start, [])]
visited = set()
route = None
while queue:
    cost, _, node, path = heapq.heappop(queue)
    if node in visited:
        continue
    visited.add(node)
    if node == goal:
        route = path
        break
    for target, edge, forward in adjacency[node]:
        if target not in visited:
            heapq.heappush(queue, (cost + edge['length'], next(sequence), target, path + [(edge, forward)]))
assert route, 'Local GIS fixture has no gate-to-gate route'

trajectory = []
for edge, forward in route:
    points = edge['points'] if forward else list(reversed(edge['points']))
    for a, b in zip(points, points[1:]):
        steps = max(1, math.ceil(math.dist(a, b) / 8))
        trajectory.extend((a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps)
                          for i in range(1, steps + 1))

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, channel='chrome', args=['--enable-unsafe-swiftshader'])
    try:
        page = browser.new_page(viewport={'width': 1440, 'height': 1000})
        page.add_init_script('''
          window.__gpsTest = {
            watchers: new Map(), nextId: 0, offset: 0,
            emit(fix) {
              for (const {success} of this.watchers.values()) success({
                timestamp: fix.timestamp ?? Date.now(),
                coords: {latitude: fix.latitude, longitude: fix.longitude,
                  accuracy: fix.accuracy, heading: null, speed: null, altitude: null, altitudeAccuracy: null}
              });
            },
            fail() { for (const {failure} of this.watchers.values()) failure({code: 1, PERMISSION_DENIED: 1}); }
          };
          const realNow = Date.now;
          Date.now = () => realNow() + window.__gpsTest.offset;
          Object.defineProperty(navigator, 'geolocation', {configurable: true, value: {
            watchPosition(success, failure) {
              const id = ++window.__gpsTest.nextId;
              window.__gpsTest.watchers.set(id, {success, failure}); return id;
            },
            clearWatch(id) { window.__gpsTest.watchers.delete(id); }
          }});
        ''')
        page.goto(args.url)
        page.wait_for_load_state('networkidle')
        page.wait_for_selector('canvas', timeout=120000)
        print('Tour controls:', ascii(page.get_by_role('button').all_text_contents()), flush=True)
        page.get_by_role('button', name='Display and Atmosphere Settings', exact=True).click()
        page.get_by_label('Graphics Quality').select_option('balanced')
        page.get_by_role('button', name='Display and Atmosphere Settings', exact=True).click()
        page.get_by_role('button', name='Phone GPS', exact=True).click()
        page.wait_for_function('window.__gpsTest.watchers.size === 1')
        card = page.get_by_role('region', name='GPS navigation')

        def emit(x, z, accuracy=4, age=0):
            page.evaluate('window.__gpsTest.offset += 2000')
            page.evaluate('''fix => window.__gpsTest.emit({...fix, timestamp: Date.now() - fix.age})''', {
                'latitude': origin['originLat'] - z / 110574,
                'longitude': origin['originLon'] + x / lon_scale,
                'accuracy': accuracy, 'age': age,
            })

        def marker():
            return page.get_by_text(re.compile(r'^\d+\.\d+\u00b0[NE]$')).all_text_contents()

        def remaining():
            match = re.search(r'(\d+) m (?:to |\u00b7)', card.inner_text())
            assert match, 'Missing live route distance'
            return int(match.group(1))

        x, z = nodes[start]['x'], nodes[start]['z']
        emit(x, z)
        expect(card.get_by_text(re.compile('On mapped trail'))).to_be_visible()
        card.get_by_role('button', name='Guide to South Gate', exact=True).click()
        expect(card.get_by_text('Live Trail Guidance', exact=True)).to_be_visible()
        initial = remaining()
        frozen = marker()
        assert frozen and initial > 8

        emit(nodes[goal]['x'], nodes[goal]['z'], accuracy=80)
        expect(card.get_by_text(re.compile('Waiting for a clearer fix'))).to_be_visible()
        assert marker() == frozen
        expect(card.get_by_text('Live Trail Guidance', exact=True)).not_to_be_visible()
        emit(700, 650)
        expect(card.get_by_text(re.compile('away from the mapped trails'))).to_be_visible()
        assert marker() == frozen
        emit(x, z, age=20000)
        expect(card.get_by_text(re.compile('GPS fix is stale'))).to_be_visible()
        assert marker() == frozen
        emit(x, z)
        expect(card.get_by_text('Live Trail Guidance', exact=True)).to_be_visible()
        assert remaining() == initial
        page.evaluate('window.__gpsTest.offset += 11000')
        expect(card.get_by_text(re.compile('GPS signal is stale'))).to_be_visible()
        page.keyboard.press('p')
        page.evaluate('window.__gpsTest.offset += 3000')
        page.wait_for_timeout(350)
        assert marker() == frozen, 'Tour resumed simulated movement during live GPS'
        emit(x, z)
        assert remaining() == initial
        print('PASS: inaccurate, off-trail, stale, and missing fixes hold position and guidance', flush=True)

        observed = []
        for px, pz in trajectory:
            emit(px, pz)
            if card.get_by_text('Live Trail Guidance', exact=True).count():
                observed.append(remaining())
        expect(card.get_by_text(re.compile('Reached mapped trail access for'))).to_be_visible()
        assert remaining() <= 8 and len(set(observed)) > 3
        expect(page.get_by_role('button', name='Where to? (Gates, Rainforest, Lake...)', exact=True)).to_be_visible()
        print(f'PASS: {len(route)} mapped route edges advanced from mocked fixes to confirmed trail access', flush=True)

        page.evaluate('window.__gpsTest.fail()')
        expect(card.get_by_text(re.compile('Location permission denied'))).to_be_visible()
        expect(card.get_by_text('Live Trail Guidance', exact=True)).not_to_be_visible()
        card.get_by_role('button', name='Stop GPS Navigation', exact=True).click()
        page.wait_for_function('window.__gpsTest.watchers.size === 0')
        expect(card).not_to_be_visible()
        print('PASS: permission error holds guidance and stopping GPS clears the watcher', flush=True)
    except Exception:
        print('Failure page:', ascii(page.locator('body').inner_text()), flush=True)
        page.screenshot(path='.next/gps-navigation-failure.png')
        raise
    finally:
        browser.close()
