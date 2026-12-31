"""After npm run build, run python tests/runner_mobile_browser.py from the repo root.
Render the actual RunPage with a static canvas so every fork and event is reproducible.
No server, live player data, or changes to the deployed app are needed.
"""
import json
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

bundle = """
require('esbuild').build({
  stdin: {contents: `
    import {createRoot} from 'react-dom/client'
    import RunPage from '@/app/run/page'
    import {useGardenStore} from '@/lib/store/useGardenStore'
    window.store = useGardenStore
    createRoot(document.getElementById('game')).render(<RunPage/>)
  `, resolveDir:process.cwd(), loader:'tsx'},
  outdir:'out', write:false, bundle:true, minify:true, jsx:'automatic',
  define:{'process.env':'{}','process.env.NODE_ENV':'"production"'}, loader:{'.module.css':'local-css'},
  plugins:[{name:'static-scene',setup(build) {
    build.onResolve({filter:/^next\\/dynamic$/},()=>({path:'canvas',namespace:'test'}))
    build.onLoad({filter:/.*/,namespace:'test'},()=>({loader:'jsx',resolveDir:process.cwd(),contents:
      'export default () => () => <canvas style={{width:"100%",height:"100%"}}/>'}))
  }}]
}).then(result=>process.stdout.write(JSON.stringify(result.outputFiles.map(f=>[f.path,f.text]))))
"""
assets = json.loads(subprocess.check_output(['node', '-'], input=bundle.encode()))
styles = list(Path('.next/static/css').glob('*.css'))
assert styles, 'Build the application first'
out = Path('.data/runner-mobile')
out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    def check_layout():
        problems = page.evaluate("""() => {
          const issues = [];
          const nodes = [...document.querySelectorAll('[data-runner-ui] button, [data-runner-ui] > div, [role=status]')]
            .filter(el=>el.getClientRects().length && el.offsetHeight);
          for (const [i,a] of nodes.entries()) {
            const r=a.getBoundingClientRect();
            if(r.left<0 || r.top<0 || r.right>innerWidth+.1 || r.bottom>innerHeight+.1)
              issues.push('clipped '+a.innerText);
            if(a.tagName==='BUTTON' && (r.width<44 || r.height<44 ||
                !a.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))))
              issues.push('unreachable '+a.outerHTML.slice(0,130));
            for(const b of nodes.slice(i+1)) {
              if(a.contains(b)||b.contains(a))continue;
              const t=b.getBoundingClientRect();
              if(Math.min(r.right,t.right)>Math.max(r.left,t.left) &&
                 Math.min(r.bottom,t.bottom)>Math.max(r.top,t.top))
                issues.push('overlap '+a.innerText+' / '+b.innerText);
            }
          }
          return issues;
        }""")
        assert not problems, problems

    for w,h in [(320,568),(390,844),(640,360),(844,390)]:
        page = browser.new_page(viewport={'width':w,'height':h},has_touch=True, is_mobile=True)
        page.set_default_timeout(5000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.route('**/*', lambda route: route.abort())
        page.route('http://localhost/run', lambda route: route.fulfill(content_type='text/html',body='<meta name="viewport" content="width=device-width, initial-scale=1"><div id="game"></div>'))
        page.goto('http://localhost/run')
        for css in styles:
            page.add_style_tag(path=str(css))
        for name, text in sorted(assets):
            if name.endswith('.css'):
                page.add_style_tag(content=text)
            else:
                page.add_script_tag(content=text)
        assert not errors, errors
        page.wait_for_function("window.store?.getState().runnerState === 'playing'")
        page.evaluate("""() => {
          store.getState().startRunner();
          store.setState({progress:.999,forward:true,plannedRoute:[], score:123456, distanceMeters:1234,
             seedsCollected:125, specimensCollected:3, comboMultiplier:5,comboStreak:30,
             magnetRemaining:8,shieldRemaining:10,surgeRemaining:4,
             availableTurns:['left','straight','right'].map(slot=>({slot,
               targetName:'Entebbe Botanical Gardens long destination '+slot}))});
          store.getState().pushCallout('LOG RAMP LAUNCH!');
          store.getState().pushCallout('CANOPY VINE RING!','sky');
        }""")
        fork=page.get_by_role('group',name='Junction ahead')
        expect(fork).to_be_visible()
        expect(page.get_by_text('CANOPY VINE RING!')).to_have_count(0)
        page.screenshot(path=out/f'fork-{w}.png')
        check_layout()
        # Reflow the same active junction without remounting the game.
        page.set_viewport_size({'width':h,'height':w})
        check_layout()
        page.set_viewport_size({'width':w,'height':h})
        check_layout()
        for i,slot in enumerate(['left','straight','right']):
            branch=fork.get_by_role('button').nth(i)
            branch.tap()
            expect(branch).to_have_attribute('aria-pressed','true')
            assert page.evaluate('store.getState().queuedTurn') == slot
        button('Move left').tap()
        assert page.evaluate('store.getState().lane') == -1
        button('Move right').tap()
        assert page.evaluate('store.getState().lane') == 0
        for action in ['Jump','Slide']:
            key=action.lower()+'Nonce'
            old=page.evaluate('store.getState().'+key)
            button(action).tap()
            assert page.evaluate('store.getState().'+key)==old+1
        button('Pause trail runner').tap()
        expect(button('Resume game')).to_be_visible()
        expect(fork).to_have_count(0)
        button('Resume game').tap()
        page.evaluate("store.setState({availableTurns:[]})")
        expect(page.get_by_text('CANOPY VINE RING!')).to_be_visible()
        check_layout()
        page.evaluate("store.getState().tickPowerUps(3)")
        expect(page.get_by_text('CANOPY VINE RING!')).to_have_count(0)
        check_layout()
        # A notice that expired behind the junction must not replay afterward.
        page.evaluate("""() => {
          store.getState().pushCallout('Old notice');
          store.setState({availableTurns:[{slot:'left'},{slot:'right'}]});
        }""")
        expect(fork).to_be_visible()
        page.evaluate("store.getState().tickPowerUps(3)")
        page.evaluate("store.setState({availableTurns:[]})")
        expect(fork).to_have_count(0)
        expect(page.get_by_text('Old notice')).to_have_count(0)
        # Send actual touch sequences through the browser's input pipeline.
        session=page.context.new_cdp_session(page)
        def touch(kind,x=0,y=0):
            points=[] if kind in ('End','Cancel') else [dict(x=x,y=y)]
            session.send('Input.dispatchTouchEvent',dict(type='touch'+kind,touchPoints=points))
        touch('Start',w/2,h*.66)
        touch('Cancel')
        assert page.evaluate('store.getState().lane')==0
        touch('Start',w/2,h*.66)
        touch('Move',w/2+45,h*.66)
        touch('Move',w/2-45,h*.66)
        touch('End')
        assert page.evaluate('store.getState().lane')==1
        for dx,dy,key in [(0,-52,'jumpNonce'),(0,52,'slideNonce'),(-52,0,'lane')]:
            old=page.evaluate('store.getState().'+key)
            touch('Start',w/2,h*.64)
            touch('Move',w/2+dx,h*.64+dy)
            touch('End')
            assert page.evaluate('store.getState().'+key)==old+(-1 if dx else 1)
        # A drag that started on a button is never a gameplay swipe.
        old=page.evaluate('store.getState().jumpNonce')
        rect=button('Move left').bounding_box()
        touch('Start',rect['x']+23,rect['y']+23)
        touch('Move',rect['x']+23,rect['y']-52)
        touch('End')
        assert page.evaluate('store.getState().jumpNonce')==old
        session.detach()
        page.close()
        assert not errors, errors
        print('PASS',w,h,flush=True)
    browser.close()
