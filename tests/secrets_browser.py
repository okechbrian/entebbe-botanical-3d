"""Run with python tests/secrets_browser.py PORT against local Next."""
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base='http://127.0.0.1:'+str(int(sys.argv[1]))
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':960,'height':630},has_touch=True)
    page.set_default_timeout(45000)
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('console',lambda msg:errors.append(msg.text[:500]) if 'Shader Error' in msg.text else None)
    page.goto(base+'/expedition/3d',wait_until='domcontentloaded')
    canvas=page.locator('canvas[data-pose]')
    canvas.wait_for()
    def button(name):
        return page.get_by_role('button',name=name,exact=True)
    def save(name):
        page.screenshot(path=Path(tempfile.gettempdir())/('hidden-'+name+'.png'))
    def pose():
        return list(map(float,canvas.get_attribute('data-pose').split(',')))
    try:
        for index,side in enumerate([-1,1,-1,1,-1]):
            page.keyboard.press('g')
            button('Teleport').nth(index).click()
            page.wait_for_timeout(1500)
            button('Pause').click()
            if button('Wait for rare visitor').count():
                button('Wait for rare visitor').click()
            print(index,page.locator('aside p').first.inner_text(),flush=True)
            button('Resume').click()
            page.locator('.watch[data-ready]').wait_for()
            x=pose()[0]
            key='d' if side>0 else 'a'
            page.keyboard.down(key)
            page.wait_for_function("""([x,side])=>
              (Number(document.querySelector('canvas[data-pose]').dataset.pose.split(',')[0])-x)*side>3.45""",
              arg=[x,side],timeout=18000)
            page.keyboard.up(key)
            if index==1:
                button('Crouch').tap()
            page.wait_for_timeout(1000)
            print('Position',pose(),page.locator('.watch').inner_text(),flush=True)
            save(str(index))
            for flash in range(2 if index==3 else 1):
                cue='Mark flash '+str(flash+1)+' now!' if index==3 else 'Record now!'
                page.locator('.watch[data-ready=true]',has_text=cue).wait_for(timeout=23000)
                if index==1:
                    button('Record · V').tap()
                else:
                    page.keyboard.press('v')
            button('View find').wait_for(timeout=9000)
            print('Found',page.locator('.watch').inner_text(),flush=True)
        button('Listen · V').wait_for(timeout=30000)
        page.reload(wait_until='domcontentloaded')
        canvas.wait_for()
        button('Pause').click()
        button('Field journal').click()
        expect(page.locator('section')).to_contain_text('Hidden wings · 5/5')
        expect(page.locator('section')).to_contain_text('0 / 5 PAGES')
        expect(page.locator('section')).to_contain_text('Secret mission · Unlocked')
        button('Keep exploring').click()
        page.keyboard.press('g')
        button('Teleport').nth(4).click()
        page.wait_for_timeout(1500)
        x=pose()[0]
        page.keyboard.down('a')
        page.wait_for_function("x=>Number(document.querySelector('canvas[data-pose]').dataset.pose.split(',')[0])<x-3.45",arg=x,timeout=18000)
        page.keyboard.up('a')
        button('Listen · V').click()
        page.locator('.notes button[data-lit=true]').wait_for()
        save('song')
        page.locator('.notes button:first-child:enabled').first.wait_for()
        page.keyboard.press('1')
        expect(page.locator('.melody')).to_contain_text('Try again',timeout=8000)
        button('Replay song').click()
        page.set_viewport_size({'width':390,'height':844})
        for n in [5,1,3,2,4]:
            page.locator('.notes button[data-lit=true]',has_text=str(n)).wait_for(timeout=12000)
        page.locator('.notes button:first-child:enabled').first.wait_for()
        save('mobile')
        for n in [5,1,3,2,4]:
            page.locator('.notes button').nth(n-1).tap()
        expect(page.locator('.watch')).to_contain_text('winged seed',timeout=8000)
        page.wait_for_timeout(1500)
        save('seed')
        page.reload(wait_until='domcontentloaded')
        canvas.wait_for()
        page.wait_for_timeout(1800)
        save('restored')
        button('Pause').click()
        button('Field journal').click()
        expect(page.locator('section')).to_contain_text('Secret mission · Complete')
        button('Hide winged seed').click()
        button('Show winged seed').wait_for()
        print('Unlock, replay, incorrect guess, five mobile notes, restored reward and hide passed',flush=True)
        assert not errors,errors
        print('Five secrets restored independently of story pages',flush=True)
    except Exception:
        save('failure')
        print(page.locator('body').inner_text()[:650],flush=True)
        raise
    finally:
        browser.close()
