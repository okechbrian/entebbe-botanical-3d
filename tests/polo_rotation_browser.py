"""Check sustained turntable pacing on a running local production build."""
from playwright.sync_api import sync_playwright
from statistics import mean, quantiles
from pathlib import Path
import sys
import ctypes

def cpu_times():
    if sys.platform!='win32':
        return None
    idle,kernel,user=(ctypes.c_ulonglong() for _ in range(3))
    if ctypes.windll.kernel32.GetSystemTimes(ctypes.byref(idle),ctypes.byref(kernel),ctypes.byref(user)):
        return idle.value,kernel.value+user.value
    return None

import json

base = 'http://127.0.0.1:' + sys.argv[1]
out = Path('.data/polo-gpu')
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width':1024,'height':640}, device_scale_factor=1)
    page.set_default_timeout(80000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    for backend in sys.argv[2:] or ['webgpu','webgl']:
        page.goto(base+'/rally/showroom?renderer='+backend,wait_until='domcontentloaded')
        page.locator('main[data-renderer="'+backend+'"]').wait_for()
        page.get_by_role('button',name='Auto rotate').click()
        # OrbitControls 1.25 makes a full revolution in 48 simulated seconds.
        # Match the studio clock's 50 ms cap so slow frames extend the run.
        begin = cpu_times()
        frames = page.evaluate("""async()=>{
          let prev=await new Promise(requestAnimationFrame);
          const samples=[];
          for(let t=0;t<48000;){
            const now=await new Promise(requestAnimationFrame);
            samples.push(now-prev);
            t+=Math.min(50,now-prev);
            prev=now;
          }
          return samples;
        }""")
        end = cpu_times()
        if begin and end and end[1]>begin[1]:
            print(backend,'average system CPU load',round(100*(1-(end[0]-begin[0])/(end[1]-begin[1]))),'%',flush=True)
        assert page.locator('main').get_attribute('data-renderer')==backend
        assert not errors, errors
        (out/(backend+'-rotation.json')).write_text(json.dumps(frames))
        print(backend,len(frames),'frames, FPS',round(1000/mean(frames),1),
              'p95 ms',round(quantiles(frames,n=100,method='inclusive')[94],1),
              'frames >50ms',sum(t>50 for t in frames),flush=True)
    browser.close()
