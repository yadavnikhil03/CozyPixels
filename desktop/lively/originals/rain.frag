// {"title":"Rainy Window","category":"Scenes and weather","settings":{"amount":["Rain",0.75,0.1,1],"warm":["Street lights","#ff9a4a"],"cool":["Signs","#4aa8ff"]}}
vec3 city(vec2 p){
  vec3 c=mix(vec3(.05,.045,.10),vec3(.012,.018,.05),smoothstep(-.5,.5,p.y));
  c+=warm*.16*exp(-pow((p.y+.22)*4.,2.));
  for(int k=0;k<3;k++){float s=3.2+float(k)*2.1;vec2 g=p*s+vec2(float(k)*4.7+(M.x-.5)*(1.2-float(k)*.3),float(k)*2.3);vec2 i=floor(g),f=fract(g)-.5;vec2 h=hash2(i+float(k)*17.);
    float on=step(.42,h.y)*smoothstep(.45,.0,abs(p.y+.12));float r=.17+.16*h.x;float d=length(f-(h-.5)*.35);
    vec3 col=mix(warm,h.x>.62?cool:vec3(1.,.25,.32),step(.55,h.x));
    c+=col*on*(smoothstep(r,r-.07,d)*.34+smoothstep(r-.05,r,d)*smoothstep(r+.02,r,d)*.22)*(.75+.25*sin(T*.4+h.y*50.));}
  return c;}
// Each lane holds one runner that slides in uneven steps and leaves a thinning wet track.
vec2 lane(vec2 p,float t,float seed){float n=11.;float id=floor(p.x*n);vec2 h=hash2(vec2(id,seed));if(h.y>amount)return vec2(0.);
  float phase=t*(.05+.07*h.x)+h.y*9.;float turn=floor(phase);float u=fract(phase);float fall=u+.035*sin(u*43.+h.x*20.)+.02*sin(u*17.);
  float y=.75-fall*1.5;float cx=(id+.5+(hash(vec2(id,turn))-.5)*.4)/n+.010*(noise(vec2(p.y*7.,id+turn))-.5)*2.;
  vec2 d=vec2(p.x-cx,p.y-y);float r=.011+.007*h.x;float drop=smoothstep(r,r*.35,length(d*vec2(1.,d.y>0.?.62:1.)));
  float above=clamp(d.y/.75,0.,1.);float wet=step(0.,d.y)*smoothstep(r*.8*(1.-above),0.,abs(d.x))*(1.-above);
  float seg=floor(p.y*75.);float bit=hash(vec2(seg,id+turn*3.));float bead=step(.62,bit)*smoothstep(r*.55*bit,0.,length(vec2(d.x+(bit-.8)*.008,(fract(p.y*75.)-.5)/75.)))*wet;
  return vec2(drop+bead*.8,wet);}
float still(vec2 p,float t){vec2 g=p*30.;vec2 i=floor(g);vec2 h=hash2(i+3.);float life=fract(t*.045*(1.+h.y)+h.x*7.);return step(1.-amount*.7,h.x)*smoothstep(.10+.24*h.y,.0,length(fract(g)-.5-(h-.5)*.5))*smoothstep(0.,.15,life)*smoothstep(1.,.75,life);}
float water(vec2 p){return clamp(lane(p,T,1.).x+lane(p*1.45+.37,T*1.2,5.).x+still(p,T)*.75,0.,1.4);}
vec3 scene(vec2 uv,vec2 p){
  vec2 e=vec2(.0025,0.);float d=water(p);vec2 n=vec2(water(p+e)-d,water(p+e.yx)-d);
  float t=max(lane(p,T,1.).y,lane(p*1.45+.37,T*1.2,5.).y);
  vec3 fog=city(p)*.75+vec3(.028,.032,.055);
  vec3 clear=city(p*.92-n*.9)*1.35;
  vec3 c=mix(fog,clear,clamp(d*1.6+t*.45,0.,1.));
  c+=smoothstep(.15,.6,n.y-n.x)*.28;
  return c*(1.-.45*dot(p,p));}
