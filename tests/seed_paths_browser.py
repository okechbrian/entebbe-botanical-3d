"""Exercise the five paths with an existing reward in an isolated local browser."""
from pathlib import Path
import tempfile
import sys
from playwright.sync_api import sync_playwright, expect

base='http://127.0.0.1:'+str(int(sys.argv[1]))
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':960,'height':630},has_touch=True)
    page.set_default_timeout(35000)
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('console',lambda msg:errors.append(msg.text[:500]) if 'Shader Error' in msg.text else None)
    page.goto(base+'/expedition/3d',wait_until='domcontentloaded')
    page.evaluate("""()=>{
      localStorage.setItem('entebbe.hidden-wings.v1',JSON.stringify(['heritage_gate','rainforest','medicinal','arboretum','lakeshore']));
      localStorage.setItem('entebbe.winged-seed.v1','visible');
    }""")
    bloom='--bloom' in sys.argv
    if bloom:
        page.evaluate('''()=>{
          const ids=JSON.parse(localStorage.getItem('entebbe.hidden-wings.v1'));
          localStorage.setItem('entebbe.seed-paths.v1',JSON.stringify({opened:ids,visited:ids}));
        }''')
    page.reload(wait_until='domcontentloaded')
    canvas=page.locator('canvas[data-pose]')
    canvas.wait_for()
    def button(name):
        return page.get_by_role('button',name=name,exact=True)
    def shot(name):
        page.screenshot(path=Path(tempfile.gettempdir())/('seed-'+str(name)+'.png'))
    def pose():
        return list(map(float,canvas.get_attribute('data-pose').split(',')))
    def walk(distance):
        page.keyboard.down('w')
        page.wait_for_function("""([axis,sign,start,target])=>
            (Number(document.querySelector('canvas[data-pose]').dataset.pose.split(',')[axis])-start)*sign>=target""",
            arg=[axis,sign,start,distance-.45],timeout=22000)
        page.keyboard.up('w')
        page.wait_for_timeout(800)
    try:
        for index,(axis,sign) in enumerate([(0,1),(2,1),(0,-1),(0,1),(0,-1)]):
            if bloom and index!=4:
                continue
            page.keyboard.press('g')
            button('Teleport').nth(index).click()
            page.wait_for_timeout(1600)
            if index==2 or bloom:
                page.set_viewport_size({'width':390,'height':844})
            start=pose()[axis]
            print(index,'start',pose(),flush=True)
            button('Reveal · B').tap()
            page.wait_for_timeout(700)
            if bloom:
                walk(18)
                button('Finish · B').tap()
                break
            if index==2:
                walk(4)
                button('Gather · B').tap()
            if index==3:
                page.keyboard.down('Shift')
            walk(8)
            print('Approach',pose(),page.locator('.watch').inner_text(),flush=True)
            if index==0:
                page.mouse.move(400,315)
                page.mouse.down()
                page.mouse.move(508,315,steps=3)
                page.mouse.up()
            if index==1:
                button('Crouch').tap()
            if index==3:
                page.keyboard.up('Shift')
            if index==4:
                button('Anchor · B').tap()
            action=['Reflect','Sing','Water','Release','Lift'][index]
            button(action+' · B').wait_for(timeout=15000)
            page.keyboard.press('b')
            button('Guide · B').wait_for(timeout=8000)
            if index==1:
                button('Crouch').tap()
            shot('ramp-'+str(index))
            walk(18)
            print('Lookout',pose(),page.locator('.watch').inner_text(),flush=True)
            button('Finish · B').wait_for(timeout=6000)
            shot(index)
            button('Finish · B').tap()
        if bloom:
            button('Awaken · B').tap()
            shot('sun')
            page.mouse.move(145,425)
            page.mouse.down()
            page.mouse.move(253,425,steps=4)
            page.mouse.up()
            button('Reflect · B').tap()
            button('Crouch').tap()
            button('Sing · B').tap()
            button('Crouch').tap()
            print('Sun and root song passed',pose(),flush=True)
            page.keyboard.down('w')
            page.wait_for_function("x=>Number(document.querySelector('canvas[data-pose]').dataset.pose.split(',')[0])>=x-8.35",arg=start,timeout=22000)
            page.keyboard.up('w')
            shot('pool')
            for action in ['Anchor','Lift','Gather']:
                button(action+' · B').tap(timeout=15000)
            print('Tide and dew passed',pose(),flush=True)
            button('Sprint').tap()
            walk(18)
            button('Release · B').tap()
            button('Water · B').tap()
            expect(page.locator('.watch')).to_contain_text('Canopy Wings earned')
            shot('wings')
            button('OK · B').tap()
            print('Wind, water and reward passed',pose(),flush=True)
        page.reload(wait_until='domcontentloaded')
        canvas.wait_for()
        button('Pause').click()
        button('Field journal').click()
        expect(page.locator('section')).to_contain_text('Seed paths · 5/5')
        if bloom:
            button('Fold away Canopy Wings').tap()
            button('Equip Canopy Wings').tap()
            button('Keep exploring').tap()
            page.keyboard.press('Space')
            page.wait_for_function("()=>Number(document.querySelector('canvas[data-pose]').dataset.pose.split(',')[1])>.3")
            page.keyboard.press('Space')
            button('Fold').wait_for(timeout=4000)
            button('Jump').wait_for()
            print('Restored wings, glide and landing passed',flush=True)
        assert not errors,errors
        print('All five paths restored',flush=True)
    except Exception:
        shot('failure')
        print(pose(),page.locator('body').inner_text()[:650],flush=True)
        raise
    finally:
        browser.close()
