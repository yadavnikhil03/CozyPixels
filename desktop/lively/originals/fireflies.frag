// {"title":"Firefly Woods","category":"Scenes and weather","settings":{"count":["Fireflies",1,0.2,1.6],"light":["Glow","#ffd75e"],"mist":["Mist","#3f8f8a"]}}
float trunk(vec2 p,float s,float k){float x=p.x*s+k*7.3;float i=floor(x);vec2 h=hash2(vec2(i,k));float w=.05+.09*h.x;float lean=(h.y-.5)*.22*p.y+.03*sin(p.y*7.+h.x*30.);float d=abs(fract(x)-.5-(h.x-.5)*.5-lean);w*=1.+.5*smoothstep(-.1,-.5,p.y);
  float br=smoothstep(.012,.0,abs(p.y-.1-h.y*.3-(fract(x)-.5)*(h.x>.5?.8:-.7)))*step(d,.34)*step(.35,h.y);return max(smoothstep(w,w-.02,d),br*.9);}
vec3 scene(vec2 uv,vec2 p){
  float m=M.x-.5;vec3 c=mix(mist*.42,vec3(.018,.045,.075),smoothstep(-.35,.55,p.y));c+=vec3(.55,.75,.75)*.33*exp(-length(p-vec2(-.25,.24))*3.2);
  for(int i=0;i<4;i++){float k=float(i);float s=9.-k*2.;vec2 q=p+vec2(m*(.03+k*.05),0.);
    vec3 tc=mix(mist*.24+.01,vec3(.006,.013,.02),k/3.);c=mix(c,tc,trunk(q,s,k+1.));
    float g=-.36-k*.025+.05*fbm(vec2(q.x*4.+k*9.,k))+.035*hash(vec2(floor(q.x*190.),k))*abs(sin(q.x*190.*3.1416));c=mix(c,tc,smoothstep(.004,-.004,q.y-g));
    c+=mist*(.10-.018*k)*fbm(vec2(q.x*2.-T*.03*(k+1.),q.y*4.+k*3.))*smoothstep(.15,-.4,p.y);
    for(int j=0;j<7;j++){float n=float(j)+k*7.;vec2 h=hash2(vec2(n,3.));if(h.y>count*.75)continue;
      vec2 f=vec2((h.x-.5)*2.1+.13*sin(T*.21*(1.+h.y)+n),-.18+h.y*.34+.08*sin(T*.33+n*2.4))+vec2(m*(.03+k*.05),0.);f+=(vec2((M.x-.5)*R.x/R.y,M.y-.5)-f)*.12*exp(-length(vec2((M.x-.5)*R.x/R.y,M.y-.5)-f)*2.);
      float d=length(p-f);float b=pow(.5+.5*sin(T*(.8+h.x)+n*3.),3.);c+=light*b*(.0000085*(6.+k*9.)/(d*d+.00002)+.05*exp(-d*22.));}}
  return c*(1.-.35*dot(p,p));}
