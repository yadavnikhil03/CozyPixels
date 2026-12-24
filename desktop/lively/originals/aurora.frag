// {"title":"Northern Lights","category":"Scenes and weather","settings":{"strength":["Brightness",1,0.2,2],"low":["Lower color","#2dffa0"],"high":["Upper color","#8a4dff"]}}
vec3 sky(vec2 p){
  vec3 c=mix(vec3(.012,.03,.07),vec3(.004,.007,.025),smoothstep(-.1,.7,p.y));
  c+=stars(p+M.x*.01,26.)*.8+stars(p+3.7+M.x*.02,14.);
  float x=p.x+(M.x-.5)*.25;
  for(int i=0;i<3;i++){float k=float(i);
    float base=.02+k*.09+.10*sin(x*(1.6+k*.5)+T*.10+k*2.1)+.06*noise(vec2(x*3.+k*9.,T*.13));
    float h=(p.y-base);
    float rays=.35+.65*pow(noise(vec2(x*(17.+k*7.)+T*.22,T*.11+k*5.)),1.4);
    float band=smoothstep(-.012,.03,h)*exp(-max(h,0.)*(5.2-k*.8));
    c+=mix(low,high,smoothstep(.02,.34,h))*band*rays*strength*(.75-.16*k);}
  return c;}
float ridge(float x,float s,float k){return fbm(vec2(x*s+k,k))*.34+abs(noise(vec2(x*s*2.3+k,1.))-.5)*.08;}
vec3 scene(vec2 uv,vec2 p){
  float shore=-.24;vec2 q=p;bool water=p.y<shore;
  if(water){q.y=2.*shore-p.y;q.x+=(noise(vec2(p.x*8.,p.y*60.+T*.5))-.5)*.05*(shore-p.y+.05)*4.;}
  vec3 c=sky(q);
  float far=shore-.03+ridge(q.x+(M.x-.5)*.04,1.5,3.),near=shore-.09+ridge(q.x+(M.x-.5)*.08,2.6,11.);
  c=mix(c,vec3(.018,.05,.075)+low*.02,smoothstep(.003,-.003,q.y-far));
  float trees=near+.022*abs(fract(q.x*46.)-.5)*hash(vec2(floor(q.x*46.),2.))*2.;
  c=mix(c,vec3(.004,.012,.02),smoothstep(.002,-.002,q.y-trees));
  if(water){float d=shore-p.y;c=c*(.72-d*.7)+vec3(.0,.012,.02);c+=low*.02*smoothstep(.02,.0,d);}
  return c;}
