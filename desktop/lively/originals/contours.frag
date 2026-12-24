// {"title":"Contour Map","category":"Patterns and effects","settings":{"lines":["Lines",11,4,24],"ink":["Line color","#ffb27a"],"paper":["Background","#14152a"]}}
vec3 scene(vec2 uv,vec2 p){
  vec2 m=vec2((M.x-.5)*R.x/R.y,M.y-.5);float h=noise(p*1.7+T*.03)*.62+noise(p*3.6-T*.025+9.)*.3+.24*exp(-dot(p-m,p-m)*9.);
  float v=h*lines;float w=1.6*length(vec2(noise((p+vec2(.002,0.))*1.7+T*.03)-noise(p*1.7+T*.03),noise((p+vec2(0.,.002))*1.7+T*.03)-noise(p*1.7+T*.03)))/.002*lines/R.y+.012;
  float f=abs(fract(v)-.5);float l=smoothstep(.5-w*1.4,.5-w*.3,f);float major=step(3.5,mod(floor(v+.5),4.)+.6);
  vec3 c=mix(paper,mix(paper,ink,.16),smoothstep(.2,1.,h));c=mix(c,ink,l*(.28+.6*major)*(.45+h*.7));return c;}
