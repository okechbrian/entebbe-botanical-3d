"""Local UI regression: run against `npm start` with Python Playwright installed.

python tests/runner_reliability_browser.py --url http://127.0.0.1:3001
Uses installed Chrome and mocks every leaderboard request; no scores are saved.
"""
import argparse
import re
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:3001')
args = parser.parse_args()

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, channel='chrome', args=['--enable-unsafe-swiftshader'])
    try:
        page = browser.new_page(viewport={'width': 1440, 'height': 1000})
        requests = []
        pending = []

        def leaderboard(route):
            if route.request.method == 'GET':
                route.fulfill(json={'entries': []})
                return
            requests.append(route.request.post_data_json)
            if len(requests) == 1:
                pending.append(route)
            elif len(requests) == 2:
                route.fulfill(status=200, json={'entries': []})
            else:
                entry = {**requests[-1], 'id': 'mock-run', 'createdAt': '2026-12-17T00:00:00Z'}
                route.fulfill(status=201, json={'entry': entry, 'entries': [entry]})

        page.route('**/api/leaderboard', leaderboard)
        page.goto(args.url)
        page.wait_for_load_state('networkidle')
        print('Local page buttons:', ascii(page.get_by_role('button').all_text_contents()), flush=True)
        page.get_by_role('button', name='Display and Atmosphere Settings', exact=True).click()
        page.get_by_label('Graphics Quality').select_option('balanced')
        page.get_by_role('button', name='Display and Atmosphere Settings', exact=True).click()
        page.get_by_role('button', name='Runner', exact=True).click()
        page.keyboard.press('p')

        def metrics():
            return page.get_by_text(re.compile(r'^\d+(?:\.\d+)? (?:m|m/s|seeds)$')).all_text_contents()

        frozen = metrics()
        assert frozen, 'Runner HUD metrics missing'
        page.keyboard.press('a')
        page.keyboard.press('Space')
        page.keyboard.press('s')
        page.wait_for_timeout(1500)
        assert metrics() == frozen, 'Runner metrics changed while paused'
        expect(page.get_by_role('heading', name='Trail Run Complete!')).not_to_be_visible()
        print('PASS: paused Runner metrics remain frozen after gameplay inputs', flush=True)
        page.keyboard.press('p')
        expect(page.get_by_role('heading', name='Trail Run Complete!')).to_be_visible(timeout=120000)
        print('PASS: local Runner entry, pause, ignored inputs, resume, and collision', flush=True)

        page.get_by_role('textbox', name='Ranger name').fill('Regression Ranger')
        page.get_by_role('button', name='Post', exact=True).click()
        expect(page.get_by_role('button', name='Posting…', exact=True)).to_be_disabled()
        expect(page.get_by_role('textbox', name='Ranger name')).to_be_disabled()
        page.locator('form').evaluate('(form) => form.requestSubmit()')
        page.wait_for_timeout(200)
        assert len(requests) == 1, 'Duplicate request while posting'
        pending.pop().fulfill(status=500, json={'error': 'Mock server failure'})
        error = page.get_by_role('alert').filter(has_text='Could not confirm')
        expect(error).to_be_visible()
        expect(page.get_by_text('Score posted to Entebbe Ranger Leaderboard!', exact=True)).not_to_be_visible()
        expect(page.get_by_role('textbox', name='Ranger name')).to_have_value('Regression Ranger')

        page.get_by_role('button', name='Retry', exact=True).click()
        expect(error).to_be_visible()
        expect(page.get_by_role('button', name='Retry', exact=True)).to_be_enabled()
        page.get_by_role('button', name='Retry', exact=True).click()
        expect(page.get_by_text('Score posted to Entebbe Ranger Leaderboard!', exact=True)).to_be_visible()
        assert len(requests) == 3
        assert requests[0] == requests[1] == requests[2], 'Retry changed the submitted run'
        page.get_by_role('button', name='Run Again', exact=True).click()
        expect(page.get_by_role('heading', name='Trail Run Complete!')).not_to_be_visible()
        print('PASS: pending lock, HTTP failure, invalid confirmation, retry, confirmed success, restart', flush=True)
    except Exception:
        print('Failure page:', ascii(page.locator('body').inner_text()), flush=True)
        page.screenshot(path='.next/runner-reliability-failure.png')
        raise
    finally:
        browser.close()
