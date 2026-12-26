"""Local Chrome. Start with a completed First Bloom, fly with keyboard and touch."""
from pathlib import Path
import sys
import tempfile
from playwright.sync_api import sync_playwright,expect

base='http://127.0.0.1:'+str(int(sys.argv[1]))
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':960,'height':630},has_touch=True)
    page.set_default_timeout(90000)
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('console',lambda msg:errors.append(msg.text[:500]) if 'Shader Error' in msg.text else None)
    page.goto(base+'/expedition/3d',wait_until='domcontentloaded')
    page.evaluate("""()=>{
      const ids=['heritage_gate','rainforest','medicinal','arboretum','lakeshore'];
      localStorage.setItem('entebbe.hidden-wings.v1',JSON.stringify(ids));
      localStorage.setItem('entebbe.winged-seed.v1','visible');
      localStorage.setItem('entebbe.seed-paths.v1',JSON.stringify({opened:ids,visited:ids,blossomed:true}));
    }""")
    finale='--finale' in sys.argv
    if finale:
        page.evaluate('''()=>{
          const save=JSON.parse(localStorage.getItem('entebbe.seed-paths.v1'));
          localStorage.setItem('entebbe.seed-paths.v1',JSON.stringify({...save,crowns:save.opened}));
        }''')
    page.reload(wait_until='domcontentloaded')
    canvas=page.locator('canvas[data-pose]')
    canvas.wait_for()
    def button(name):
        return page.get_by_role('button',name=name,exact=True)
    def shot(name):
        page.screenshot(path=Path(tempfile.gettempdir())/('flight-'+str(name)+'.png'))
    def pose():
        return list(map(float,canvas.get_attribute('data-pose').split(',')))
    def until(axis,sign,value):
        page.wait_for_function("""([axis,sign,value])=>
          Number(document.querySelector('canvas[data-pose]').dataset.pose.split(',')[axis])*sign>=value""",
          arg=[axis,sign,value],timeout=20000)
    try:
        for j,(axis,sign) in enumerate([(0,1),(2,1),(0,-1),(0,1),(0,-1)]):
            if j==3:
                page.set_viewport_size({'width':390,'height':844})
            page.keyboard.press('g')
            button('Teleport').nth(j).click()
            page.wait_for_timeout(1500)
            start=pose()[axis]*sign
            side=2-axis
            cross=sign if axis==0 else -sign
            origin=pose()[side]*cross
            button('Reveal · B').tap()
            page.keyboard.down('w')
            until(axis,sign,start+17.6)
            page.keyboard.up('w')
            if finale:
                page.set_viewport_size({'width':390,'height':844})
                button('Finale · T').tap()
                shot('brief')
                button('Fly · T').tap()
                button('Retry · B').tap()
                print('Failed sprint and returned',flush=True)
                button('Fly · T').tap()
                page.keyboard.down('Shift')
                until(axis,sign,start+29)
                page.keyboard.up('Shift')
                def bank(key,offset):
                    direction=1 if key=='d' else -1
                    page.keyboard.down(key)
                    until(side,cross*direction,(origin+offset)*direction)
                    page.keyboard.up(key)
                bank('a',-2)
                until(axis,sign,start+34)
                bank('d',2)
                until(axis,sign,start+39)
                bank('a',-2)
                until(axis,sign,start+47)
                bank('d',-.75)
                until(axis,sign,start+53)
                bank('a',-.9)
                until(axis,sign,start+56)
                bank('a',-.8)
                page.get_by_text('The egg is stirring',exact=True).wait_for(timeout=50000)
                if not button('Hatch · B').count():
                    page.keyboard.down('w')
                    button('Hatch · B').wait_for(timeout=5000)
                    page.keyboard.up('w')
                button('Hatch · B').tap()
                page.get_by_text('Golden sunbird earned',exact=True).wait_for()
                shot('hatch')
                button('Return · B').tap()
                break
            button('Launch · B').tap()
            if j==0:
                button('Fold').tap()
                button('Retry · B').tap()
                button('Launch · B').tap()
                until(axis,sign,start+32)
                shot('rings')
            if j==3:
                page.keyboard.down('Shift')
            if j in [1,2]:
                page.keyboard.down('a')
                until(side,-cross,-origin+2.2)
                page.keyboard.up('a')
                until(axis,sign,start+30)
                page.keyboard.down('d')
                until(side,cross,origin+2.2)
                page.keyboard.up('d')
                until(axis,sign,start+41)
                page.keyboard.down('a')
                until(side,-cross,-origin+(2.2 if j==1 else -.75))
                page.keyboard.up('a')
                if j==1:
                    until(axis,sign,start+52)
                    page.keyboard.down('d')
                    until(side,cross,origin-.85)
                    page.keyboard.up('d')
            if j==4:
                for d in (28,40,51):
                    until(axis,sign,start+d)
                    page.keyboard.down('a')
                    until(side,-cross,-origin+.3)
                    page.keyboard.up('a')
            page.get_by_text('Hidden treetop',exact=True).wait_for(timeout=30000)
            page.keyboard.up('Shift')
            print('Landed',j,pose(),flush=True)
            if not button('Inspect · B').count():
                page.keyboard.down('w')
                button('Inspect · B').wait_for(timeout=5000)
                page.keyboard.up('w')
            button('Inspect · B').tap()
            button('Return · B').wait_for()
            shot(j)
            button('Return · B').tap()
        page.reload(wait_until='domcontentloaded')
        canvas.wait_for()
        button('Pause').click()
        button('Field journal').click()
        expect(page.locator('section')).to_contain_text('Canopy flights · 5/5')
        if finale:
            button('Hide golden sunbird').tap()
            button('Show golden sunbird').tap()
            button('Keep exploring').tap()
            page.wait_for_timeout(1700)
            shot('sunbird')
            print('Restored sunbird and toggled',flush=True)
        assert not errors,errors
        print('Five discoveries saved',flush=True)
    except Exception:
        shot('failure')
        print(pose(),page.locator('body').inner_text()[:600],flush=True)
        raise
    finally:
        browser.close()
