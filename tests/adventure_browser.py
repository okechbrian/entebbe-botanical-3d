"""Run with Python Playwright and local Chrome against next start on 3051."""
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url = 'http://127.0.0.1:' + str(int(sys.argv[1]) if len(sys.argv)>1 else 3051)
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 900, 'height': 600}, has_touch=True)
    page.set_default_timeout(180000)
    # Tap the game master bus in the test page only. No microphone or system audio.
    page.add_init_script("""
        const connect = AudioNode.prototype.connect;
        AudioNode.prototype.connect = function(dest, ...args) {
            if (dest === this.context.destination && this instanceof GainNode) {
                window.meter = this.context.createAnalyser();
                window.meter.fftSize = 2048;
                connect.call(this, window.meter);
            }
            return connect.call(this, dest, ...args);
        };
        window.level = () => {
            if (!window.meter || meter.context.state !== 'running') return -1;
            const samples = new Float32Array(meter.fftSize);
            meter.getFloatTimeDomainData(samples);
            return Math.max(...samples.map(Math.abs));
        };
    """)
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(url+'/') else r.abort())
    page.on('pageerror', lambda err: print(str(err),flush=True))
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('console',lambda m: errors.append(m.text[:700]) if 'Shader Error' in m.text or 'VALIDATE_STATUS false' in m.text else None)
    page.on('console',lambda msg: print(msg.location.get('url'), msg.text[:250],flush=True) if msg.type=='error' else None)
    page.goto(url,wait_until='domcontentloaded')
    page.get_by_role('link', name='Story',exact=True).click()
    page.locator('canvas[data-pose]').wait_for()
    page.locator('canvas[data-ranger="bundled"]').wait_for(timeout=180000)
    def pose():
        return list(map(float,page.locator('canvas').first.get_attribute('data-pose').split(',')))
    def wait_pose(condition):
        page.wait_for_function("() => { const [x,y,z,yaw,facing,reach]=document.querySelector('canvas[data-pose]').dataset.pose.split(',').map(Number); return "+condition+"; }")
    def button(name):
        return page.get_by_role('button',name=name,exact=True)
    print('Spawn',pose(),flush=True)
    if '--sound' in sys.argv:
        def level(condition):
            page.wait_for_function('() => window.level() >= 0 && window.level() '+condition,timeout=18000)
        page.keyboard.press('r')
        level('> .00005')
        button('Pause').click()
        level('< .000001')
        page.get_by_label('Garden sounds and footsteps').uncheck()
        button('Resume').click()
        page.wait_for_timeout(450)
        level('< .000001')
        button('Pause').click()
        page.get_by_label('Garden sounds and footsteps').check()
        button('Resume').click()
        level('> .00005')
        print('Web Audio signal, pause, mute and resume passed',flush=True)
    page.screenshot(path=Path(tempfile.gettempdir())/'botanical-circuit-review.png')
    for _ in range(2):
        page.mouse.move(105,220)
        page.mouse.down()
        page.mouse.move(795,220,steps=4)
        page.mouse.up()
    wait_pose('yaw>6.28')
    assert pose()[4]==3.14
    page.keyboard.press('r')
    wait_pose('yaw===0')
    page.keyboard.down('w')
    wait_pose('z<4.63')
    page.keyboard.press('Space')
    wait_pose('z<-2.37')
    page.keyboard.press('c')
    wait_pose('z<-4')
    page.keyboard.press('c')
    button('Climb · E').wait_for()
    page.keyboard.up('w')
    page.keyboard.press('e')
    wait_pose('y===2 && z<-10.8')
    page.keyboard.down('w')
    wait_pose('z<-15 && y===2')
    page.keyboard.up('w')
    page.screenshot(path=Path(tempfile.gettempdir())/'botanical-log-balance.png')
    page.keyboard.down('w')
    wait_pose('z<-20.2')
    page.keyboard.up('w')
    print('Desktop crossing complete',pose(),flush=True)
    page.keyboard.press('f')
    page.get_by_text('In frame',exact=True).wait_for(timeout=20000)
    page.screenshot(path=Path(tempfile.gettempdir())/'white-flash-frame.png')
    page.keyboard.press('Space')
    button('Field journal').wait_for()
    # No journal modal or page change on capture. Continue past the old north wall.
    page.keyboard.down('w')
    wait_pose('z < -33')
    page.keyboard.up('w')
    print('Walked out after capture',pose(),flush=True)
    button('Field journal').click()
    button('Keep exploring').wait_for()
    assert page.locator('figure img').first.evaluate('img => img.naturalWidth') == 400
    if '--fieldbook' in sys.argv:
        from fieldbook_browser import recover_pages
        button('Keep exploring').click()
        recover_pages(page)
    page.reload(wait_until='domcontentloaded')
    page.locator('canvas[data-pose]').wait_for()
    button('Pause').click()
    button('Field journal').click()
    if '--fieldbook' in sys.argv:
        expect(page.locator('.entry')).to_have_count(5)
        expect(page.get_by_text('FIELD JOURNAL · 5 / 5 PAGES')).to_be_visible()
    expect(page.get_by_text('Shortcut',exact=True)).to_be_visible()
    button('Return to the fork').click()
    wait_pose('z===-9')
    def walk(key,condition):
        page.keyboard.down(key)
        wait_pose(condition)
        page.keyboard.up(key)
    page.keyboard.down('q')
    walk('a','x<-5.65')
    walk('w','z<-14.8')
    walk('a','x<-8.7')
    # Leave steering room beside the trunk at (-5, -21), including braking.
    walk('d','x>-7.05')
    walk('w','z<-24')
    walk('d','x>-.35')
    page.keyboard.up('q')
    button('Camera · F').wait_for(timeout=12000)
    button('Camera · F').click()
    # Look up at the animal from the lower trail.
    page.mouse.move(450,400)
    page.mouse.down()
    page.mouse.move(450,295,steps=6)
    page.mouse.up()
    page.get_by_text('In frame',exact=True).wait_for(timeout=15000)
    button('Photo').click()
    button('Field journal').click()
    expect(page.locator('figure img')).to_have_count(2)
    print('Both trails photographed',flush=True)
    button('Keep exploring').click()
    print('Saved photo verified after reload',flush=True)
    page.keyboard.press('Escape')
    button('Resume').wait_for()
    before=pose()
    page.keyboard.press('Space')
    page.wait_for_timeout(400)
    assert before==pose()
    button('Reset circuit').click()
    wait_pose('z===10')
    page.set_viewport_size({'width':390,'height':844})
    session=page.context.new_cdp_session(page)
    def touch(kind,points):
        session.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[{'id':i,'x':x,'y':y} for i,x,y in points]})
    box=page.locator('.stick').bounding_box()
    x,y=box['x']+58,box['y']+58
    touch('touchStart',[(1,x,y)])
    touch('touchMove',[(1,x,y-34)])
    touch('touchStart',[(1,x,y-34),(2,155,400)])
    touch('touchMove',[(1,x,y-34),(2,285,400)])
    wait_pose('yaw>.6 && z<9.8')
    touch('touchEnd',[])
    # Observe before tapping, since Chrome can finish a short jump before tap() returns.
    page.evaluate("""() => {
        const canvas=document.querySelector('canvas[data-pose]');
        window.peak=0;
        new MutationObserver(()=>{
            window.peak=Math.max(window.peak,Number(canvas.dataset.pose.split(',')[1]));
        }).observe(canvas,{attributes:true,attributeFilter:['data-pose']});
    }""")
    button('Jump').tap()
    page.wait_for_function('window.peak > .25',timeout=15000)
    button('Pause').tap()
    button('Resume').wait_for()
    print('Touch move, orbit, jump and pause passed',pose(),flush=True)
    assert not errors, errors
    browser.close()
