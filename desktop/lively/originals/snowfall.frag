// {"title":"Winter Cabin","category":"Scenes and weather","settings":{"snow":["Snow",1,0.2,1.8],"window":["Windows","#ffb14a"]}}
float tree(vec2 p,float h){p.y/=h;if(p.y<0.||p.y>1.)return 0.;float w=(1.-p.y)*.30*(.62+.38*fract(-p.y*5.));return smoothstep(.01,-.01,abs(p.x)/h-w*(.92+.1*sin(p.y*60.)));}
vec3 scene(vec2 uv,vec2 p){
  float m=M.x-.5;vec3 c=mix(vec3(.16,.22,.40),vec3(.018,.03,.10),smoothstep(-.25,.55,p.y));c+=stars(p,28.)*.7;
  float md=length(p-vec2(.52-m*.02,.30));c+=vec3(.9,.94,1.)*smoothstep(.052,.049,md)*(.86+.14*noise(p*50.))+vec3(.5,.62,.9)*.3*exp(-md*5.);
  for(int i=0;i<3;i++){float k=float(i);vec2 q=p+vec2(m*(.03+.04*k),0.);float g=-.02-k*.135+.12*(fbm(vec2(q.x*(1.5+k*.35)+k*6.,k+2.))-.45);
    for(int j=0;j<2;j++){float s=9.-k*2.2;float x=q.x*s+float(j)*.5+k*3.;float id=floor(x);vec2 h=hash2(vec2(id+float(j)*31.,k));float tx=(id+.5+(h.x-.5)*.5-float(j)*.5-k*3.)/s;float gy=-.02-k*.135+.12*(fbm(vec2(tx*(1.5+k*.35)+k*6.,k+2.))-.45);
      float keep=step(.22,h.y)*(k>1.5?step(.30,abs(tx+.22)):1.);float t=tree(vec2(q.x-tx,q.y-gy+.012),(.11+.10*h.y)*(1.+k*.42))*keep;vec3 tc=mix(vec3(.10,.17,.30),vec3(.022,.05,.095),k/2.);tc=mix(tc,vec3(.62,.72,.92)*(.55+.2*k),smoothstep(.55,.9,noise(q*vec2(70.,110.)+h*9.))*.55);c=mix(c,tc,t);}
    vec3 sc=mix(vec3(.30,.40,.62),vec3(.60,.70,.93),k/2.);sc*=.75+.5*smoothstep(-.14,.0,q.y-g);sc+=.05*noise(q*vec2(30.,90.));c=mix(c,sc,smoothstep(.003,-.003,q.y-g));
    if(i==2){vec2 h=q-vec2(-.22,g*0.-.265);float wall=max(abs(h.x)-.115,abs(h.y-.045)-.062);c+=window*.34*exp(-length((h-vec2(0.,-.04))*vec2(1.,1.9))*6.5);
      vec3 log=vec3(.14,.075,.05)*(.65+.5*abs(sin(h.y*190.)));c=mix(c,log,smoothstep(.002,-.002,wall));
      float roof=max(abs(h.x)*.62+(h.y-.19),-(h.y-.095));c=mix(c,vec3(.80,.87,1.)*.86,smoothstep(.002,-.002,roof));float ch=max(abs(h.x-.062)-.013,abs(h.y-.175)-.032);c=mix(c,vec3(.12,.08,.08),smoothstep(.002,-.002,ch));
      float fl=.92+.08*noise(vec2(T*3.,2.));vec2 w=vec2(abs(h.x)-.066,h.y-.047);float wn=max(abs(w.x)-.021,abs(w.y)-.021);float bar=min(abs(w.x),abs(w.y));c=mix(c,window*1.25*fl*mix(.35,1.,smoothstep(.0012,.0026,bar)),smoothstep(.0015,-.0015,wn));float dr=max(abs(h.x)-.018,abs(h.y-.022)-.038);c=mix(c,vec3(.27,.10,.06),smoothstep(.0015,-.0015,dr));
      for(int s=0;s<5;s++){float t=fract(T*.05+float(s)*.2);vec2 o=vec2(.062+.10*t*t+.012*sin(t*9.+T*.3),.21+t*.24);c=mix(c,vec3(.55,.62,.8),.20*(1.-t)*smoothstep(.02+.055*t,.0,length(h-o)));}}}
  for(int i=0;i<5;i++){float k=float(i);float s=6.+k*5.;vec2 q=(p+vec2(m*.3/(k+1.),0.))*s;q.y+=T*(1.1-k*.09);q.x+=sin(T*.35+k*2.+q.y*.35)*.55;vec2 id=floor(q);vec2 h=hash2(id+k*19.);float d=length(fract(q)-.5-(h-.5)*.6);c+=vec3(.9,.95,1.)*smoothstep(.095*(.4+h.x),.0,d)*step(1.-.55*snow,h.y)*(.85-k*.1);}
  return c;}
