// XZ are world metres. Wave phase and raindrop positions stay anchored
// to the basin when the camera turns. The mean height comes from PGSimCity.
export const poolVertex = /*glsl*/ `
uniform mat4 textureMatrix;
uniform float uTime,uHalf,uBed,uLevel;
uniform vec4 uHits[4];
varying vec4 mirrored;
varying vec3 pos;
varying vec3 wave;
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
void addWave(inout vec3 s,vec2 p,vec2 k,float amp,float omega) {
  float phase=dot(k,p)-omega*uTime;
  s+=amp*vec3(k*cos(phase),sin(phase));
}
void main(){
 vec4 world=modelMatrix*vec4(position,1.);
 vec2 p=world.xz;
 float margin=uHalf-max(abs(p.x),abs(p.y));
 vec3 s=vec3(0.);
 addWave(s,p,vec2(.83,.49),.022,2.19);
 addWave(s,p,vec2(-1.29,1.62),.012,3.17);
 addWave(s,p,vec2(.12,-2.44),.006,3.56);
 addWave(s,p,vec2(2.78,-.83),.004,3.85);
 for(int i=0;i<4;i++){
   vec4 hit=uHits[i];
   float t=uTime-hit.z;
   if(t>=0. && t<2.6){
    vec2 d=p-hit.xy;
    float r=length(d);
    float q=r-t*2.45;
    float h=hit.w*exp(-q*q*1.25)*.088*(1.-smoothstep(0.,2.6,t));
    s.z+=h*sin(4.2*q);
    s.xy+=d/max(.1,r)*h*4.2*cos(4.2*q);
   }
 }
 wave=s*smoothstep(0.,1.4,margin)*smoothstep(0.,.16,uLevel-uBed);
 world.y+=wave.z;
 pos=world.xyz;
 mirrored=textureMatrix*vec4(position,1.);
 vec4 mvPosition=viewMatrix*world;
 gl_Position=projectionMatrix*mvPosition;
 #include <fog_vertex>
 #include <logdepthbuf_vertex>
}
`
export const poolFragment = /*glsl*/ `
uniform sampler2D tDiffuse,nightSky,waves,uFrame;
uniform float uTime,uHalf,uLevel,uBed,uRain,uDetail,uReflectionStrength;
uniform vec4 uHits[4],uGates;
uniform vec2 uTexelSize,uCanvas,uRamp,uMotion;
uniform vec3 uSweep;
varying vec4 mirrored;
varying vec3 pos;
varying vec3 wave;
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
vec3 hash3(vec2 q){
 vec3 p=fract(q.xyx*vec3(.1031,.11369,.13787));
 p+=dot(p,p.yzx+19.19);
 return fract((p.xxy+p.yzz)*p.zyx);
}
// Expanding capillary wave fronts. Each drop dies before it can cross
// the boundary of its cell, so no neighbours are searched per pixel.
vec3 drop(vec2 p,float time) {
 vec3 seed=hash3(floor(p));
 float phase=time*1.46+seed.z;
 float age=fract(phase);
 vec2 centre=.5+.31*(hash3(floor(p)+17.*floor(phase)).xy-.5);
 vec2 d=fract(p)-centre;
 float radius=length(d);
 float q=radius-.29*sqrt(age);
 float amp=exp(-450.*q*q)*(1.-smoothstep(.02,.82,age))*smoothstep(.0,.06,age)*smoothstep(.34,.91,seed.x);
 float v=sin(q*131.)*amp;
 return vec3(d/max(radius,.002)*v,max(0.,v)*amp*amp);
}
// The four gate lights produce long, broken highlights at a grazing view.
vec3 pathLight(vec2 source,vec3 viewDir,vec3 normal,vec3 tone){
 vec3 delta=vec3(source.x,5.9,source.y)-pos;
 vec3 lightDir=normalize(delta);
 vec3 h=normalize(viewDir+lightDir);
 float rough=1.-clamp(dot(h,normal),0.,1.);
 vec2 gloss=1./(1.+vec2(95.,1280.)*rough);
 gloss*=gloss;
 float falloff=1./(1.+dot(delta,delta)*.0004);
 return tone*falloff*max(0.,dot(viewDir,-lightDir))*(gloss.x*.11+gloss.y*1.12);
}
vec3 sky(vec3 r){
 vec2 uv=vec2(.5-atan(r.z,r.x)*.159155,.5+asin(clamp(r.y,-1.,1.))*.31831);
 return texture2D(nightSky,uv).rgb*vec3(.081,.22,.41);
}
void main(){
 #include <logdepthbuf_fragment>
 vec2 w=pos.xz;
 float t=uTime;
 vec3 eye=cameraPosition-pos;
 float len=max(length(eye),.001);
 vec3 V=eye/len;
 bool above=cameraPosition.y>=uLevel;
 float height=uLevel-uBed;
 float edge=uHalf-max(abs(w.x),abs(w.y));
 bool east=abs(w.x)>abs(w.y);
 float side=east?w.y:w.x;
 float gate=east?(w.x<0.?uGates.z:uGates.w):(w.y<0.?uGates.x:uGates.y);
 float ramp=1.-smoothstep(3.53,3.63,abs(side-gate));
 float depth=clamp(height-ramp*(uRamp.x-uBed)*max(0.,1.-edge/uRamp.y),0.,height);
 float nearField=1.-smoothstep(5.,36.,len);
 float chop=1.-smoothstep(28.,135.,len);
 vec2 flow=vec2(.41,-.19)*t;
 vec3 a=texture2D(waves,(w+flow)*.049).rgb-.5;
 vec3 b=texture2D(waves,(mat2(.72,.694,-.694,.72)*w-flow*.65)*.112).rgb-.5;
 vec3 c=texture2D(waves,(w.yx+vec2(.086,.21)*t)*.29+a.xy*.016).rgb-.5;
 vec2 slope=wave.xy+(a.xy*.113+b.yx*.071)*chop+c.xy*.057*nearField;
 float micro=1.-smoothstep(1.,11.,len);
 vec2 silk=texture2D(waves,w*vec2(.67,1.13)+vec2(.062,.082)*t+c.xy*.022).rg-.5;
 vec2 fine=texture2D(waves,w.yx*vec2(1.88,1.31)-vec2(.09,.04)*t+silk*.025).rg-.5;
 slope+=micro*(.081*silk+.064*fine);
 float scatter=0.;
 float churn=0.;
 float speed=length(uMotion);
 if(speed>.12 && len<3.){
    vec2 dir=uMotion/speed;
    vec2 bow=vec2(dot(-eye.xz,dir),dot(eye.xz,vec2(-dir.y,dir.x)));
    float wake=clamp(speed*.194,0.,1.);
    float shape=length(bow*vec2(1.,.74))-max(0.,-bow.x)*.58;
    float front=shape-.38-.062*sin(t*5.2)-.09*silk.x;
    float volume=exp(-14.*front*front)*wake;
    slope+=volume*(.31*silk+.32*fine+dir*.098*sin(front*26.));
    churn=volume*smoothstep(.11,.58,fine.y+silk.x+abs(bow.y)*.52-.12);
    scatter+=churn*.30;
 }
 if(uRain*nearField>.001){
    vec3 hit=drop(w*2.36,t)+drop(w.yx*3.37+4.5,t*1.16).yxz;
    slope+=hit.xy*.067*nearField*uRain;
    scatter+=hit.z*.042*nearField*uRain;
 }
 if(nearField>.0){
   for(int i=0;i<4;i++){
     vec4 impact=uHits[i];
     float age=t-impact.z;
     if(age>=0.&&age<2.6){
       vec2 d=w-impact.xy;
       float r=length(d);
       float q=r-2.45*age+a.x*.12;
       float e=exp(-q*q*4.)*impact.w*(1.-smoothstep(.1,2.6,age));
       slope+=d/max(.01,r)*e*.23*sin(20.*q);
       scatter+=e*(.045+.55*smoothstep(.19,.56,c.z+silk.y+fine.x));
     }
   }
 }
 slope*=smoothstep(.0,.15,depth);
 vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
 float facing=clamp(dot(V,above?N:-N),.0,1.);
 float verticalCos=abs(V.y);
 float fresnel=.021+.979*pow(1.-facing,5.);
 vec3 R=reflect(-V,N);
 vec3 reflection=sky(vec3(R.x,abs(R.y),R.z));
 vec3 normalView=mat3(viewMatrix)*vec3(-slope.x,0.,-slope.y);
 vec2 distortion=vec2(normalView.x*(.28+verticalCos*.5),normalView.z*.91+normalView.y*.34);
 if(uReflectionStrength>.001){
    vec2 uv=mirrored.xy/max(mirrored.w,.001);
    uv+=distortion*(.41+.52*nearField);
    vec2 margin=min(uv,1.-uv);
    float coverage=smoothstep(.001,.038,min(margin.x,margin.y));
    vec2 dd=uTexelSize*vec2(.7,1.8);
    uv=clamp(uv,dd,1.-dd);
    vec3 image=texture2D(tDiffuse,uv).rgb*.58
      +texture2D(tDiffuse,uv+dd).rgb*.21+texture2D(tDiffuse,uv-dd).rgb*.21;
    reflection=mix(reflection,image/(1.+image*.69),coverage*uReflectionStrength);
 }
 float glimmer=max(0.,a.z+b.z*.6+c.z*.42);
 float absorption=1.-exp(-depth*.61/max(.22,verticalCos));
 vec3 tint=mix(vec3(.015,.245,.226),vec3(.0025,.037,.074),absorption);
 float band=exp(-edge*.82)*(1.-ramp);
 float sideLight=.25+.75*pow(max(0.,cos(side*.57)),9.);
 tint+=vec3(.015,.53,.58)*band*sideLight*(.65+glimmer);
 float shore=min(edge*(1.-ramp)+ramp*6.,depth);
 float foam=(1.-smoothstep(.01,.155,shore+wave.z*.5+c.y*.065))*(.3+glimmer);
 // Caustic threads over the live buffer frame display.
 vec2 p=w*vec2(.68,.76)+a.xy*.51;
 vec2 net=texture2D(waves,p*.091+vec2(.016,-.007)*t).rg-.5;
 float caustic=pow(max(0.,1.-abs(net.x+net.y*.73+b.z*.5)*3.4),6.);
 tint+=vec3(.014,.13,.135)*caustic*(1.-absorption*.8);
 // Spreading turbulence changes both transmission and the catchlights.
 tint+=churn*vec3(.032,.21,.15);
 float strength=smoothstep(.015,.24,depth);
 float coverage=(.15+.47*absorption)*strength;
 float mirror=mix(.13,.91,sqrt(fresnel))*strength;
 vec3 glints=vec3(.56,.88,1.)*(foam*.52+scatter);
 if(above){
   // Cool shafts from the overhead key light reveal the small wind ripples
   // in the foreground where the reflection contains only the night sky.
   vec3 key=normalize(vec3(.31,.78,1.));
   float shine=max(0.,dot(R,key));
   float sheen=pow(shine,23.)*.055+pow(shine,210.)*.26+pow(shine,1600.)*.7;
   sheen+=pow(max(0.,dot(R,normalize(vec3(-.66,.82,-.65)))),64.)*.065;
   glints+=vec3(.38,.76,1.)*sheen;
   vec3 gold=vec3(1.,.52,.155);
   vec2 rel=w-uSweep.xz;
   float radius=length(rel);
   float scanGlow=1.-smoothstep(1.4,2.1,radius);
   glints+=gold*scanGlow*(.9*exp(-radius*3.5)+.34*exp(-23.*abs(radius-1.04+.035*b.y)));
   vec3 ice=vec3(.24,.86,1.);
   glints+=pathLight(vec2(uGates.x,-uHalf),V,N,gold)+pathLight(vec2(uGates.y,uHalf),V,N,gold);
   glints+=pathLight(vec2(-uHalf,uGates.z),V,N,ice)+pathLight(vec2(uHalf,uGates.w),V,N,ice);
 }
 vec3 spec=reflection*vec3(.89,1.02,1.09)*1.13;
 if(!above){
    // Beyond the critical angle, the underside reflects the pool.
    float window=smoothstep(.624,.695,facing);
    mirror=.96-.89*window;
    spec=vec3(.002,.056,.095)+vec3(.012,.16,.18)*(glimmer+caustic*.28);
    tint=vec3(.018,.25,.32);
    coverage=.32;
    glints*=.36;
 }
 float alpha=mix(coverage,1.,mirror);
 vec3 lit=tint*coverage*(1.-mirror)+spec*mirror+glints/(1.+glints*.82)*strength;
 if(uDetail>.001){
   vec2 screen=gl_FragCoord.xy/uCanvas;
   vec2 bend=screen+distortion*vec2(-.215,.28)*strength;
   vec3 through=texture2D(uFrame,clamp(bend,.001,.999)).rgb;
   through*=above?vec3(.52,.91,.94):vec3(.54,.88,.99);
   lit+=through*(1.-alpha)*uDetail;
   alpha=mix(alpha,1.,uDetail);
 }
 gl_FragColor=vec4(lit/max(alpha,.04),alpha);
 #include <fog_fragment>
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`

// The inset lamps and joints live on the original coping. All four ramp
// openings remain exactly where they are in PGSimCity.
export const copingFragment = /*glsl*/ `
uniform float uLevel,uTime;
uniform sampler2D waves;
varying vec3 pos;
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
float stripe(float x,float r){
  float aa=min(fwidth(x)*.55,.24)+.002;
  return 1.-smoothstep(r-aa,r+aa,abs(x));
}
void main(){
 #include <logdepthbuf_fragment>
 float along=abs(pos.x)>abs(pos.z)?pos.z:pos.x;
 float y=pos.y;
 vec2 v=vec2(along,y);
 float under=1.-smoothstep(-.08,.08,y-uLevel);
 vec2 tileUV=vec2(along+floor(y*3.)*.21,y)*vec2(1.55,3.);
 vec2 seam=abs(fract(tileUV)-.5);
 float grout=1.-smoothstep(.465,.495,max(seam.x,seam.y));
 float wall=texture2D(waves,floor(tileUV)*.127).b;
 float x=mod(along+6.,12.)-6.;
 float metal=stripe(abs(x)-5.4,.185)+stripe(y-2.86,.33);
 vec3 colour=mix(vec3(.009,.029,.053),vec3(.014,.072,.115),grout*(.48+.66*wall));
 colour*=1.-min(1.,metal)*.69;
 float rib=stripe(abs(x)-5.52,.03)+stripe(y-2.61,.03);
 colour+=vec3(.046,.12,.18)*rib;
 float seamLight=abs(y-3.12);
 float rail=1.-smoothstep(4.6,5.1,abs(x));
 vec3 cyan=vec3(.07,.61,.79);
 vec3 amber=vec3(.92,.42,.11);
 colour+=cyan*(.37+.63*rail)*(1.08*stripe(seamLight,.036)+.15*exp(-seamLight*5.2));
 float panel=abs(y-1.47);
 float bezel=stripe(x,1.03)*stripe(panel,.34);
 colour=mix(colour,vec3(.004,.016,.025),bezel);
 vec3 light=mix(cyan,amber,step(.5,mod(floor((along+6.)/12.),3.)));
 colour+=light*(1.18*stripe(x,.71)*stripe(panel,.098)+.19*exp(-length(vec2(x*.72,panel*1.65))*1.96));
 colour+=amber*stripe(abs(x)-5.4,.056)*stripe(panel,.72)*.96;
 vec3 n=texture2D(waves,v*.053+uTime*vec2(.015,.02)).rgb;
 float caustic=pow(max(0.,1.-abs(n.x+n.z*.65-.84)*4.),5.);
 colour+=under*vec3(.015,.19,.19)*caustic;
 colour*=mix(vec3(1.),vec3(.37,.91,.98),under*.74);
 gl_FragColor=vec4(colour,1.);
 #include <fog_fragment>
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`

// Integrate a few samples of the existing wave field along the sight line.
// Sunken tile edges stay visible between the narrow shafts of light.
export const diveVertex = `
 varying vec3 ray;
 void main(){
   vec4 p=inverse(projectionMatrix)*vec4(position.xy,1.,1.);
   ray=p.xyz*mat3(viewMatrix);
   gl_Position=vec4(position.xy,0.,1.);
 }
`
export const diveFragment = `
 varying vec3 ray;
 uniform sampler2D waves;
 uniform float level, bed, elapsed;
 void main(){
   vec3 dir=normalize(ray);
   float sum=0.;
   for(int i=0;i<6;i++){
     float r=0.65+float(i)*1.1;
     vec3 p=cameraPosition+dir*r;
     float depth=level-p.y;
     float water=smoothstep(.0,.25,depth)*smoothstep(0.,.23,p.y-bed);
     vec2 uv=(p.xz+vec2(.57,.19)*depth)*.029 + vec2(.004,-.002)*elapsed;
     vec2 n=texture2D(waves,uv).rg;
     float shaft=smoothstep(.58,.81,n.x*.78+n.y*.22);
     sum+=water*shaft*(1.-r*.103);
   }
   gl_FragColor=vec4(vec3(.022,.40,.44),min(.185,sum*.061));
   #include <colorspace_fragment>
 }
`
