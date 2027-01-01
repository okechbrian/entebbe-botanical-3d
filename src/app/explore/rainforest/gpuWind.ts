import * as T from 'three';
import { Node, type NodeBuilder, IndirectStorageBufferAttribute, StorageBufferAttribute, StorageInstancedBufferAttribute } from 'three/webgpu';
import { If, nodeObject, atomicStore, storage, vec4, normalLocal, materialColor } from 'three/tsl';
import { bounds, visibilityCache, distantGrass, ribDistance } from './detail';
import { cell, conditions } from './trail';
import { MeshLambertNodeMaterial, type WebGPURenderer } from 'three/webgpu';
import { Fn, instanceIndex, attribute, float, instancedArray, positionLocal, uniform, vec3, uint } from 'three/tsl';
import type { MeshLambertMaterialParameters } from 'three';
import {grid} from './trail';

// Three r175's atomicAdd helper emits both a standalone increment and an
// expression when its result is consumed. Reserve exactly one slot in WGSL.
class ReserveSlot extends Node {
  constructor(private counter:Node){super('uint');}
  generate(builder:NodeBuilder):string{
    return 'atomicAdd(&'+this.counter.build(builder,'uint')+', 1u)';
  }
}

// Compute each gust once, then read it from all vegetation vertex shaders.
// Wind is analytical in time, so pause, seek and backend changes are repeatable.
export function gpuWind(renderer:WebGPURenderer){
  const field=instancedArray(grid*grid,'float');
  const time=uniform(0);
  const strength=uniform(0);
  const update=Fn(()=>{
    const x=float(instanceIndex.mod(grid)), z=float(instanceIndex.div(uint(grid)));
    const phase=x.mul(.39).add(z.mul(.23));
    const wave=phase.sub(time.mul(1.7)).sin().mul(.67)
      .add(x.mul(.57).sub(z.mul(.31)).add(time.mul(2.6)).sin().mul(.33));
    field.element(instanceIndex).assign(wave.mul(strength));
  })().compute(grid*grid);
  const visibility=visibilityCache();
  const planes=Array.from({length:6},()=>uniform(new T.Vector4()));
  const frustum=new T.Frustum(), clip=new T.Matrix4();
  const eye=uniform(new T.Vector3());
  const resets:typeof update[]=[], passes:typeof update[]=[];
  const casters=new Set<T.Object3D>();
  // ShadowNode installs its own render function in the light pass. Only the
  // camera pass skips the original, unculled tree batches.
  renderer.setRenderObjectFunction((object,...args)=>{
    if(!casters.has(object))renderer.renderObject(object,...args);
  });
  return {
    compact(group:T.Group,source:T.InstancedMesh,options:MeshLambertMaterialParameters,
      plants:number[][],grass:boolean){
      const count=plants.length;
      if(!count)return;
      const {sphere,margin}=bounds(source.geometry,Math.max(...conditions.map(c=>c.wind)));
      // Three vec4 records per source instance: bounds, origin/cell, rotation/scale/light.
      const records=new Float32Array(count*12);
      const matrix=new T.Matrix4();
      plants.forEach(([x,y,z,a,w,h,l],i)=>{
        source.getMatrixAt(i,matrix);
        const b=sphere.clone().applyMatrix4(matrix);
        records.set([b.center.x,b.center.y,b.center.z,b.radius+margin,
          x,y,z,cell(x,z),Math.cos(a)*w,Math.sin(a)*w,h,l],12*i);
      });
      const input=storage(new StorageBufferAttribute(records,4),'vec4',count*3).toReadOnly();
      if(source.castShadow){
        casters.add(source);
        group.add(source);
      }else source.dispose();

      function drawList(geometry:T.BufferGeometry,far:boolean){
        const indirect=new IndirectStorageBufferAttribute(new Uint32Array([geometry.index!.count,0,0,0,0]),1);
        geometry.setIndirect(indirect);
        const command=storage(indirect,'uint',5).toAtomic();
        const offsets=new StorageInstancedBufferAttribute(count,4);
        const transforms=new StorageInstancedBufferAttribute(count,4);
        const positions=storage(offsets,'vec4',count);
        const shapes=storage(transforms,'vec4',count);
        geometry.setAttribute('originWind',offsets);
        geometry.setAttribute('shapeLight',transforms);
        // Reset in a separate dispatch: workgroups have no global barrier.
        resets.push(Fn(()=>{atomicStore(command.element(1),uint(0));})().compute(1,[1]));
        passes.push(Fn(()=>{
          If(instanceIndex.lessThan(uint(count)),()=>{
            const base=instanceIndex.mul(uint(3));
            const b=input.element(base);
            const center=vec4(b.xyz,1);
            const distance=b.xyz.sub(eye).length();
            const threshold=b.w.add(visibility.step).add(distance.mul(visibility.turn)).negate();
            const visible=planes[0].dot(center).greaterThanEqual(threshold).toVar();
            for(const plane of planes.slice(1)){
              visible.assign(visible.and(plane.dot(center).greaterThanEqual(threshold)));
            }
            if(grass){
              visible.assign(visible.and(far?distance.greaterThanEqual(ribDistance):distance.lessThan(ribDistance)));
            }
            If(visible,()=>{
              const slot=nodeObject(new ReserveSlot(command.element(1))).toVar();
              const origin=input.element(base.add(uint(1)));
              positions.element(slot).assign(origin);
              shapes.element(slot).assign(input.element(base.add(uint(2))));
            });
          });
        })().compute(count));

        const mat=new MeshLambertNodeMaterial(options);
        const origin=attribute('originWind','vec4'), shape=attribute('shapeLight','vec4');
        mat.positionNode=Fn(()=>{
          const p=positionLocal, n=normalLocal;
          const inv=shape.xy.dot(shape.xy);
          normalLocal.assign(vec3(
            n.x.mul(shape.x).add(n.z.mul(shape.y)).div(inv),n.y.div(shape.z),
            n.z.mul(shape.x).sub(n.x.mul(shape.y)).div(inv)));
          const gust=geometry.hasAttribute('bend')?field.element(uint(origin.w)).mul(attribute('bend','float')):float(0);
          return vec3(p.x.mul(shape.x).add(p.z.mul(shape.y)),p.y.mul(shape.z),
            p.z.mul(shape.x).sub(p.x.mul(shape.y))).add(origin.xyz).add(vec3(gust,0,gust.mul(.32)));
        })();
        mat.colorNode=materialColor.mul(vec4(vec3(.93,1,.83).mul(shape.w),1));
        const mesh=new T.Mesh(geometry,mat);
        mesh.frustumCulled=false;
        mesh.receiveShadow=true;
        group.add(mesh);
      }
      const geometry=source.castShadow?source.geometry.clone():source.geometry;
      if(grass)drawList(distantGrass(geometry),true);
      drawList(geometry,false);
    },
    material(options:MeshLambertMaterialParameters){
      const mat=new MeshLambertNodeMaterial(options);
      const gust=field.element(uint(attribute('gustCell','float'))).mul(attribute('bend','float'));
      mat.positionNode=positionLocal.add(vec3(gust,0,gust.mul(.32)));
      return mat;
    },
    tick(seconds:number,speed:number,camera:T.PerspectiveCamera){
      time.value=seconds;
      strength.value=speed;
      if(!visibility.refresh(camera)){
        renderer.compute(update);
        return;
      }
      camera.updateMatrixWorld();
      eye.value.copy(camera.position);
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),
        camera.coordinateSystem);
      frustum.planes.forEach(({normal,constant},i)=>planes[i].value.set(normal.x,normal.y,normal.z,constant));
      renderer.compute([update,...resets,...passes]);
    },
    dispose(){for(const pass of [update,...resets,...passes])pass.dispose();}
  };
}
