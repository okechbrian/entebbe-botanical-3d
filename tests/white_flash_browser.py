"""Run against a local Next server with Python Playwright and Chrome."""
import sys
from playwright.sync_api import sync_playwright, expect

url = 'http://127.0.0.1:' + str(int(sys.argv[1]) if len(sys.argv)>1 else 3047)
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 390, 'height': 844}, has_touch=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url, wait_until='domcontentloaded')
    page.get_by_role('link', name='Story').click(timeout=60000)
    def press(name):
        page.get_by_role('button', name=name, exact=True).click()
    def hit(move):
        page.get_by_text(move+' now!', exact=True).wait_for(timeout=12000)
        press(move)
    def observe(manual=False):
        hit('Stop')
        press('Take photo')
        expect(page.get_by_role('status')).to_contain_text('sunlit leaf')
        if manual:
            expect(page.get_by_role('button', name='Auto-frame on')).to_be_visible()
            press('Middle')
            expect(page.get_by_role('button', name='Auto-frame off')).to_be_visible()
            page.get_by_role('button', name='Middle').get_by_role('img').wait_for()
        else:
            press('Auto-frame off')
        page.get_by_role('img', name='Black-and-white colobus').wait_for()
        press('Take photo')
        expect(page.get_by_role('heading')).to_have_text('Black-and-white colobus')
    press('Enter the rainforest →')
    press('Slide')
    expect(page.get_by_role('status')).to_contain_text('Wrong move')
    press('Pause')
    page.wait_for_timeout(4200)
    press('Resume journey')
    hit('Jump')
    page.get_by_text('Shortcut · Jump', exact=False).click()
    for move in ['Jump','Slide','Slide','Jump']:
        hit(move)
    observe()
    press('Try the other trail')
    page.get_by_text('Listening trail · Echo', exact=False).click()
    press('High')
    expect(page.get_by_role('status')).to_contain_text('Listen again')
    for call in ['Low','High','Low','Low','High']:
        press(call)
    observe(manual=True)
    page.reload()
    press('Journal · 2/2')
    expect(page.get_by_text('Field journal · 2 / 2 trails')).to_be_visible()
    assert not errors, errors
    print('PASS mobile Story entry, retry, pause, both trails, retakes and saved journal')
    browser.close()
