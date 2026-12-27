"""Run against a local Next server with Python Playwright and Chrome."""
import sys
from playwright.sync_api import sync_playwright

base = 'http://127.0.0.1:' + str(int(sys.argv[1]) if len(sys.argv) > 1 else 3066)
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 960, 'height': 620}, has_touch=True)
    page.set_default_timeout(120000)
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base + '/') else r.abort())
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.goto(base + '/explore?roam=rainforest', wait_until='domcontentloaded')
    page.locator('canvas[data-pose]').wait_for()
    canvas = page.locator('canvas[data-pose]').element_handle()
    def walk_to(key,condition):
        page.keyboard.down(key)
        page.wait_for_function("() => {const [x,y,z]=document.querySelector('canvas').dataset.pose.split(',').map(Number);return "+condition+";}")
        page.keyboard.up(key)
    # Walk out to the mapped gardens, then approach from the trail without navigation.
    walk_to('s','z>35')
    page.get_by_text('FREE ROAM',exact=False).first.wait_for()
    walk_to('w','z<7')
    page.get_by_text('Jump over the striped root').wait_for()
    assert canvas.evaluate("el=>el===document.querySelector('canvas')")
    print('Same canvas on foot out and back',flush=True)
    # Read the rendered ranger arrow in the GIS map, including on narrow screens.
    arrow = """() => document.querySelector('polygon[points^="0,34"]').parentNode.transform.baseVal.getItem(0).matrix"""
    def position():
        return page.evaluate("() => { const p=(" + arrow + ")();return [p.e,p.f] }")
    def moved(start):
        page.wait_for_function("([x,z]) => { const p=(" + arrow + ")();return Math.hypot(p.e-x,p.f-z)>1 }", arg=start)
        print('Walk', start, position(), flush=True)
    start = position()
    assert start[1] < -140, start
    page.keyboard.down('s')
    moved(start)
    page.keyboard.up('s')
    page.keyboard.press('g')
    page.get_by_role('button', name='Teleport', exact=True).last.click()
    page.wait_for_function("() => (" + arrow + ")().e > 286")
    page.set_viewport_size({'width':390, 'height':760})
    stick = page.get_by_label('Move ranger')
    stick.wait_for()
    start = position()
    rect = stick.bounding_box()
    session = page.context.new_cdp_session(page)
    session.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[
        {'x':rect['x'] + 58, 'y':rect['y'] + 25}]})
    moved(start)
    session.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
    assert position()[0] > 286
    page.get_by_label('Pause', exact=True).click()
    page.get_by_role('button', name='Resume', exact=True).wait_for()
    paused = position()
    page.keyboard.down('w')
    page.wait_for_timeout(1300)
    page.keyboard.up('w')
    assert paused == position()
    page.get_by_role('button', name='Resume', exact=True).click()
    assert not errors, errors
    browser.close()
    print('Gardens to story, keyboard, teleport, touch and pause passed')
