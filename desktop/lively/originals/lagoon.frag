// {"title":"Sunlit Lagoon","category":"Scenes and weather","settings":{"shallow":["Water","#19c3c9"],"sand":["Sand","#e9cf9a"],"ripple":["Ripples",1,0.3,1.8]}}
// Light gathers where drifting cells of the surface meet.
float cells(vec2 p,float t){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y));vec2 h=hash2(i+g);float d=length(g+.5+.42*sin(t+6.28*h)-f);if(d<a){b=a;a=d;}else b=min(b,d);}return b-a;}
float caust(vec2 p){vec2 w=vec2(noise(p*.9+T*.12),noise(p*.9-T*.1+7.))*1.1;float a=cells(p+w,T*.8),b=cells(p*1.55-w+4.,T*.95);return pow(1.-smoothstep(0.,.32,a),2.)*.75+pow(1.-smoothstep(0.,.26,b),2.)*.45;}
vec3 scene(vec2 uv,vec2 p){
  vec2 m=vec2((M.x-.5)*R.x/R.y,M.y-.5);float dm=length(p-m);vec2 r=normalize(p-m+1e-4)*sin(dm*46.-T*4.5)*exp(-dm*6.)*.012*ripple;
  vec2 q=p+r+vec2(sin(p.y*7.+T*.7),cos(p.x*6.+T*.6))*.006*ripple;float depth=smoothstep(-.75,.75,q.x*.55-q.y*.8+.22*(fbm(q*2.)-.5)*2.);
  vec3 bed=sand*(.82+.13*sin((q.x*.6+q.y+.12*noise(q*4.))*70.)*(1.-depth)+.12*noise(q*90.));
  float weed=smoothstep(.56,.72,fbm(q*3.2+4.))*depth;bed=mix(bed,vec3(.05,.23,.2),weed*.75);
  vec3 c=mix(bed*mix(vec3(1.),shallow*1.25,.5),shallow*vec3(.35,.62,.78),depth*.86);
  float k=caust(q*5.5+20.);c+=vec3(.75,1.,.95)*clamp(k,0.,1.)*.42*(1.-depth*.45);
  for(int i=0;i<16;i++){float n=float(i);vec2 h=hash2(vec2(n,5.));float g=floor(n/8.);float a=T*(.10+.03*g)+g*2.4;vec2 o=vec2(.55*cos(a)+.1*g,.27*sin(a*1.3))+(h-.5)*vec2(.34,.22)+.02*vec2(sin(T+n),cos(T*.8+n));vec2 dir=normalize(vec2(-.55*sin(a),.27*1.3*cos(a*1.3)));float dd=length(o-m);o+=normalize(o-m+1e-4)*.13*exp(-dd*dd*22.);
    vec2 l=vec2(dot(q-o,dir),dot(q-o,vec2(-dir.y,dir.x)));l.y+=.006*sin(l.x*70.+T*7.+n);vec2 ls=l+vec2(.02,.028);float body=length(l*vec2(1.,3.1))-.021;float tail=max(abs(l.y)-(-l.x-.017)*.55,max(-l.x-.036,l.x+.015));
    float sh=length(ls*vec2(1.,3.1))-.021;c*=1.-.28*smoothstep(.008,-.004,sh);vec3 fc=mix(vec3(1.,.42,.12),vec3(1.,.86,.35),h.x);fc=mix(fc,vec3(1.),smoothstep(.003,.0,abs(l.x-.004))*.8);c=mix(c,fc,smoothstep(.0025,-.0025,min(body,tail)));}
  c+=pow(noise(q*26.+T*.6)*noise(q*13.-T*.4),6.)*1.6;return c;}
