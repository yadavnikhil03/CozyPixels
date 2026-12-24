// {"title":"Fireplace","category":"Scenes and weather","settings":{"heat":["Fire size",1,0.4,1.6],"flame":["Flame color","#ff6a1f"]}}
float box(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
vec3 fire(vec2 q){float y=q.y;float w=(fbm(vec2(q.x*3.5,y*2.2-T*1.15))-.5);q.x+=w*.32*smoothstep(0.,.5,y)+(M.x-.5)*.05*y;
  float n=fbm(vec2(q.x*7.,y*3.6-T*1.9))*.75+fbm(vec2(q.x*15.,y*7.-T*2.8))*.35;float shape=(1.-pow(abs(q.x)/(.36*heat),2.))*1.05-y*1.75/heat;
  float f=clamp(shape+n*.95-.62,0.,1.)*smoothstep(-.045,.03,y);vec3 c=flame*smoothstep(0.,.45,f)*1.5+vec3(1.,.72,.2)*smoothstep(.28,.75,f)+vec3(1.,.95,.8)*smoothstep(.68,1.1,f);return c;}
vec3 scene(vec2 uv,vec2 p){
  float fl=.82+.18*noise(vec2(T*2.6,1.))+.08*noise(vec2(T*8.,4.));vec2 b=p*vec2(9.,19.);b.x+=.5*mod(floor(b.y),2.);vec2 i=floor(b),f=abs(fract(b)-.5);
  float mortar=smoothstep(.5,.43,f.x)*smoothstep(.5,.40,f.y);vec3 c=mix(vec3(.05,.03,.03),mix(vec3(.21,.085,.06),vec3(.30,.13,.09),hash(i)),mortar)*(.75+.4*noise(p*60.));
  vec2 q=p+vec2(0.,.12);float arch=box(q,vec2(.47,.27),.10);float lit=exp(-max(arch,0.)*4.2)*fl;c*=.12+lit*flame*2.4+lit*.35;
  float frame=smoothstep(.034,.03,arch)*smoothstep(-.002,.002,arch);c=mix(c,vec3(.045,.035,.035)+flame*.35*fl*smoothstep(.03,.0,arch),frame);
  if(arch<0.){vec3 in_=vec3(.018,.009,.008)+flame*.16*fl*exp(-length(q-vec2(0.,-.12))*4.);
    in_+=fire(vec2(q.x,q.y+.19));
    for(int k=0;k<3;k++){float s=float(k)-1.;vec2 l=q-vec2(s*.15,-.205+.035*abs(s-.0)*-1.+.03);float an=s*.35;l=mat2(cos(an),-sin(an),sin(an),cos(an))*l;float d=box(l,vec2(.17,.027),.026);
      float bark=noise(vec2(l.x*30.,l.y*150.+s*9.));vec3 wood=mix(vec3(.045,.02,.013),vec3(.14,.055,.03),bark);float ember=pow(noise(vec2(l.x*24.+T*.12,l.y*60.+s*7.)),3.);wood+=flame*ember*1.6*fl+flame*.35*smoothstep(-.01,.03,l.y);in_=mix(in_,wood,smoothstep(.003,-.003,d));}
    for(int k=0;k<14;k++){float n=float(k);vec2 h=hash2(vec2(n,8.));float t=fract(T*(.10+h.x*.14)+h.y);vec2 e=vec2((h.x-.5)*.45+.05*sin(t*11.+n),-.16+t*.46);in_+=vec3(1.,.55,.18)*smoothstep(.0042,.0,length(q-e))*(1.-t)*2.;}
    c=in_;}
  float mt=box(p-vec2(0.,.265),vec2(.66,.032),.008);c=mix(c,(vec3(.17,.085,.05)*(.7+.5*noise(vec2(p.x*7.,p.y*120.)))*(.24+lit*1.4)),smoothstep(.003,-.003,mt));
  float fy=-.445;if(p.y<fy){float z=.12/(fy-p.y+.06);float pl=smoothstep(.47,.5,abs(fract(p.x*z*3.)-.5));c=mix(vec3(.13,.065,.04),vec3(.03,.015,.01),pl)*(.6+.6*noise(vec2(p.x*z*18.,z*3.)));c*=.12+flame*2.2*fl*exp(-abs(p.x)*2.2);}
  return c*(1.-.3*dot(p,p));}
