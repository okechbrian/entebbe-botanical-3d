"""Check scenario changes through the actual controls. Pass the local Next port."""
from pathlib import Path
import sys
import tempfile
from playwright.sync_api import sync_playwright, expect

base='http://127.0.0.1:'+str(int(sys.argv[1]))
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':960,'height':630})
    page.set_default_timeout(90000)
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('console',lambda msg:errors.append(msg.text[:500]) if 'Shader Error' in msg.text else None)
    page.goto(base+'/expedition/3d',wait_until='domcontentloaded')
    page.locator('canvas[data-pose]').wait_for()
    canvas=page.locator('canvas[data-pose]').element_handle()
    def button(text):
        return page.get_by_role('button',name=text,exact=True)
    def visit(index,goal):
        page.keyboard.press('g')
        button('Teleport').nth(index).click()
        expect(page.locator('header h1')).to_contain_text(goal,timeout=18000)
    def rest(n):
        button('Pause').click()
        clock=page.locator('aside p').first
        before=clock.inner_text()
        page.wait_for_timeout(1200)
        assert before==clock.inner_text()
        for _ in range(n):
            button('Wait 3 hours').click()
        print(clock.inner_text(),flush=True)
        button('Resume').click()
        page.wait_for_timeout(2100)
        assert canvas.evaluate("el=>el===document.querySelector('canvas')")
    def photo(name):
        page.screenshot(path=Path(tempfile.gettempdir())/('cycle-'+name+'.png'))
    clock=page.locator('.conditions')
    initial=clock.inner_text()
    page.wait_for_function("s=>document.querySelector('.conditions').textContent!==s",arg=initial)
    rest(1)
    expect(clock).to_contain_text('Mist')
    photo('mist')
    rest(3)
    expect(clock).to_contain_text('Night')
    expect(clock).to_contain_text('Rain')
    photo('rainforest')
    visit(0,'moon')
    page.mouse.move(515,320)
    page.mouse.down()
    page.mouse.move(340,320,steps=4)
    page.mouse.up()
    expect(page.locator('.discovery small')).to_contain_text('1 / 5',timeout=26000)
    visit(2,'three copper')
    rest(1)
    expect(clock).to_contain_text('Clear')
    expect(page.locator('header h1')).to_contain_text('two green')
    visit(3,'Sprint')
    expect(page.locator('.context')).to_contain_text('Reverse')
    visit(4,'Crouch')
    photo('shore')
    page.keyboard.press('c')
    page.locator('h1',has_text='Record it now').wait_for(timeout=30000)
    page.keyboard.press('f')
    expect(page.locator('.discovery small')).to_contain_text('2 / 5',timeout=10000)
    rest(3)
    expect(clock).to_contain_text('Day')
    assert not errors,errors
    print('Same scene through rain, mist, night, moon, plants, reverse race, dive and sunrise',flush=True)
    browser.close()
