"""Compare two local production renderers with python tests/rainforest_browser.py PORT."""
import json
import statistics
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

url = 'http://127.0.0.1:' + str(int(sys.argv[1])) + '/explore/rainforest'
out = Path('.data/rainforest')
out.mkdir(parents=True, exist_ok=True)
errors = []
results = {}
modes = ['Morning', 'Mist', 'Rain', 'Dusk']


def click(name):
    page.get_by_role('button', name=name, exact=True).click()


def ready(renderer):
    page.locator(f'main[data-renderer="{renderer}"]').wait_for(timeout=55000)


def opened(renderer):
    page.goto(url + '?renderer=' + renderer, wait_until='domcontentloaded')
    ready(renderer)
    page.wait_for_timeout(1200)


def sample(renderer, mode):
    click(mode)
    click('Reset view')
    page.wait_for_timeout(450)
    click('Walk trail')
    data = page.evaluate("""async () => {
        const next = () => new Promise(requestAnimationFrame);
        let last = await next();
        const times = [], before = window.dispatches, shadows = window.shadows;
        while (document.querySelector('[aria-label="Pause walk"]')) {
            const now = await next();
            if (now - last > 0) times.push(now-last);
            last = now;
            if (times.length > 8000 || now > 180000) throw Error('walk timed out');
        }
        return {times, shadows:window.shadows-shadows, dispatches: window.dispatches-before};
    }""")
    ready(renderer)
    assert float(page.get_by_role('slider').input_value()) == 1
    times = data['times']
    assert len(times) > 10
    if renderer == 'webgpu':
        assert len(times) < data['dispatches'] < len(times)*10
        assert 0 < data['shadows'] < len(times)
    result = dict(fps=round(1000/statistics.mean(times), 1),
                  p95_ms=round(statistics.quantiles(times, n=100)[94], 1),
                  seconds=round(sum(times)/1000, 2), frames=len(times), compute=data['dispatches'],
                  shadow_passes=data['shadows'],
                  slow_percent=round(100*sum(ms > 1000/45 for ms in times)/len(times),1))
    results[renderer + '-' + mode] = result
    print(renderer, mode, result, flush=True)
    (out/'metrics.json').write_text(json.dumps(results, indent=2))


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', headless=True)
    page = browser.new_page(viewport=dict(width=1024, height=640), device_scale_factor=1)
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(url.split('/explore')[0]+'/') else r.abort())
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: print(m.text[:250], flush=True) if 'AudioContext' not in m.text and m.type in ['warning','error'] else None)
    page.add_init_script("""window.dispatches=0;window.shadows=0;
    if (window.GPUAdapter) {
        const request = GPUAdapter.prototype.requestDevice;
        GPUAdapter.prototype.requestDevice = async function(...args) {
            window.adapter = [this.info.vendor, this.info.architecture, this.info.isFallbackAdapter];
            const device = await request.apply(this,args);
            window.trailDevice = device;
            window.commands = new Set();
            window.readLists = async () => {
                await device.queue.onSubmittedWorkDone();
                const read = device.createBuffer({size:20*commands.size,
                    usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
                const encoder=device.createCommandEncoder();
                let i=0;
                for(const buffer of commands) encoder.copyBufferToBuffer(buffer,0,read,20*i++,20);
                device.queue.submit([encoder.finish()]);
                await read.mapAsync(GPUMapMode.READ);
                const values=Array.from(new Uint32Array(read.getMappedRange()));
                read.unmap();
                read.destroy();
                return Array.from(commands,(_,j)=>values.slice(5*j,5*j+2));
            };
            return device;
        };
        const indexed=GPURenderPassEncoder.prototype.drawIndexed;
        GPURenderPassEncoder.prototype.drawIndexed=function(...args){
            if(args[0]===1890 && args[1]===171) window.shadows++;
            return indexed.apply(this,args);
        };
        const draw=GPURenderPassEncoder.prototype.drawIndexedIndirect;
        GPURenderPassEncoder.prototype.drawIndexedIndirect=function(buffer,offset){
            commands.add(buffer);
            return draw.call(this,buffer,offset);
        };
        const dispatch = GPUComputePassEncoder.prototype.dispatchWorkgroups;
        GPUComputePassEncoder.prototype.dispatchWorkgroups = function(...args) {
            window.dispatches++;
            return dispatch.apply(this,args);
        };
    }""")
    for renderer in ['webgpu','webgl']:
        opened(renderer)
        adapter = page.evaluate("""() => {
            if (window.adapter) return window.adapter;
            const gl=document.querySelector('canvas').getContext('webgl2');
            return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
        }""")
        print(browser.version, renderer, adapter, flush=True)
        results[renderer] = adapter
        page.get_by_role('slider').fill('0.13')
        for mode in modes:
            click(mode)
            page.mouse.move(0,0)
            page.wait_for_timeout(550)
            page.screenshot(path=out/f'{renderer}-{mode}.png')
        if renderer == 'webgpu':
            lists = page.evaluate('readLists()')
            results['draws'] = lists
            print('Index and visible instance counts', lists, flush=True)
            assert len(lists) == 7 and all(count > 0 for _, count in lists)
            # At this fixed view ~45% of the 171 trunks intersect the frustum.
            # Counting twice silently leaves holes in compacted buffers.
            assert 60 < dict(lists)[1890] < 105
            assert sum(n for size,n in lists if size in (120,240)) <= 940
            page.locator('canvas').press('ArrowRight')
            page.wait_for_timeout(350)
            assert page.evaluate('readLists()') != lists
            page.locator('canvas').press('ArrowLeft')
            page.locator('canvas').blur()
            page.wait_for_timeout(350)
            assert page.evaluate('readLists()') == lists
        click('Morning')
        page.set_viewport_size(dict(width=390,height=844))
        page.wait_for_timeout(450)
        page.screenshot(path=out/f'{renderer}-phone.png')
        click('Walk trail')
        page.wait_for_timeout(700)
        click('Pause walk')
        page.wait_for_timeout(400)
        paused = page.evaluate('[window.dispatches,document.querySelector("input").value]')
        page.wait_for_timeout(350)
        assert paused == page.evaluate('[window.dispatches,document.querySelector("input").value]')
        assert float(paused[1]) > .13
        page.set_viewport_size(dict(width=1024,height=640))
        if renderer == 'webgpu':
            page.evaluate('window.trailDevice.destroy()')
            ready('webgl')
            assert float(page.get_by_role('slider').input_value()) == float(paused[1])
            click('WebGPU')
            ready('webgpu')
        print(renderer, 'controls OK', flush=True)
    for mode in ['Morning','Rain']:
        for renderer in (['webgpu','webgl'] if mode == 'Morning' else ['webgl','webgpu']):
            opened(renderer)
            sample(renderer, mode)
    page.add_init_script("Object.defineProperty(navigator,'gpu',{value:undefined})")
    page.goto(url+'?renderer=webgpu')
    ready('webgl')
    assert page.get_by_text('WebGPU unavailable. Using WebGL.').is_visible()
    assert not errors, errors
    print('Fallback OK')
    browser.close()
