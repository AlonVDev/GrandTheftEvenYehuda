// How light becomes screen colour, the same on every device: White City's curve. Shade opens the way it does for an eye,
// the dark end is a straight line, the bright end bends gently, pale colours get a little richer and nothing is tinted.
import * as THREE from 'three';

const CURVE = /* glsl */ `vec3 CustomToneMapping( vec3 color ) {
  const vec3 Y = vec3(.2126,.7152,.0722);
  vec3 c = color*toneMappingExposure; float L = log2(max(dot(c,Y),1e-4));
  c *= exp2(max(0.,-1.6-L)*.07*smoothstep(-9.,-5.,L)-max(0.,L+.35)*.22);
  c = mix(c*.98, clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.), smoothstep(vec3(0.),vec3(.18),c));
  c = c*1.12/(1.+.12*c*c);
  float l = dot(c,Y), top = max(c.r,max(c.g,c.b)), s = (top-min(c.r,min(c.g,c.b)))/max(top,.001);
  c = mix(vec3(l),c,1.02+.16*(1.-s)*smoothstep(.04,.3,s));
  c.b -= max(0.,c.b-.5*(c.r+c.g))*.45*(1.-smoothstep(.24,.46,s))*(1.-smoothstep(.3,.55,l));
  return clamp(c*1.055-.022*smoothstep(vec3(0.),vec3(.16),c),0.,1.);
}`;

/** Before the first shader is made. */
export function toneCurve(renderer: THREE.WebGLRenderer, exposure: number) {
  const plain = 'vec3 CustomToneMapping( vec3 color ) { return color; }', chunk = THREE.ShaderChunk as { tonemapping_pars_fragment: string };
  if (!chunk.tonemapping_pars_fragment.includes(plain) && !chunk.tonemapping_pars_fragment.includes(CURVE)) throw new Error('three has another tone mapping chunk');
  chunk.tonemapping_pars_fragment = chunk.tonemapping_pars_fragment.replace(plain, CURVE);
  renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = exposure;
}
