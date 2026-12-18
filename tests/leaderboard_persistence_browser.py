"""After npm run build, run this script with Python Playwright and Chrome installed.

Owns its local Node servers and disposable data. Never points at a deployed API.
"""
import concurrent.futures
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
assert (root / '.next/BUILD_ID').is_file(), 'Run npm run build first'
node = shutil.which('node')
assert node, 'Node is required'
test_base = Path(tempfile.gettempdir()).resolve()
temporary = tempfile.TemporaryDirectory(prefix='botanical-leaderboard-test-', dir=test_base)
test_root = Path(temporary.name).resolve()
assert test_root.parent == test_base and test_root.name.startswith('botanical-leaderboard-test-')
data_dir = test_root / 'records'
with socket.socket() as probe:
    probe.bind(('127.0.0.1', 0))
    port = probe.getsockname()[1]
url = f'http://127.0.0.1:{port}'
server = None
log = None
launches = 0
page = None


def api(method='GET', payload=None, timeout=10):
    request = urllib.request.Request(url + '/api/leaderboard', method=method,
        data=json.dumps(payload).encode() if payload is not None else None,
        headers={'Content-Type': 'application/json'})
    try:
        response = urllib.request.urlopen(request, timeout=timeout)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        return response.status, json.loads(response.read()), response.headers


def stop():
    global server, log
    if server is not None:
        server.terminate()
        try:
            server.wait(timeout=10)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait(timeout=10)
        server = None
    if log is not None:
        log.close()
        log = None


def start(directory=data_dir):
    global server, log, launches
    assert server is None
    env = os.environ.copy()
    env.update(NODE_ENV='production', NEXT_TELEMETRY_DISABLED='1', VERCEL='0', AWS_LAMBDA_FUNCTION_NAME='')
    if directory is None:
        env.pop('LEADERBOARD_STORAGE', None)
        env.pop('LEADERBOARD_DATA_DIR', None)
    else:
        assert Path(directory).resolve().is_relative_to(test_root)
        env.update(LEADERBOARD_STORAGE='file', LEADERBOARD_DATA_DIR=str(directory))
    launches += 1
    log = open(test_root / f'server-{launches}.log', 'wb')
    server = subprocess.Popen(
        [node, str(root / 'node_modules/next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', str(port)],
        cwd=root, env=env, stdout=log, stderr=subprocess.STDOUT,
        creationflags=subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0)
    print(f'Starting local test server {launches} (pid {server.pid}, port {port})', flush=True)
    deadline = time.monotonic() + 90
    last_error = None
    while time.monotonic() < deadline:
        if server.poll() is not None:
            raise AssertionError('Local test server exited during startup')
        try:
            api(timeout=10)
            return
        except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
            last_error = repr(error)
            time.sleep(0.1)
    raise AssertionError(f'Local test server did not become ready: {last_error}')


def score(name, value):
    return {'name': name, 'score': value, 'distanceMeters': 10, 'seedsCollected': 0, 'zone': 'Local test'}


try:
    start()
    status, body, headers = api()
    assert status == 200 and body == {'entries': []}
    assert headers['Cache-Control'] == 'no-store'
    for name, value in [('Fixture One', 1), ('Fixture Two', 2)]:
        assert api('POST', score(name, value))[0] == 201

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, channel='chrome', args=['--enable-unsafe-swiftshader'])
        try:
            page = browser.new_page(viewport={'width': 1440, 'height': 1000})
            page.goto(url)
            page.wait_for_load_state('networkidle')
            page.wait_for_selector('canvas', timeout=120000)
            print('Local controls:', ascii(page.get_by_role('button').all_text_contents()), flush=True)
            page.get_by_role('button', name='Display and Atmosphere Settings', exact=True).click()
            page.get_by_label('Graphics Quality').select_option('balanced')
            page.get_by_role('button', name='Display and Atmosphere Settings', exact=True).click()
            page.get_by_role('button', name='Runner', exact=True).click()
            expect(page.get_by_role('heading', name='Trail Run Complete!')).to_be_visible(timeout=120000)
            expect(page.get_by_text('Fixture Two', exact=True)).to_be_visible()
            page.get_by_role('textbox', name='Ranger name').fill('Persistent Ranger')
            with page.expect_response(lambda r: r.url.endswith('/api/leaderboard') and r.request.method == 'POST') as response:
                page.get_by_role('button', name='Post', exact=True).click()
            assert response.value.status == 201
            saved = response.value.json()['entry']
            expect(page.get_by_text('Score posted to Entebbe Ranger Leaderboard!', exact=True)).to_be_visible()
            assert (data_dir / (saved['id'] + '.json')).is_file()
            snapshot = api()[1]['entries']
            backup = test_root / 'records-backup'
            # Both sides of this reversible fixture move are inside this disposable root.
            assert data_dir.resolve().is_relative_to(test_root) and backup.resolve().is_relative_to(test_root)
            data_dir.rename(backup)
            data_dir.write_text('Disposable storage outage fixture', encoding='utf-8')
            page.get_by_role('button', name='Run Again', exact=True).click()
            assert api()[0] == 503
            assert api('POST', score('Rejected Fixture', 99999))[0] == 503
            expect(page.get_by_role('heading', name='Trail Run Complete!')).to_be_visible(timeout=120000)
            load_error = page.get_by_role('alert').filter(has_text='Leaderboard unavailable')
            expect(load_error).to_be_visible(timeout=20000)
            page.get_by_role('button', name='Retry leaderboard', exact=True).click()
            expect(load_error).to_be_visible()
            page.get_by_role('textbox', name='Ranger name').fill('Retry Ranger')
            page.get_by_role('button', name='Post', exact=True).click()
            expect(page.get_by_role('alert').filter(has_text='Could not confirm')).to_be_visible()
            expect(page.get_by_text('Score posted to Entebbe Ranger Leaderboard!', exact=True)).not_to_be_visible()

            data_dir.unlink()
            assert backup.resolve().is_relative_to(test_root) and data_dir.resolve().is_relative_to(test_root)
            backup.rename(data_dir)
            assert api()[1]['entries'] == snapshot, 'Failed writes appeared through a fallback'
            page.get_by_role('button', name='Retry leaderboard', exact=True).click()
            expect(load_error).not_to_be_visible()
            expect(page.get_by_text('Persistent Ranger', exact=True)).to_be_visible()
            with page.expect_response(lambda r: r.url.endswith('/api/leaderboard') and r.request.method == 'POST') as response:
                page.get_by_role('button', name='Retry', exact=True).click()
            assert response.value.status == 201
            expect(page.get_by_text('Score posted to Entebbe Ranger Leaderboard!', exact=True)).to_be_visible()
            print('PASS: real storage failure shows load/post errors; retry works after storage recovery', flush=True)
        except Exception:
            if page is not None:
                print('Failure page:', ascii(page.locator('body').inner_text()), flush=True)
                page.screenshot(path=str(root / '.next/leaderboard-persistence-failure.png'))
            raise
        finally:
            browser.close()

    # Cold server checks run after closing the continuously rendered 3D scene.
    ui_snapshot = api()[1]['entries']
    stop()
    start()
    assert api()[1]['entries'] == ui_snapshot
    assert any(entry['id'] == saved['id'] for entry in ui_snapshot)
    print('PASS: scores posted through Runner survive a real server process restart', flush=True)

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        responses = list(pool.map(lambda i: api('POST', score(f'Rank Fixture {i}', 500 + i)), range(14)))
    assert all(status == 201 for status, _, _ in responses)
    records = [json.loads(file.read_text(encoding='utf-8'))['entry'] for file in data_dir.glob('*.json')]
    assert len(records) == 18, 'A concurrent or UI submission was lost/duplicated'
    expected = sorted(records, key=lambda e: (-e['score'], e['createdAt'], e['id']))[:10]
    assert api()[1]['entries'] == expected
    stop()
    start()
    assert api()[1]['entries'] == expected
    print('PASS: concurrent submissions, top-ten ranking, and stable ids persist across restart', flush=True)

    stop()
    start(None)
    assert api()[0] == 503 and api('POST', score('No Configuration', 99999))[0] == 503
    stop()
    start()
    assert api()[1]['entries'] == expected
    print('PASS: missing production configuration returns 503 without memory fallback', flush=True)
except Exception:
    latest_log = test_root / f'server-{launches}.log'
    if latest_log.is_file():
        print('Local test server log:', ascii(latest_log.read_text(encoding='utf-8', errors='replace')[-5000:]), flush=True)
    raise
finally:
    stop()
    # Never clean configured application data, only this generated disposable directory.
    assert test_root.resolve().parent == test_base and test_root.name.startswith('botanical-leaderboard-test-')
    temporary.cleanup()
