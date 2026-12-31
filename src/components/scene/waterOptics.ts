import * as T from 'three';
import { lane } from '@/lib/character/crossing';

// The opaque pass already contains the garden, swimmer and pool floor.
// Share a single copy across both optical effects. Never re-render the scene.
export function waterOptics(){
  const frame={value:null as T.FramebufferTexture|null};
  const uniforms={gardenFrame:frame,frameSize:{value:new T.Vector2()},optics:{value:0},
    waterProjection:{value:new T.Matrix4()}};
  function dispose(){frame.value?.dispose();frame.value=null;}
  const capture:T.Mesh['onBeforeRender']=(gl,scene,camera)=>{
    uniforms.optics.value=0;
    const target=gl.getRenderTarget();
    const size=uniforms.frameSize.value;
    if(target)size.set(target.width,target.height);
    else gl.getDrawingBufferSize(size);
    if(scene.overrideMaterial || gl.xr.isPresenting || target?.samples ||
       size.x*size.y>3500000 || !size.x || !size.y ||
       Math.hypot(camera.position.x-lane.x,camera.position.z-lane.z)>28)return;
    const type=target?.texture.type??T.UnsignedByteType;
    if(type!==T.UnsignedByteType && type!==T.HalfFloatType)return;
    if(!frame.value || frame.value.image.width!==size.x || frame.value.image.height!==size.y ||
        frame.value.type!==type){
      dispose();
      const tex=new T.FramebufferTexture(size.x,size.y);
      tex.type=type;
      tex.minFilter=tex.magFilter=T.LinearFilter;
      frame.value=tex;
    }
    gl.copyFramebufferToTexture(frame.value);
    uniforms.waterProjection.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    uniforms.optics.value=1;
  };
  return {uniforms,capture,dispose};
}

export const opticalInputs=`
  uniform sampler2D gardenFrame;
  uniform vec2 frameSize;
  uniform float optics;
  uniform mat4 waterProjection;
`;

// Composite in the framebuffer's colour space, after Three's tone mapping.
// Trace a short reflected ray and fade to the environment near screen edges.
export const opticalMix=`
  if(optics>.5){
    vec2 screen=gl_FragCoord.xy/frameSize;
    vec2 bend=(mat3(viewMatrix)*vec3(gradient.x,0.,gradient.y)).xy;
    bend.y+=gradient.y*.46;
    float facing=clamp(dot(eyeDir,surfaceNormal),0.,1.);
    float fresnel=.025+.975*pow(1.-facing,5.);
    vec2 offset=bend*vec2(frameSize.y/frameSize.x,1.)*.061;
    vec3 through=texture2D(gardenFrame,clamp(screen+offset,.002,.998)).rgb;
    vec3 ray=reflect(-eyeDir,surfaceNormal);
    vec4 clip=waterProjection*vec4(waterPos+ray*5.,1.);
    vec2 uv=.5+.5*clip.xy/max(.001,clip.w);
    vec2 border=min(uv,1.-uv);
    float valid=smoothstep(0.,.1,min(border.x,border.y))*step(.01,clip.w);
    vec3 mirrored=texture2D(gardenFrame,clamp(uv,.002,.998)).rgb;
    vec3 base=gl_FragColor.rgb;
    float foam=smoothstep(.025,.095,crest);
    vec3 transmission=mix(through*vec3(.76,.94,.97),base,gl_FrontFacing?.34:.53);
    vec3 reflection=mix(base,mirrored,valid*.79);
    float amount=gl_FrontFacing?.16+.72*fresnel:.18+.72*(1.-smoothstep(.61,.73,facing));
    gl_FragColor=vec4(mix(mix(transmission,reflection,amount),base,foam),1.);
  }
`;
