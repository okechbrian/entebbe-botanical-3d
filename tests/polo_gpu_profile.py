"""Opt-in GPU profiling in Chrome. Run against a local build on the given port."""
from playwright.sync_api import sync_playwright
from statistics import median
import sys

instrument = """
const request=GPUAdapter.prototype.requestDevice;
GPUAdapter.prototype.requestDevice=async function(opts={}){
 const supported=this.features.has('timestamp-query');
 const device=await request.call(this,supported?{...opts,requiredFeatures:['timestamp-query']}:opts);
 const limit=512;
 const set=supported && device.createQuerySet({type:'timestamp',count:limit});
 const begin=GPUCommandEncoder.prototype.beginRenderPass;
 let passes=[],active=false;
 GPUCommandEncoder.prototype.beginRenderPass=function(desc){
   if(!active || passes.length>=limit/2)return begin.call(this,desc);
   const i=2*passes.length;
   const pass=begin.call(this,supported?{...desc,timestampWrites:{querySet:set,beginningOfPassWriteIndex:i,endOfPassWriteIndex:i+1}}:desc);
   const counts={calls:0,triangles:0,format:desc.colorAttachments[0].resolveTarget?'MSAA':'single'};
   passes.push(counts);
   for(const name of ['draw','drawIndexed']){
     const draw=pass[name].bind(pass);
     pass[name]=function(...args){counts.calls++;counts.triangles+=args[0]*(args[1]??1)/3;draw(...args)};
   }
   return pass;
 };
 window.profile=async()=>{
   passes=[];active=true;
   for(let i=0;i<60;i++)await new Promise(requestAnimationFrame);
   active=false;
   if(!supported)return passes;
   const size=passes.length*16;
   const resolve=device.createBuffer({size,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC});
   const read=device.createBuffer({size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
   const encoder=device.createCommandEncoder();
   encoder.resolveQuerySet(set,0,passes.length*2,resolve,0);
   encoder.copyBufferToBuffer(resolve,0,read,0,size);
   device.queue.submit([encoder.finish()]);
   await read.mapAsync(GPUMapMode.READ);
   const stamps=new BigUint64Array(read.getMappedRange());
   passes.forEach((p,i)=>p.ms=Number(stamps[2*i+1]-stamps[2*i])/1e6);
   read.unmap();read.destroy();resolve.destroy();
   return passes;
 };
 return device;
};
"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    page=browser.new_page(viewport={'width':1024,'height':640},device_scale_factor=1)
    page.add_init_script(instrument)
    page.on('pageerror',lambda e: print(e,flush=True))
    page.goto('http://127.0.0.1:'+sys.argv[1]+'/rally/showroom?renderer=webgpu',wait_until='domcontentloaded')
    page.locator('main[data-renderer="webgpu"]').wait_for(timeout=75000)
    page.get_by_role('button',name='Auto rotate').click()
    page.wait_for_timeout(1200)
    passes=page.evaluate('window.profile()')
    assert passes
    for p in passes:
        p['format']+=' scene' if p['calls']>1 else ' output'
    for stage in sorted(set(p['format'] for p in passes)):
        rows=[p for p in passes if p['format']==stage]
        times=[p['ms'] for p in rows if 'ms' in p]
        print(stage,len(rows), 'calls',median(p['calls'] for p in rows),
              'triangles',median(p['triangles'] for p in rows),
              'GPU ms',median(times) if times else 'timestamps unavailable',flush=True)
    browser.close()
