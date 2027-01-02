// Walls with a real depth: the eye's ray is followed into the joints between stones, the dents of plaster and the gaps between
// boards, so that they shift against each other when you walk by, and the sun throws the shade of a stone's edge into its joint.
import type { Surface } from '../world/build/mesh.ts';

/** How deep a place lies under the face of the wall, in metres. `q` is counted in metres on the wall, `gx`, `gy` how fast it moves on the screen. `most`: the deepest it gets. */
const DEEP: Partial<Record<Surface, { most: number; body: string }>> = {
  // Trowelled plaster: broad waves under a coarse grain.
  plaster: { most: 0.007, body: 'return (1.-textureGrad(tPlaster,q*.8,gx*.8,gy*.8).b)*.0042+(1.-textureGrad(tPlaster,q.yx*.21+.37,gx.yx*.21,gy.yx*.21).b)*.0028;' },
  // Joints a centimetre deep between stones whose faces are rough, some more than others.
  stone: { most: 0.02, body: `
if(fieldWall > .5){ float e = fieldStone(q).x; return .019*(1.-smoothstep(.0,.034,e)); }
const float RH = .25; float row = floor(q.y/RH), fy = q.y-row*RH, x = q.x+rnd(vec2(row,3.))*9., i = floor(x/.46);
if(x<joint(i,row)) i -= 1.; else if(x>joint(i+1.,row)) i += 1.;
float l = joint(i,row), r = joint(i+1.,row), h1 = rnd(vec2(i,row)+.5), h2 = rnd(vec2(row,i)+7.7), e = min(min(x-l,r-x),min(fy,RH-fy));
vec2 k = vec2(h1>.5?.9:-.9,.9); float f = textureGrad(tStone,q*k+vec2(h1*7.,h2*5.),gx*k,gy*k).b;
return mix(.018,(1.-f)*mix(.004,.013,step(.5,h2)),smoothstep(.002,.014,e+(f-.5)*.006));` },
  brick: { most: 0.01, body: 'float row = floor(q.y/.07), bx = fract(q.x/.22+mod(row,2.)*.5)*.22, y = q.y-row*.07; return mix(.009,(1.-textureGrad(tPlaster,q*2.1,gx*2.1,gy*2.1).b)*.003,smoothstep(.003,.009,min(min(bx,.22-bx),min(y,.07-y))));' },
  wood: { most: 0.009, body: 'float y = fract(q.y/.12)*.12; return .008*(1.-smoothstep(.002,.009,min(y,.12-y)));' },
  // Laths that lap over each other.
  shutter: { most: 0.01, body: 'return .009*(1.-fract(q.y/.045));' },
};

/** Declarations for a surface; empty when it has no depth. */
export const depthHead = (name: Surface) => { const d = DEEP[name]; return d ? `\nfloat deepAt(vec2 q, vec2 gx, vec2 gy){ ${d.body} }\n` : ''; };

/** Moves `q` to where the ray really meets the wall, and works out how much sun gets there. After PLACE, before the colours. */
export const depthBody = (name: Surface, steps: number) => {
  const d = DEEP[name]; if (!d) return '';
  return /* glsl */ `
{ float nr = 1.-smoothstep(${(d.most * 0.35).toFixed(5)},${(d.most * 0.9).toFixed(5)},px), most = ${d.most.toFixed(4)}*nr; vec3 e = normalize(vPlace-cameraPosition); float into = -dot(e,N);
if(nr > .01 && into > .02 && tp < .5){
  vec2 gx = dFdx(q), gy = dFdy(q), run = vec2(dot(e,bumpA),dot(e,bumpB))/max(into,.22)*most; float was = 0., k = 0., gap = 0.;
  for(int i = 0; i <= ${steps}; i++){ k = float(i)/${steps}.; float g = deepAt(q+run*k,gx,gy)*nr-k*most; if(g <= 0.){ k -= (1./${steps}.)*(i == 0 ? 0. : -g/max(gap-g,1e-6)); break; } gap = g; }
  q += run*clamp(k,0.,1.); was = deepAt(q,gx,gy)*nr;
  #if NUM_DIR_LIGHTS > 0
  vec3 s = directionalLights[0].direction*mat3(viewMatrix); float out1 = dot(s,N);
  if(out1 > .0){ vec2 to = vec2(dot(s,bumpA),dot(s,bumpB))/max(out1,.18); float shut = 0.;
    for(int i = 1; i <= 5; i++){ float up = was*float(i)/5.; shut = max(shut,(was-up-deepAt(q+to*up,gx,gy)*nr)*(1.15-float(i)*.15)); }
    carved = 1.-smoothstep(.0002,.0022,shut)*.9; }
  #endif
} }`;
};
