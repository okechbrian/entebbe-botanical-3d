"""Benchmark a local production build. Run with python tests/polo_renderer_browser.py PORT."""
import json
import statistics
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

base = 'http://127.0.0.1:' + (sys.argv[1] if len(sys.argv) > 1 else '3000')
url = base + '/rally/showroom'
output = Path('.data/polo-gpu')
output.mkdir(parents=True, exist_ok=True)


def ready():
    page.locator('main[data-renderer]').wait_for()
    return page.locator('main').get_attribute('data-renderer')


def click(label):
    page.get_by_role('button', name=label, exact=True).click()


def sample(backend, run):
    page.goto(url + '?renderer=' + backend, wait_until='domcontentloaded')
    actual = ready()
    startup = page.evaluate('performance.now()')
    print(backend, 'active', actual, 'ready ms', round(startup), flush=True)
    assert actual == backend, 'WebGPU fallback is not a WebGPU benchmark'
    if run == 0:
        for view in ['Hero', 'Front', 'Side', 'Rear', 'Wheel', 'Lamps', 'Cabin', 'Sunset', 'Night']:
            if view == 'Sunset':
                click('Hero')
            click(view)
            page.wait_for_timeout(250)
            page.screenshot(path=output / f'{backend}-{view}.png')
        click('Studio')
    # Same 360 control, pixel ratio, lights and camera for each run.
    click('Auto rotate')
    intervals = page.evaluate("""async () => {
      const samples=[];
      let last;
      for(let i=0;i<211;i++){
        const t=await new Promise(requestAnimationFrame);
        if(i>30)samples.push(t-last);
        last=t;
      }
      return samples;
    }""")
    click('Auto rotate')
    assert ready() == backend
    stats = dict(backend=backend, startup_ms=round(startup), fps=round(1000/statistics.mean(intervals),1),
                 median_ms=round(statistics.median(intervals),1),
                 p95_ms=round(sorted(intervals)[170],1), frames=intervals)
    print({k:v for k,v in stats.items() if k!='frames'}, flush=True)
    return stats


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page(viewport=dict(width=1024, height=640), device_scale_factor=1)
    page.set_default_timeout(90000)
    page.route('**/*',lambda r: r.continue_() if r.request.url.startswith(base+'/') else r.abort())
    errors = []
    page.on('pageerror',lambda e: (errors.append(str(e)),print('Exception',e,flush=True)))
    page.on('console',lambda m: print(m.type,m.text[:350],flush=True) if m.type in ('warning','error') and 'AudioContext' not in m.text else None)
    page.add_init_script("""if(window.GPUAdapter){
      const request=GPUAdapter.prototype.requestDevice;
      GPUAdapter.prototype.requestDevice=async function(opts){
        const device=await request.call(this,opts);
        window.testDevice=device;
        device.addEventListener('uncapturederror',e=>console.error(e.error.message));
        return device;
      }
    }""")
    page.route(base+'/adapter-check',lambda route:route.fulfill(content_type='text/html',body='<body/>'))
    page.goto(base+'/adapter-check',wait_until='domcontentloaded')
    print(browser.version,page.evaluate("""async()=>{
      const a=await navigator.gpu?.requestAdapter();
      const gl=document.createElement('canvas').getContext('webgl2');
      return [a?.info?.vendor,a?.info?.architecture,a?.info?.isFallbackAdapter,
        gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)];
    }"""),flush=True)
    samples=[]
    for run in range(3):
        for api in (['webgl','webgpu'] if run%2==0 else ['webgpu','webgl']):
            samples.append(sample(api,run))
            (output/'timings.json').write_text(json.dumps(samples))
    page.set_viewport_size(dict(width=390,height=844))
    page.wait_for_timeout(400)
    page.screenshot(path=output/'mobile.png')
    click('Night')
    click('Rear')
    click('WebGL')
    page.locator('main[data-renderer="webgl"]').wait_for()
    page.locator('main[data-mood="2"] nav button[aria-pressed=true]',has_text='Rear').wait_for()
    click('WebGPU')
    page.locator('main[data-renderer="webgpu"]').wait_for()
    page.evaluate('window.testDevice.destroy()')
    page.locator('main[data-renderer="webgl"] .ps-fallback').wait_for()
    page.locator('main[data-mood="2"] nav button[aria-pressed=true]',has_text='Rear').wait_for()
    click('Side')
    page.add_init_script("Object.defineProperty(navigator,'gpu',{value:undefined})")
    page.goto(url+'?renderer=webgpu',wait_until='domcontentloaded')
    assert ready()=='webgl'
    page.locator('.ps-fallback').wait_for()
    click('Night')
    print('Switching, device loss and unavailable GPU fallback passed',flush=True)
    assert not errors, errors
    browser.close()
