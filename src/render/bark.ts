// The bark of all trees in one material: cracked, smooth, peeling or in plates. Which one a tree has is told by the tens of u
// (treegrow.ts), its colour comes with the tree. Near the ground earth and moss climb up it.
import * as THREE from 'three';
import type { Assets } from './assets.ts';
import { MOVING, lit } from './lit.ts';

/** A tree with a very wide crown is stretched to it, but its trunk does not get as thick as that: below the boughs it is drawn in again. */
const SLIM = `#include <begin_vertex>
#ifdef USE_INSTANCING
  transformed.xz *= mix(min(1.,1.5/length(instanceMatrix[0].xyz)),1.,smoothstep(1.4,4.4,position.y));
#endif
`;

export function barkMaterial(a: Assets): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: a.tex.bark_c, normalMap: a.tex.bark_n, roughness: 0.95 });
  m.onBeforeCompile = (s) => {
    lit(s);
    s.vertexShader = 'varying vec3 vWood;\n' + s.vertexShader.replace('#include <begin_vertex>', SLIM + 'vWood = position;');
    s.fragmentShader = `varying vec3 vWood; float rind = 0., relief = 1.;
      float knot(vec3 p){ return sin(p.x*3.1+1.7*sin(p.y*1.3+p.z*2.))*sin(p.y*1.9+1.3*sin(p.z*2.7+p.x))*sin(p.z*3.7+p.y*.9); }\n` + s.fragmentShader
      .replace('#include <map_fragment>', `
        rind = floor(vMapUv.x*.1+.0005);
        { vec3 g = texture2D(map,vMapUv).rgb; float l = dot(g,vec3(.3,.5,.2)), k = knot(vWood*2.3), fine = texture2D(map,vMapUv*vec2(2.,5.)+.3).g, c = l/.30;
          // Cracked bark shows the picture itself; of a smooth one only faint rings and spots are left.
          if(rind < .5) diffuseColor.rgb *= mix(.34,1.28,smoothstep(.25,1.5,c))*(1.+.14*k);
          else if(rind < 1.5){ relief = .28; float ring = sin(vWood.y*46.+5.*knot(vWood*4.)); diffuseColor.rgb *= (.56+.14*c)*(1.+.05*ring+.16*k)*mix(vec3(1.),vec3(.90,1.02,.82),smoothstep(.1,.6,k)); }
          // Peeling: cream where the bark has just come off, grey and rust where it still hangs, in long strips.
          else if(rind < 2.5){ relief = .22; float p = knot(vec3(vWood.x*3.1,vWood.y*.62,vWood.z*3.1))+.45*knot(vWood*vec3(7.,1.7,7.)), low = smoothstep(2.1,.2,vWood.y);
            vec3 tone = mix(vec3(1.05,1.,.9),vec3(.60,.58,.55),smoothstep(.10,.20,p)); tone = mix(tone,vec3(.66,.44,.31),smoothstep(-.20,-.30,p)*.8); diffuseColor.rgb *= tone*(.74+.14*c); diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.20,.155,.12)*c,low*.75); relief += low*.7; }
          // Plates: reddish islands with deep dark gaps.
          else { float gap = smoothstep(.35,.95,c*.75+fine*.9-.25); diffuseColor.rgb *= mix(vec3(.26,.20,.17),vec3(1.18,1.,.90),gap)*(1.+.2*k); relief = 1.3; }
          // At the foot it is darker and has the colour of the ground, with a little moss on the folds.
          float foot = smoothstep(.55,-.05,vWood.y); diffuseColor.rgb = mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.66,.56,.44),foot*.8); diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.10,.12,.045),foot*smoothstep(.15,.6,k+.3*(c-1.))*.35);
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(mix(nonPerturbedNormal,normal,relief));`);
  };
  m.customProgramCacheKey = () => 'bark';
  const shade = new THREE.MeshDepthMaterial();
  shade.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', SLIM); }; shade.customProgramCacheKey = () => 'bark shadow';
  MOVING.set(m, shade);
  return m;
}
