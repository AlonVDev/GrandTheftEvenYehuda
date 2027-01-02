// The materials of the town. Walls, roofs and ground are laid out in metres on the surface itself, so nothing
// stretches and nothing visibly repeats: every stone block and paving brick has its own tone.
import * as THREE from 'three';
import type { Surface } from '../world/build/mesh.ts';
import { PAVING_STYLES } from '../world/build/street.ts';
import type { Assets } from './assets.ts';
import { depthBody, depthHead } from './depth.ts';
import { HOMES, lit } from './lit.ts';
import { TRACK, TRACK_HEAD } from './tracks.ts';

type Uniforms = Record<string, THREE.IUniform>;

export const COVER_CELL = 2;
/** Wider than the loaded part of the town ever is. */
export const COVER_SIZE = 1024;

// Joint colour, then the brick colours, per laying style in the order of PAVING_STYLES. `cross` styles are laid in a herringbone.
const PAVING: { cross: boolean; joint: string; bricks: string[] }[] = [
  { cross: true, joint: '#a08a78', bricks: ['#96665d', '#a07066', '#8a5e56', '#a97b71', '#7f5851'] },
  { cross: true, joint: '#93877a', bricks: ['#94675a', '#7b4f47', '#a27a69', '#8f8a84', '#79756f', '#b39a8b', '#654540'] },
  { cross: false, joint: '#b5a28f', bricks: ['#8f7065', '#987a6e', '#86685f', '#a08478', '#7d655d'] },
  { cross: false, joint: '#b59a88', bricks: ['#b0816f', '#ba8c79', '#a67866', '#c19a88'] },
  { cross: false, joint: '#8d8672', bricks: ['#aba492', '#b3ac9a', '#a09a88', '#b9b2a1', '#979181'] },
  { cross: false, joint: '#9a8d78', bricks: ['#aea088', '#b8aa91', '#a1947f', '#c2b59c', '#978b78', '#ac967c'] },
  { cross: true, joint: '#6f5a4e', bricks: ['#80544f', '#8a5d57', '#764c47', '#92645d', '#6c4743', '#9d746c'] },
  { cross: false, joint: '#6d6a66', bricks: ['#8b8783', '#93908b', '#827e7a', '#9a9691', '#7c7975', '#a09c96'] },
  { cross: false, joint: '#7d7166', bricks: ['#a39486', '#ab9c8e', '#968779', '#b5a698', '#9c8d7f', '#8f8479'] },
  { cross: false, joint: '#6e3a30', bricks: ['#a04a3c', '#a85242', '#964033', '#ae5a49', '#9a4536'] },
  { cross: false, joint: '#a89a86', bricks: ['#7f776c', '#8a8073', '#736c64', '#918272', '#7a6a62', '#80605a', '#857c70'] },
  { cross: true, joint: '#7d6d62', bricks: ['#6f5751', '#7a5f57', '#66504b', '#83695f', '#5f4c48', '#75625c'] },
  { cross: false, joint: '#57514b', bricks: ['#77716a', '#7f7871', '#706a63', '#868078', '#6a655f'] },
  { cross: false, joint: '#7a6256', bricks: ['#93695c', '#9b7163', '#8a6156', '#a07868', '#855c52'] },
];

/** The style of flat stones of any shape, and the last one with small bricks: those after it are twice as large. */
const CRAZY = PAVING_STYLES.indexOf('crazy'), SLABS = PAVING_STYLES.indexOf('umber');

const HEAD = /* glsl */ `
varying vec3 vPlace; varying vec3 vFace;
uniform sampler2D tPlaster, tStone, tWear, tColor, tBump;
vec3 bumpA, bumpB; vec2 bump = vec2(0.); float rough = 0.;
float rnd(vec2 p){ p = fract(p*vec2(.1031,.1030)+.137); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
/** Small stones: distance to the middle of the nearest one, and a number of its own. p is counted in stones. */
vec2 grit(vec2 p){ vec2 i = floor(p), f = p-i; float a = 9., n = 0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g = vec2(x,y), c = i+g; float h = rnd(c); vec2 r = g+vec2(h,rnd(c+31.7))*.8+.1-f; float d = dot(r,r); if(d < a){ a = d; n = h; } } return vec2(sqrt(a),n); }
/** A lump of earth: the slope of its side, the distance to its middle, and a number of its own. */
vec4 lump(vec2 p){ vec2 i = floor(p), f = p-i, s = vec2(0.); float a = 9., n = 0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g = vec2(x,y), c = i+g; float h = rnd(c); vec2 r = g+vec2(h,rnd(c+31.7))*.8+.1-f; float d = dot(r,r); if(d < a){ a = d; n = rnd(c+7.1); s = r; } } a = sqrt(a); return vec4(-s/max(a,.05)*a*1.6,a,n); }
float joint(float i, float r){ return i*.46+(rnd(vec2(i,r))-.5)*.25; }
/** 1 on a garden wall of field stones, whose colour has no blue (fence.ts). fieldStone: metres to the next stone, and the number of this one; fieldSide is the way out from its middle. */
float fieldWall = 0.; vec2 fieldSide;
vec4 fieldStone(vec2 q){ vec2 g = q*vec2(5.2,7.)+sin(q.yx*vec2(17.,13.))*.13, c = floor(g), a = vec2(0.), b = vec2(0.), id = c; float da = 9., db = 9.;
  for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ vec2 n = c+vec2(float(i),float(j)), p = n+vec2(rnd(n),rnd(n+31.7))*.84+.08; float l = length(p-g); if(l<da){ db = da; b = a; da = l; a = p; id = n; } else if(l<db){ db = l; b = p; } }
  fieldSide = g-a; return vec4(dot(g-(a+b)*.5,normalize(a-b))/6.,0.,id); }
/** How much of the street a wet place mirrors, for the finishing pass (post.ts): it travels in the fourth value of the picture, below zero. */
float wetMirror = 0.;
/** Rings of falling drops on standing water: a slope. p in metres. */
vec2 rings(vec2 p, float t){ vec2 s = vec2(0.); for(int k = 0; k < 2; k++){ vec2 q = p*(k == 0 ? 3.1 : 4.7)+float(k)*7.3, i = floor(q), f = fract(q)-.5; float h = rnd(i+float(k)*3.), a = fract(t*(.9+h*.5)+h), r = length(f-(vec2(h,rnd(i+9.1))-.5)*.5), w = sin((r-a*.45)*48.)*smoothstep(.07,.0,abs(r-a*.45))*(1.-a); s += (f/max(r,.01))*w; } return s; }
`;

// q: metres on the surface (along it and up it). tp: 1 on flat faces, 0 on walls.
const PLACE = /* glsl */ `
vec3 N = normalize(vFace); float tp = step(.72, abs(N.y));
vec2 tn = normalize(vec2(-N.z,N.x)+vec2(1e-5,0.));
bumpA = mix(vec3(tn.x,0.,tn.y), vec3(1.,0.,0.), tp); bumpB = mix(vec3(0.,1.,0.), vec3(0.,0.,1.), tp);
vec2 q = mix(vec2(dot(vPlace.xz,tn), vPlace.y), vPlace.xz, tp);
vec3 col = diffuseColor.rgb*vColor.rgb, paint0 = vColor.rgb; float px = max(fwidth(q.x),fwidth(q.y)); float above = vColor.a*4.;
fieldWall = vColor.b < .002 && vColor.r > .02 ? 1. : 0.;
vec3 we = texture2D(tWear, q*.16+vec2(0.,.13)).rgb; float big = texture2D(tWear, q.yx*.043+.31).r-.5;
`;
/** Close to the eye a surface has a grain that no picture is large enough for. `d` is the grain: x its height, y the tone of one piece. */
const NEAR = (scale: number, body: string) => `
#ifdef FINE
{ float nr = 1.-smoothstep(.18,.6,px*${scale.toFixed(1)}); if(nr > .01){ vec2 d = grit(q*${scale.toFixed(1)}), dx = grit((q+vec2(.0012,0.))*${scale.toFixed(1)}), dy = grit((q+vec2(0.,.0012))*${scale.toFixed(1)}); vec2 slope = vec2(dx.x-d.x,dy.x-d.x); ${body} } }
#endif
`;
/** Earth splashed up by rain and a damp line where a wall meets the ground. */
const FOOT = /* glsl */ `
{ float sp = exp(-max(above+(we.r-.5)*.5,0.)*3.2); col *= mix(vec3(1.), vec3(.82,.73,.62), sp*.7*(1.-tp)); }
`;

const BODY: Partial<Record<Surface, string>> = {
  plaster: /* glsl */ `
vec3 a = texture2D(tPlaster,q*.8).rgb; vec3 c = texture2D(tPlaster,q.yx*.21+.37).rgb;
col = mix(col, vec3(dot(col,vec3(.3,.5,.2))), .45)*.94; col *= 1.+(a.b-.5)*.53+(c.b-.5)*.32; col *= 1.+(we.r-.5)*.2+big*.22;
col *= mix(vec3(1.), vec3(.74,.71,.66), we.b*.6*(1.-tp));
bump = (a.rg-.5)*1.2+(c.rg-.5)*.62;
${NEAR(98, 'float lump = .55+.75*d.y; col *= 1.+(.07-.27*smoothstep(.12,.62,d.x))*nr*lump; bump += slope*2.5*nr*lump;')}
${FOOT}`,
  stone: /* glsl */ `
if(fieldWall > .5){
  vec3 base = vec3(vColor.rg,vColor.g*.84); vec4 st = fieldStone(q); float e = st.x, h = rnd(st.zw+.5), h2 = rnd(st.zw+7.7), near = 1.-smoothstep(.012,.06,px); vec3 f = texture2D(tStone,q*1.3+h*7.).rgb;
  float gap = 1.-smoothstep(.002,.014+px,e); col = base*mix(.66,1.34,h)*mix(vec3(1.06,.99,.9),vec3(.96,1.,1.07),h2)*(1.+(f.b-.5)*.9); col *= mix(1.,smoothstep(-.02,.05,e)*.42+.64,near); col = mix(col, base*vec3(.36,.33,.30), gap*.7);
  bump = ((f.rg-.5)*1.5-fieldSide*1.9*smoothstep(.07,.0,e)+(vec2(h,h2)-.5)*.5)*near*(1.-gap);
  col *= 1.+(we.r-.5)*.3+big*.3;
} else {
const float RH = .25; float row = floor(q.y/RH), fy = q.y-row*RH, x = q.x+rnd(vec2(row,3.))*9., i = floor(x/.46);
if(x<joint(i,row)) i -= 1.; else if(x>joint(i+1.,row)) i += 1.;
float l = joint(i,row), r = joint(i+1.,row), h1 = rnd(vec2(i,row)+.5), h2 = rnd(vec2(row,i)+7.7);
vec4 ed = vec4(x-l,r-x,fy,RH-fy); vec3 f = texture2D(tStone, q*vec2(h1>.5?.9:-.9,.9)+vec2(h1*7.,h2*5.)).rgb;
float ro = mix(.35,1.3,step(.5,h2)); float e = min(min(ed.x,ed.y),min(ed.z,ed.w))+(f.b-.5)*.006;
float jt = (1.-smoothstep(.0036-px,.0036+px,e))*min(1.,.0094/max(px,1e-4)), nk = 1.-smoothstep(.004,.02,px);
col *= mix(.88,1.08,h1)*mix(vec3(1.05,.98,.86),vec3(1.01,.995,.95),h2);
float t = (f.b-.5)*.5*ro; col *= (1.+t)*mix(vec3(1.),vec3(1.06,.97,.84),clamp(-t*2.6,0.,1.));
col *= 1.-.13*(1.-smoothstep(.003,.02,e))*nk; col = mix(col, diffuseColor.rgb*vColor.rgb*vec3(.3,.27,.22), jt*.8);
vec4 b = 1.-smoothstep(vec4(0.),vec4(.03),ed); bump = (vec2(b.y-b.x,b.w-b.z)*.7*nk+(f.rg-.5)*1.2*ro)*(1.-jt); rough = -(f.b-.5)*.2;
${NEAR(210, 'col *= 1.+((d.y-.5)*.22-.10*smoothstep(.3,.7,d.x))*nr*(1.-jt); bump += slope*1.5*nr*(1.-jt);')}
col *= 1.+(we.r-.5)*.22+big*.2;
}
${FOOT}`,
  paint: /* glsl */ `
vec3 a = texture2D(tPlaster, q*1.25+vPlace.y*.37).rgb; col *= 1.+(a.b-.5)*.36+(we.r-.5)*.26+big*.12; col *= 1.-we.b*.2*(1.-tp); bump = (a.rg-.5)*.8;
// Painted kerbs lose their colour where tyres and shoes rub them, and grey dust settles in.
float kerb = step(paint0.g*1.9,paint0.r), chip = smoothstep(.56,.74,texture2D(tWear,q*1.9+.1).r*.6+texture2D(tWear,q*.7).r*.4+(a.b-.5)*.3);
col = mix(col, vec3(.40,.38,.35), clamp(kerb*(.3+chip*.58)+tp*chip*.28,0.,1.));`,
  roof: /* glsl */ `
bumpB = normalize(cross(vec3(bumpA.x,0.,bumpA.z),N)); if(bumpB.y<0.) bumpB = -bumpB;
bumpA = vec3(tn.x,0.,tn.y); vec2 u = N.y > .995 ? vPlace.xz*.4 : vec2(dot(vPlace.xz,tn), vPlace.y/max(sqrt(1.-N.y*N.y),.2))*.4;
vec3 g = texture2D(tColor,u).rgb; vec3 n1 = texture2D(tBump,u).rgb; 
// The picture gives the pattern, the house its colour: red, beige or slate, as the aerial has it.
col *= mix(vec3(dot(g,vec3(1.435))), g/vec3(.475,.157,.065), .25)*(1.+(we.r-.5)*.5+big*.5)*.8; bump = (n1.xy-.5)*2.4;`,
  wood: /* glsl */ `
float board = floor(q.y/.12); vec3 g = texture2D(tColor, vec2(q.x*.5+rnd(vec2(board,2.))*7., q.y)).rgb; float jy = fract(q.y/.12);
col *= g/vec3(.17,.079,.04)*mix(.85,1.1,rnd(vec2(board,5.)))*.8; col *= 1.-.55*smoothstep(.08,.02,jy); bump = vec2(0., (smoothstep(.0,.1,jy)-1.)*.8);`,
  shutter: /* glsl */ `
float s = fract(q.y/.045); col *= mix(.72,1.03,smoothstep(.0,.35,s))*(1.+(we.r-.5)*.2); bump = vec2(0.,(.5-s)*.9*(1.-smoothstep(.01,.04,px)));`,
  hedge: /* glsl */ `
vec3 l1 = texture2D(tColor,q*1.1).rgb; vec3 l2 = texture2D(tColor,q.yx*.47+.3).rgb; float lf = dot(l1,vec3(.4,.5,.1))*4.5, lg = dot(l2,vec3(.4,.5,.1))*4.;
col *= mix(.35,1.5,clamp(lf*.6+lg*.4,0.,1.2))*(1.+big*.5); bump = (texture2D(tBump,q*1.1).rg-.5)*2.6;`,
  // Bricks of 21 x 6 cm in a running bond, each with its own tone.
  brick: /* glsl */ `
float row = floor(q.y/.07), bx = q.x/.22+mod(row,2.)*.5, i = floor(bx), h = rnd(vec2(i,row)); vec2 f = vec2(fract(bx)*.22, q.y-row*.07); vec3 a = texture2D(tPlaster,q*2.1+h*3.).rgb;
float e = min(min(f.x,.22-f.x),min(f.y,.07-f.y)), jt = (1.-smoothstep(.005-px,.005+px,e))*min(1.,.012/max(px,1e-4));
col *= mix(vec3(.30,.125,.07),vec3(.42,.20,.115),h)*(1.+(a.b-.5)*.6+(we.r-.5)*.25+big*.2); col = mix(col, paint0*vec3(.42,.36,.29), jt*.8);
bump = (a.rg-.5)*.6;`,
  asphalt: /* glsl */ `
q = vPlace.xz; vec2 u = q*.3333, u2 = mat2(.8,-.6,.6,.8)*u*.83+vec2(.37,.71); float bl = smoothstep(.38,.62,texture2D(tWear,q*.037).r);
vec3 g = mix(texture2D(tColor,u).rgb, texture2D(tColor,u2).rgb, bl); vec3 n1 = texture2D(tBump,u).rgb;
// Driven smooth: little is left of the stones, and where it was laid anew or oil has dripped it is darker, with soft edges.
col = mix(vec3(.083,.079,.071), g, .3)*vec3(1.38,1.52,1.72)*(1.+(we.r-.5)*.06+big*.2); col *= 1.-.14*smoothstep(.5,.72,texture2D(tWear,q*.071+.4).r); rough = -.1*smoothstep(.6,.8,we.r);
bump = (n1.xy-.5)*.75;
${NEAR(105, 'float st = smoothstep(.62,.2,d.x); col *= mix(1.,mix(.80,1.22,d.y)*mix(.78,1.05,st),nr*.8); col = mix(col,vec3(.30,.28,.25),step(.95,d.y)*st*nr*.35); bump += slope*1.3*nr; rough += (.5-d.y)*.16*nr;')}`,
  mark: /* glsl */ `
float worn = smoothstep(.36,.66,texture2D(tWear,q*.9).r+(we.r-.5)*.5+big*.5);
// Rubber and court floors carry a mark in the fourth value: fine grain and dust instead of worn paint.
col = above > 2. ? col*(1.+(rnd(floor(vPlace.xz*90.))-.5)*.3*(1.-smoothstep(.004,.02,px)))*(1.+(we.r-.5)*.22+big*.2) : mix(col*(.93+(we.r-.5)*.3), vec3(.135,.135,.133), .08+worn*.6);`,
  path: /* glsl */ `
vec2 p = q/.4, c = floor(p), f = fract(p); float h = rnd(c), e = min(min(f.x,1.-f.x),min(f.y,1.-f.y)); vec3 a = texture2D(tPlaster,q*1.6+h).rgb;
col *= mix(vec3(.50,.45,.37),vec3(.40,.37,.32),h)*(1.+(a.b-.5)*.5+(we.r-.5)*.3); col *= mix(.55,1.,smoothstep(.008,.02+px*2.,e)); bump = (a.rg-.5)*.6;`,
  paving: /* glsl */ `
int st = int(vColor.r*${PAVING.length}.); float ang = vColor.a*3.14159265; vec2 m = vec2(vPlace.x,-vPlace.z), d = vec2(cos(ang),sin(ang));
vec2 p = vec2(dot(m,d),dot(m,vec2(-d.y,d.x)))*(st>${SLABS}?5.:10.), o, sz = vec2(2.,1.); float pw = max(fwidth(p.x),fwidth(p.y)), near = 1.-smoothstep(.45,1.5,pw);
vec4 jo = texelFetch(tPalette, ivec2(0,st), 0);
if(jo.a>.5){ vec2 c = floor(p); float k = mod(c.x-c.y,4.); o = c; if(k<.5){} else if(k<1.5) o.x -= 1.; else if(k<2.5){ o.y -= 1.; sz = vec2(1.,2.); } else sz = vec2(1.,2.); }
else { float r = floor(p.y); o = vec2(floor((p.x+mod(r,2.))*.5)*2.-mod(r,2.), r); }
vec2 lo = p-o, id = o+sz*.37; float seam = -1.;
// Flat stones of any shape: the nearest of the points strewn over a grid owns the place, and the joint runs halfway to the next one.
if(st==${CRAZY}){ vec2 g = p/4.3, c = floor(g), a = vec2(0.), b; float da = 9., db = 9.; for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ vec2 n = c+vec2(float(i),float(j)), q2 = n+vec2(rnd(n),rnd(n+31.7))*.8+.1; float l = length(q2-g); if(l<da){ db = da; b = a; da = l; a = q2; id = n; } else if(l<db){ db = l; b = q2; } } seam = dot(g-(a+b)*.5,normalize(a-b))*4.3; }
 float h = rnd(id), h2 = rnd(id+17.3);
vec3 avg = texelFetch(tPalette, ivec2(8,st), 0).rgb, c0 = mix(avg, texelFetch(tPalette, ivec2(1+int(h*6.99),st), 0).rgb, .44)*(.93+.14*h2);
vec2 e2 = min(lo,sz-lo); float e = st==${CRAZY} ? seam : min(e2.x,e2.y), jn = 1.-smoothstep(.02,.02+max(pw,.02)*1.4,e); vec3 fc = texture2D(tBrick,(h2>.5?p.yx:p)*.1667+vec2(h,h2)*3.).rgb;
c0 *= 1.+(fc.b-.5)*1.1; c0 = mix(c0, jo.rgb*.5, jn*.62);
col = mix(avg*.95, c0, near)*.82*(1.+(we.r-.5)*.36+big*.5); col = mix(col, vec3(.19,.17,.145), .26+.3*smoothstep(.42,.7,texture2D(tWear,q*.31+.2).r));
if(tp < .5) col = vec3(.42,.39,.35)*(1.+(we.r-.5)*.4);
bumpA = vec3(d.x,0.,-d.y); bumpB = vec3(-d.y,0.,-d.x); vec2 b2 = st==${CRAZY} ? vec2(0.) : smoothstep(.16,.0,lo)-smoothstep(.16,.0,sz-lo); bump = (-b2*.5+(fc.rg-.5)*.9)*near*tp;
${NEAR(260, 'col *= 1.+(d.y-.5)*.30*nr; bump += slope*1.3*nr*tp;')}`,
  ground: /* glsl */ `
q = vPlace.xz; vec2 cu = vec2(vPlace.x,-vPlace.z)/${COVER_SIZE}.; vec4 w = texture2D(tCover, cu); float pave = clamp(1.-w.x-w.y-w.z-w.w,0.,1.);
float n0 = texture2D(tWear,q*.31).r-.5, n2 = texture2D(tWear,q*.11+.2).r-.5;
w = max(w+vec4(n0+n2,-n0,n2-n0,-n2)*.45*step(.02,w),0.); pave = max(pave+(n0)*.3*step(.02,pave),0.); float s = w.x+w.y+w.z+w.w+pave; w /= s; pave /= s;
vec4 wp = pow(w,vec4(2.2)); float pp = pow(pave,2.2); s = dot(wp,vec4(1.))+pp; wp /= s; pp /= s;
vec2 u2 = mat2(.8,-.6,.6,.8)*q; float bl = smoothstep(.4,.6,texture2D(tWear,q*.037).r);
vec3 g1 = mix(texture2D(tLawn,q*.4).rgb, texture2D(tLawn,u2*.33).rgb, bl); g1 *= mix(vec3(.62,.72,.44),vec3(.86,.86,.52),smoothstep(-.12,.34,big+n0*.3));
vec3 g2 = mix(texture2D(tDry,q*.5).rgb, texture2D(tDry,u2*.41).rgb, bl)*vec3(.98,.92,.80); g2 = mix(g2, mix(g1,dot(g1,vec3(.35,.5,.15))*vec3(.82,1.18,.42),.5)*(1.+n2*.5), uYear.x*smoothstep(-.5,-.05,n0+n2*.6+uYear.x*.55-.35)); vec3 g3 = texture2D(tSoil,q*.3333).rgb*vec3(.98,.78,.62), g4 = (texture2D(tSoil,q*.21+.4).rgb*.55+texture2D(tSoil,u2*.47).rgb*.45)*vec3(1.62,1.62,1.42)*(1.+n0*.35);
vec3 g5 = vec3(.36,.335,.29)*(1.+(texture2D(tPlaster,q*.9).b-.5)*.5); { vec2 f = fract(q/.4); float e = min(min(f.x,1.-f.x),min(f.y,1.-f.y)); g5 *= mix(.6,1.,smoothstep(.008,.02+px*2.,e)); }
// After the first rains weeds come up in bare earth too, and in spring there are flowers in the grass: poppies, daisies, mustard.
g3 = mix(g3,g1*.9,uYear.x*smoothstep(.02,.2,n0+n2)*.7); g1 *= mix(vec3(1.),vec3(1.06,1.,.86),uYear.z*.5);
if(uYear.y > .02){ vec2 fq = q/.13, fc = floor(fq), ff = fract(fq)-.5; float fr = rnd(fc+3.3), many = uYear.y*(.04+.34*smoothstep(0.,.25,texture2D(tWear,q*.09+.6).r-.5)), yes = step(1.-many,fr), kind = rnd(fc+8.8); vec3 tone = kind < .45 ? vec3(.72,.56,.03) : kind < .8 ? vec3(.68,.68,.62) : vec3(.55,.03,.02); float dot1 = yes*smoothstep(.34,.2,length(ff-(vec2(rnd(fc),rnd(fc+5.))-.5)*.3)), close = 1.-smoothstep(.03,.12,px); vec3 meadow = vec3(.66,.56,.2); g2 = mix(mix(g2,meadow,many*.28),mix(g2,tone,dot1),close); }
// Between the blades it is dark.
g1 *= mix(1.,.72,smoothstep(.02,.006,px));
col = g1*wp.x+g2*wp.y+g3*wp.z+g4*wp.w+g5*pp; col *= 1.+(we.r-.5)*.3+big*.34;
bump = (texture2D(tBump,q*.4).rg-.5)*(1.1*wp.x+.7*wp.y+.5*wp.z)*(1.-smoothstep(.01,.08,px)); rough = .06*wp.x;
// Bare earth is made of clods, crumbs and grains, and keeps the prints of feet and tyres.
float bare = wp.z*(1.-uYear.x*smoothstep(.02,.2,n0+n2)*.7)+wp.w+wp.y*.35; vec3 tr = trackAt(vPlace.xz);
if(bare > .02){ float loose = 1.-.75*tr.r, c0 = 1.-smoothstep(.006,.022,px), c1 = 1.-smoothstep(.0018,.007,px);
  if(c0 > .01){ vec4 a = lump(q*31.); float high = smoothstep(.62,.1,a.z)*step(.35,a.w)*loose; col *= mix(1.,mix(.80,1.14,a.w)*mix(.80,1.05,high),bare*c0*.6); bump += a.xy*high*.8*bare*c0; }
#ifdef FINE
  if(c1 > .01){ vec4 a = lump(q*120.); float high = smoothstep(.6,.15,a.z); col *= mix(1.,mix(.66,1.32,a.w)*mix(.72,1.06,high),bare*c1*.6); bump += a.xy*high*.9*bare*c1*loose; }
#endif
}
if(tr.r+tr.g+tr.b > .01){ vec2 o = vec2(uTrack.w/uTrack.z,0.); vec3 ax = trackAt(vPlace.xz+o.xy), az = trackAt(vPlace.xz+o.yx); float deep = tr.r-tr.b; vec2 slope = vec2(deep-ax.r+ax.b,deep-az.r+az.b); float k = clamp(bare+wp.y*.5+wp.x*.35,0.,1.);
  col *= 1.-(.42*tr.r-.16*tr.b)*k; col *= 1.-.10*tr.g*wp.x; bump += slope*.75*k; }`,
};

/** Rain on a surface: pores fill and it goes dark and smooth, and where the ground is low water stands. `soak`: how much of its light a wet one keeps; `pools`: whether puddles stand on it. */
const WET = (soak: number, pools: boolean) => /* glsl */ `
if(uWet.x > .01){ float flat1 = smoothstep(.55,.9,N.y), w = uWet.x*mix(.5,1.,flat1)*(.85+.3*we.b); col *= mix(1.,${soak.toFixed(2)},w); rough -= .34*w*(.25+.75*flat1); wetMirror = .16*w*flat1;
${pools ? `float low = texture2D(tWear,vPlace.xz*.047+.21).r*.62+texture2D(tWear,vPlace.xz*.173).r*.38, pool = smoothstep(.665-.15*uWet.y,.69-.15*uWet.y,low)*smoothstep(.965,.995,N.y)*step(.02,uWet.y);
vec2 ring = px < .03 && uWet.z > .02 ? rings(vPlace.xz,uWet.w)*uWet.z : vec2(0.); col *= mix(1.,.62,pool); rough = mix(rough,-.9,pool); bump *= 1.-pool*.97; wetMirror = mix(wetMirror,1.,pool);
if(pool > 0.){ bumpA = vec3(1.,0.,0.); bumpB = vec3(0.,0.,1.); bump += ring*.1*pool; }` : ''} }`;
const SOAK: Partial<Record<Surface, [number, boolean]>> = { plaster: [0.8, false], stone: [0.74, false], paint: [0.84, false], roof: [0.62, false], wood: [0.7, false], shutter: [0.9, false], hedge: [0.82, false], brick: [0.68, false], asphalt: [0.52, true], mark: [0.78, true], path: [0.62, true], paving: [0.62, true], ground: [0.64, true] };

const ROUGHNESS: Partial<Record<Surface, number>> = { plaster: 0.92, stone: 0.86, paint: 0.78, roof: 0.82, wood: 0.7, shutter: 0.55, hedge: 0.85, asphalt: 0.88, mark: 0.7, path: 0.9, paving: 0.9, ground: 0.96 };

export class Surfaces {
  readonly material = {} as Record<Surface, THREE.MeshStandardMaterial>;
  /** Ground kinds round the player, one texel per 2 m cell. It repeats every COVER_SIZE metres, and each tile writes over the one that lay there before. */
  readonly cover: THREE.DataTexture;

  constructor(assets: Assets, fine = false) {
    const t = assets.tex, w = COVER_SIZE / COVER_CELL;
    this.cover = new THREE.DataTexture(new Uint8Array(w * w * 4), w, w, THREE.RGBAFormat);
    this.cover.wrapS = this.cover.wrapT = THREE.RepeatWrapping;
    this.cover.magFilter = this.cover.minFilter = THREE.LinearFilter;
    const shared: Uniforms = { tPlaster: { value: t.plaster }, tStone: { value: t.stone }, tWear: { value: t.wear } };
    const more: Partial<Record<Surface, Uniforms>> = {
      roof: { tColor: { value: t.roof_c }, tBump: { value: t.roof_n } }, wood: { tColor: { value: t.wood_c } }, hedge: { tColor: { value: t.lawn_c }, tBump: { value: t.lawn_n } },
      asphalt: { tColor: { value: t.asphalt_c }, tBump: { value: t.asphalt_n } },
      paving: { tPalette: { value: palette() }, tBrick: { value: t.brick } },
      ground: { tCover: { value: this.cover }, tLawn: { value: t.lawn_c }, tDry: { value: t.dry_c }, tSoil: { value: t.soil_c }, tBump: { value: t.lawn_n }, ...TRACK },
    };
    for (const [name, body] of Object.entries(BODY) as [Surface, string][]) this.material[name] = surface(name, body, ROUGHNESS[name] ?? 0.9, fine, { ...shared, ...more[name] });
    for (const k of ['mark', 'path', 'paving'] as const) { const m = this.material[k]; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -1; }
    // Its picture comes after the start.
    this.material.crack = new THREE.MeshStandardMaterial({ roughness: 0.92, transparent: true, opacity: 0.45, depthWrite: false, visible: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.material.glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.25, envMapIntensity: 1.25 });
    inside(this.material.glass, 'glass', 'totalEmissiveRadiance += homes(vColor.a);', true);
    this.material.shop = new THREE.MeshStandardMaterial({ map: t.rooms, emissiveMap: t.rooms, emissive: 0xffffff, roughness: 0.08, envMapIntensity: 0.8 }); shopLight(this.material.shop);
  }

  /** Copy one tile's ground kinds (which carry a border of one cell) into the shared picture. */
  setCover(x0: number, y0: number, n: number, rgba: Uint8Array) {
    const W = COVER_SIZE / COVER_CELL, data = this.cover.image.data as Uint8Array, i0 = x0 / COVER_CELL, j0 = y0 / COVER_CELL;
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const x = (((i0 + i - 1) % W) + W) % W, y = (((j0 + j - 1) % W) + W) % W;
      for (let k = 0; k < 4; k++) data[(y * W + x) * 4 + k] = rgba[(j * n + i) * 4 + k];
    }
    this.cover.needsUpdate = true;
  }
}

/** Behind a pane hangs cloth, a hand's width deep in the room: folds that shift against the frame when you walk by. Slanted and flat glass has none. */
const CURTAIN = /* glsl */ `
{ vec3 n = normalize(vOut); if(abs(n.y) < .1){ vec3 e = normalize(vPane-cameraPosition); vec2 t = normalize(vec2(-n.z,n.x)); vec3 b = vPane+e*(.12/max(.2,abs(dot(e,n)))); float x = dot(b.xz,t), w = fwidth(x), s = fract(vColor.a*57.3)*20.;
  float f = .5+.5*sin(x*46.+sin(x*11.+s)*1.9+s); diffuseColor.rgb *= mix(1.,mix(.52,1.16,f),1.-smoothstep(.012,.05,w)); } }`;
/** Light from behind a pane. */
function inside(m: THREE.MeshStandardMaterial, name: string, glow: string, curtains = false) {
  m.onBeforeCompile = (s) => { lit(s); if (curtains) { s.vertexShader = 'varying vec3 vPane, vOut;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = (modelMatrix*vec4(position,1.)).xyz; vOut = mat3(modelMatrix)*normal;'); s.fragmentShader = 'varying vec3 vPane, vOut;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + CURTAIN); } s.fragmentShader = HOMES + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + glow); };
  m.customProgramCacheKey = () => 'inside ' + name;
}
/** The rooms of shops are lit all day, and shine in the evening. */
export const shopLight = (m: THREE.MeshStandardMaterial) => inside(m, 'shop', 'totalEmissiveRadiance *= uHomes.z;');

function palette(): THREE.DataTexture {
  const data = new Float32Array(9 * PAVING.length * 4), c = new THREE.Color();
  PAVING.forEach((s, j) => {
    const put = (i: number, css: string, a: number) => { c.set(css); data.set([c.r, c.g, c.b, a], (j * 9 + i) * 4); };
    put(0, s.joint, s.cross ? 1 : 0);
    const mean = [0, 0, 0];
    for (let i = 0; i < 7; i++) { put(1 + i, s.bricks[i % s.bricks.length], 1); mean[0] += c.r / 7; mean[1] += c.g / 7; mean[2] += c.b / 7; }
    data.set([...mean, 1], (j * 9 + 8) * 4);
  });
  const t = new THREE.DataTexture(data, 9, PAVING.length, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
}

function surface(name: Surface, body: string, roughness: number, fine: boolean, uniforms: Uniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness });
  if (fine) m.defines = { ...m.defines, FINE: '' };
  const extra = Object.keys(uniforms).filter((k) => !/^t(Plaster|Stone|Wear|Color|Bump)$|Track$/.test(k)).map((k) => `uniform sampler2D ${k};`).join('\n') + (uniforms.tTrack ? TRACK_HEAD : '');
  m.onBeforeCompile = (s) => {
    lit(s);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'varying vec3 vPlace; varying vec3 vFace;\n' + s.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vPlace = (modelMatrix*vec4(transformed,1.)).xyz; vFace = normalize(mat3(modelMatrix)*objectNormal);`);
    s.fragmentShader = HEAD + extra + (fine ? depthHead(name) : '') + '\n' + s.fragmentShader
      .replace('#include <color_fragment>', `{ ${PLACE} ${fine ? depthBody(name, 10) : ''} ${body} ${SOAK[name] ? WET(...SOAK[name]) : ''} diffuseColor = vec4(max(col,0.),1.); }`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${fine ? 'if(wetMirror > 0.) gl_FragColor.a = -wetMirror;' : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor+rough,.05,1.);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal+(viewMatrix*vec4(bumpA*bump.x+bumpB*bump.y,0.)).xyz);');
  };
  m.customProgramCacheKey = () => 'surface-' + name;
  return m;
}
