// {"title":"Silk","category":"Patterns and effects","settings":{"one":["First color","#2b1a6b"],"two":["Second color","#ff7a59"],"three":["Third color","#ffd9a0"]}}
vec3 scene(vec2 uv,vec2 p){
  vec2 m=(M-.5)*.5;vec2 q=p*1.15;for(int i=1;i<6;i++){float k=float(i);q+=vec2(.55/k*sin(k*q.y*1.25+T*.16+k*1.7+m.x),.48/k*cos(k*q.x*1.45+T*.13+k*.9+m.y));}
  float a=.5+.5*sin(q.x*2.1+q.y),b=.5+.5*sin(q.y*2.6-q.x*.7+1.);float fold=pow(abs(sin(q.x*3.1+q.y*2.2)),18.);
  vec3 c=mix(one*.55,two,smoothstep(.2,.95,a)*.9);c=mix(c,three,pow(b,3.)*a*.75);c=mix(c,one*.25,smoothstep(.55,.0,b)*.55);
  c+=three*fold*.13;return c*(1.06-.35*dot(p,p));}
