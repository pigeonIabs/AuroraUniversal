function ember({ctx,raster,aspect,small}) {
  const {noise,smooth,random,disc,glow,contour}=Studio;
  const {sin,cos,exp,abs}=Math;
  // Rising copper along a bank of carbon. The smaller seam peels away
  // in the opposite direction and turns to ash before reaching the edge.
  const lip=contour([[-.16,.39],[.045,.572],[.167,.682],[.321,.727],
                     [.54,.581],[.706,.462],[.86,.225],[1.14,.124]]);
  const split=contour([[-.16,.71],[.024,.807],[.182,.827],[.38,.693],
                       [.561,.641],[.696,.737],[.885,.759],[1.18,1.014]]);
  const coal=raster(608,342,(data,w,h,t)=>{
    const lift=.024*sin(t*.078);
    for(let i=0;i<w;i++) {
      const x=(i+.5)/w, u=x+.021*sin(t*.064+x*7);
      const ridge=lip(u)+lift+.021*noise(8*u,.036*t);
      const echo=split(u)-.024*cos(t*.094+x*6);
      const warmth=.46+.49*smooth(.04,.39,abs(x-.48));
      const heat=warmth*(.83+.24*noise(u*9-t*.082,6));
      const cinder=(.26+.74*smooth(.07,.49,abs(x-.36)))*(.71+.26*sin(12*x+t*.11));
      for(let j=0,p=i*4;j<h;j++,p+=4*w) {
        const y=(j+.5)/h;
        const a=noise(5*u+y,4*y+.045*t);
        const b=noise(11*u+.41*a,8.3*y+.067*t);
        const c=noise(23*u+.77*b,15*y+.118*t);
        const warp=.041*a+.018*b+.008*c;
        const d=y-ridge+warp;
        const e=y-echo-.8*warp;
        const side=smooth(-.024,.024,d);
        const air=exp(-abs(d)*(6.8+side*6.7));
        const seam=exp(-abs(d)*43);
        const line=exp(-abs(e)*43);
        const branch=exp(-abs(d-.053+.092*b+.036*a)*67)*smooth(-.03,.71,a);
        const texture=noise(12*x-t*.156,6.5*y+2*b);
        const glow=heat*air*(.77+.22*a+.18*c)+cinder*.57*exp(-abs(e)*11);
        const veins=heat*(seam*(.66+.44*texture+.13*c)+branch*.61)+cinder*line*(.55+.22*b);
        const soot=1+.18*a+.09*b;
        data[p]=17*soot+81*glow+111*veins;
        data[p+1]=10*soot+24*glow+65*veins;
        data[p+2]=13*soot+9*glow+27*veins;
      }
    }
  });
  const rng=random(331);
  const ash=Array.from({length:32},(_,i)=>({
    x:rng(),
    y:rng(),rate:.009+.012*rng(),phase:6.28*rng(),size:.51+.59*rng()
  }));
  return t=>{
    coal(t);
    if(small) return;
    for(const m of ash) {
      const u=(m.y+t*m.rate)%1;
      const x=1600*m.x+33*sin(u*4+m.phase);
      const y=1000*lip(m.x)+114-428*u;
      const heat=sin(u*Math.PI)**2*(.23+.12*cos(t*.25+m.phase));
      glow(ctx,x,y,6*aspect,6,'255,112,37',.34*heat);
      disc(ctx,x,y,m.size,aspect,'rgba(255,178,96,'+heat+')');
    }
  };
}
