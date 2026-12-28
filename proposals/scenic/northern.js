function northern({ctx,layer,raster,aspect,small}) {
  const {random,noise,smooth,paint,disc,contour,W,H}=Studio;
  const {exp,sin,cos,abs,tanh}=Math;
  const stars=layer(), rng=random(61587);
  for(let i=0;i<(small?55:420);i++) {
    const x=rng()*W, y=rng()*815;
    const a=(.12+.33*rng()**4)*smooth(815,450,y);
    disc(stars,x,y,(small?1.4:.39)+rng()*.62,aspect,'rgba(186,212,245,'+a+')');
  }

  // Draw along the sky, never back over an already deposited column.
  // Each pleat tapers into another at a different height.
  const hems=[
    contour([[-.22,.12],[.01,.345],[.17,.525],[.33,.601],[.535,.53],
             [.671,.386],[.79,.274],[1.05,.198],[1.25,.16]]),
    contour([[-.22,.32],[.09,.356],[.25,.248],[.42,.266],[.599,.364],
             [.78,.524],[.91,.46],[1.02,.39],[1.22,.22]])
  ];
  const n=976, columns=hems.map(()=>new Float32Array(n*5));
  function weave(k,t) {
    const row=columns[k];
    for(let i=0;i<n;i++) {
      const x=1.4*i/n-.2;
      const u=x+.032*sin(6*x+.08*t+3*k)+.018*noise(6*x-t*.046,k+1);
      const wave=noise(u*7.6+t*.041,.029*t+14*k);
      const inlet=k?smooth(.38,.85,x):smooth(.81,.32,x);
      const pocket=.81+.23*noise(x*5-t*.053,6*k+.035*t);
      const thread=.94+.128*noise(u*37+t*.11,7*k+t*.049)+.069*noise(u*103-t*.22,3*k);
      const p=i*5;
      row[p]=hems[k](u)+.034*wave+.017*sin(13*x+.097*t+4*k);
      row[p+1]=1/(.163+.058*noise(u*6-t*.047,k*8)+.025*wave);
      row[p+2]=(.155+.885*inlet)*pocket*thread;
      row[p+3]=.5+.5*sin(6*u+.081*t-1.74*k);
      row[p+4]=.067+.042*noise(u*5,3*k+t*.037);
    }
  }
  const curtain=raster(600,336,(pixels,w,h,t)=>{
    weave(0,t); weave(1,t);
    for(let j=0,p=0;j<h;j++) {
      const y=j/h, air=exp(-(((y-.72)/.45)**2));
      for(let i=0;i<w;i++,p+=4) {
        const x=i/w;
        let r=0,g=0,b=0;
        const eddy=noise(4*x+t*.038,y*4-.019*t);
        for(let k=0;k<2;k++) {
          const a=columns[k];
          const ray=x+(y-.42)*(.19*(x-.5)+.108-k*.07)+.017*eddy;
          const sample=(ray+.2)*n/1.4, q=(sample|0)*5, f=sample-(sample|0);
          const d=a[q]+f*(a[q+5]-a[q])-y;
          if(d<-.18 || d>.62) continue;
          const height=d*a[q+1];
          const intensity=a[q+2]+f*(a[q+7]-a[q+2]);
          const hue=a[q+3];
          const hem=exp(-(((d-.016)/.038)**2));
          const shoulder=exp(-(((d-a[q+4])/.083)**2));
          const veil=smooth(-.119,.045,d)*exp(-((height-.24)**2));
          const energy=intensity*(.257*hem+.19*shoulder+.54*veil);
          const tip=smooth(.08,.94,height+.14*hue);
          r+=energy*(32+60*tip+11*hue);
          g+=energy*(155-36*hue-81*tip);
          b+=energy*(125+30*hue+14*tip);
        }
        const peak=Math.max(r,g,b), gain=1/(1+.0035*peak);
        pixels[p]=4+8*air+r*gain;
        pixels[p+1]=9+18*air+g*gain;
        pixels[p+2]=22+26*air+b*gain;
      }
    }
  });
  return t=>{
    curtain(t);
    ctx.globalCompositeOperation='lighter';
    paint(ctx,stars);
    ctx.globalCompositeOperation='source-over';
  };
}
