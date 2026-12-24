// {"title":"Golden Hour Sea","category":"Scenes and weather","settings":{"sun":["Sun height",0.32,0,1],"waves":["Waves",1,0.2,2],"glow":["Light","#ff8a4c"]}}
vec3 sky(vec2 p,vec2 s){
  float h=clamp(p.y*1.5,0.,1.);vec3 c=mix(mix(glow,vec3(1.,.78,.55),.25)*.95,vec3(.16,.18,.42),pow(h,.55));
  c=mix(c,vec3(.05,.07,.2),smoothstep(.3,1.1,h)*(1.-sun*.6));
  float d=length(p-s);c+=vec3(1.,.72,.42)*exp(-d*5.)*.75+vec3(1.,.93,.8)*smoothstep(.062,.055,d);
  float cl=fbm(vec2(p.x*1.6+T*.012,p.y*6.+2.));c=mix(c,mix(glow,vec3(1.,.72,.62),.45),smoothstep(.5,.85,cl)*.55*smoothstep(.02,.16,p.y));
  return c;}
float sea(vec2 q){float h=0.,a=.5;for(int i=0;i<5;i++){q=mat2(.82,.57,-.57,.82)*q;h+=a*(1.-abs(sin(q.x+noise(q*.8+T*.3)*1.7+T*(.6+a))));q*=1.75;a*=.52;}return h;}
vec3 scene(vec2 uv,vec2 p){
  float hz=-.06;p.y-=hz;p.x+=(M.x-.5)*.06;vec2 s=vec2(.18,.03+sun*.36);
  if(p.y>0.)return sky(p,s);
  float z=.16/(-p.y+.004);vec2 q=vec2(p.x*z*2.2,z*2.2-T*.25);float e=.03+.006*z;
  float a=sea(q),bx=sea(q+vec2(e,0.)),by=sea(q+vec2(0.,e));vec2 n=vec2(a-bx,a-by)/e*waves*.16/(1.+z*.12);
  vec2 r=vec2(p.x+n.x*.35,-p.y*.9+abs(n.y)*.22+.02);vec3 c=sky(r,s)*vec3(.62,.6,.72);
  float fres=.25+.75*exp(p.y*5.);c=mix(vec3(.012,.045,.10)+a*vec3(.0,.03,.045),c,fres);
  float g=exp(-abs(p.x-s.x+n.x*.5)*(7.+p.y*4.))*pow(clamp(a*.95,0.,1.),4.);c+=vec3(1.,.72,.42)*g*1.6*(.5+sun*.5);
  return mix(c,sky(vec2(p.x,.004),s),exp(p.y*38.)*.8);}
