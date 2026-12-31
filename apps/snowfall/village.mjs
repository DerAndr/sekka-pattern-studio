import { lights, fps } from './village-lights.mjs?v=village1';

const night = '#0a1a33', snow = '#e0f6ff', amber = '#ffc466';
const noise = i => Math.abs(Math.sin(i * 42.37 + 3) * 965.57) % 1;
const clamp = x => Math.min(1, Math.max(0, x));

// Read the current position directly so resuming, looping and switching tracks stay in sync.
export function brightness(audio) {
  if (!audio || audio.paused || audio.ended || audio.muted || audio.volume === 0 || audio.readyState < 3) return 0;
  const curve = lights[audio.dataset.track];
  if (!curve || !Number.isFinite(audio.currentTime)) return 0;
  const p = audio.currentTime * fps;
  const i = Math.floor(p) % curve.length;
  const a = parseInt(curve[i],16), b = parseInt(curve[(i+1)%curve.length],16);
  return (a + (b-a)*(p%1)) / 15;
}

export function lightWave(x, width, time, events) {
  let intensity = 0;
  for (const e of events) {
    const age = time - e.start - Math.abs(x-e.x) / width * 1.65;
    if (age >= 0) intensity = Math.max(intensity,clamp(age*8)*clamp(1.7-age));
  }
  return intensity;
}

function shape(c, color, points, stroke=0) {
  c.beginPath();
  for(let i=0;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
  if (stroke) { c.strokeStyle=color; c.lineWidth=stroke; c.stroke(); }
  else { c.fillStyle=color; c.fill(); }
}
function dot(c,x,y,r,color) {
  c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fillStyle=color; c.fill();
}
function rect(c,x,y,w,h,color) { c.fillStyle=color; c.fillRect(x,y,w,h); }
function halo(c,x,y,r,color) {
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color); g.addColorStop(1,color+'00');
  dot(c,x,y,r,g);
}
function star(c,x,y,r) {
  const path=[];
  for(let i=0;i<10;i++) {
    const angle=Math.PI*i/5, d=i%2?r*.41:r;
    path.push(x+d*Math.sin(angle),y-d*Math.cos(angle));
  }
  shape(c,'#ffe493',path);
}

function fir(c,x,y,size,color,cap) {
  c.save();
  c.translate(x,y); c.scale(size/100,size/100);
  rect(c,-2,-44,4,44,color);
  for(let i=0;i<5;i++) {
    const top=-100+i*14, d=10+3.1*i;
    shape(c,color,[0,top,d,top+34,d*.54,top+32,d*.65,top+37,0,top+33,-d,top+36]);
    if(cap) shape(c,cap,[0,top,d,top+34, d*.41,top+28,0,top+19,-d*.5,top+30,-d,top+36]);
  }
  c.restore();
}

function mountains(c,w,h) {
  for (let layer=0;layer<2;layer++) {
    const width=Math.min(w*.62,h*.9);
    for(let i=0;i<=Math.ceil(w/width)+1;i++) {
      const x=width*(i*.82 + (layer ? -.1 : .15));
      const y=h*(.50 + layer*.11 + noise(i+9*layer)*.095 + .12*(1-Math.abs(x/w-.5)*2));
      c.save(); c.translate(x,y); c.scale(width/400,h/680);
      shape(c,layer?'#354e76':'#627b9f',[-290,215,-102,72,-55,50,0,0,31,34,52,36,118,100,290,215,290,390,-290,390]);
      shape(c,layer?'#273f62':'#455e84',[0,0,31,34,52,36,118,100,290,215,123,193,35,86,42,114,-8,50]);
      shape(c,layer?'#859fbc':'#bbcbdf',[-102,72,-55,50,0,0,31,34,52,36,85,68,34,44,18,42,0,15,-18,51,-19,37,-48,66,-41,51]);
      c.restore();
    }
  }
  for(let j=0;j<2;j++) {
    const color=j?'#193955':'#2d4b69';
    for(let x=0;x<w+5;x+=5) {
      const y=h*(.718+j*.065+.029*Math.sin(x/w*7+j*3)+.033*Math.sin(x/w*11));
      rect(c,x,y,6,h-y,color);
      fir(c,x,y+5,Math.min(h*.085,72)*(.25+.7*noise(x+j)),color);
    }
  }
}

// A pair of reindeer pulls a small sleigh along an arc above the dial.
function sleigh(c,w,h,progress,t) {
  if(progress<0 || progress>1 || h<410) return;
  const s=Math.min(1.45,w/590,h/560);
  const x=(w+310*s)*progress-156*s;
  const y=h*(.28-.105*Math.sin(Math.PI*progress));
  c.save();
  c.translate(x,y);
  c.rotate(-.27*Math.cos(Math.PI*progress));
  c.scale(s,s); c.lineCap='round'; c.lineJoin='round';
  for(let i=0;i<32;i++) {
    c.globalAlpha=1-i/32;
    dot(c,-49-i*3,7+Math.sin(i*.32+t*3)*i*.25,1.7*noise(i),amber);
  }
  c.globalAlpha=1;
  // Parcels, curved body, rail and runners.
  rect(c,-49,-12,16,14,'#53b8a6'); rect(c,-43,-12,3,14,amber);
  rect(c,-33,-20,17,21,'#c73d32'); rect(c,-26,-20,3,19,snow);
  rect(c,-16,-11,11,13,amber);
  shape(c,'#a5272c',[-60,-9,-41,0,-12,0,3,-7,-6,9,-45,9]);
  shape(c,amber,[-60,-9,-41,0,-12,0,3,-7],2);
  shape(c,amber,[-36,9,-39,14,-14,14,-17,9],1.6);
  shape(c,'#fff0b0',[-51,14,-5,14,3,11,5,7],2);
  for(let i=0;i<2;i++) {
    const phase=t*6+i*2.4, lift=3*Math.sin(phase);
    c.save(); c.translate(25+i*45,lift);
    const coat='#eaba83';
    shape(c,'#ffd496',[i?-30:-22,-5-lift,-11,0,7,-4],1);
    for(let k=0;k<4;k++) {
      const joint=k<2?-8:7, reach=8*Math.sin(phase+k*Math.PI);
      shape(c,coat,[joint,1,joint+reach*.45,6,joint+reach,11+lift*.5],2.2);
    }
    shape(c,coat,[-14,-8,-8,-5,6,-6,10,-16,14,-16,10,1,6,4,-8,3]);
    dot(c,13,-15,4,coat);
    shape(c,coat,[14,-17,20,-14,15,-12]);
    dot(c,19,-14,1.7,'#ff6752');
    shape(c,amber,[8,-7,11,-6],2.7);
    shape(c,coat,[12,-17,6,-22,4,-27],1.4);
    shape(c,coat,[2,-23,6,-22,8,-26],1.4);
    c.restore();
  }
  c.restore();
}

// A fixed drawing and a few anchors for the moving lights and smoke.
export function winterVillage(c,w,h) {
  const portrait=w/h<.94;
  const baseline=h*(portrait?.834:.866);
  const unit=Math.min(w/(portrait?460:840),h/700,2);
  const homes=[], bulbs=[], chimneys=[];
  const glint=(x,y,r,color)=>bulbs.push({x,y,r,color});
  const roofLights=['#ffd880','#ff947e','#74f5d1','#fff5c3'];
  function cottage(x,y,s,paint,tower=false,flip=1,loft=false) {
    c.save(); c.translate(x,y); c.scale(s*flip,s);
    c.lineJoin='round'; c.lineCap='round';
    const timber='#1a2137';
    // Some houses have a second floor and a timber balcony.
    if(loft) {
      rect(c,-33,-40,82,40,'#472d3a');
      for (let k=0;k<5;k++) {
        rect(c,-26+k*15,-21,8,12,amber);
        rect(c,-23+k*15,-21,1,12,night);
      }
      rect(c,-38,-27,91,5,snow);
      c.translate(0,-29); y-=29*s;
    }
    shape(c,'#243047',[12,-42,49,-35,49,0,12,0]);
    shape(c,paint,[-33,0,-33,-41,-8,-65,18,-41,18,0]);
    for(let j=0;j<6;j++) rect(c,-33,-36+j*6,51,1.3,'#201e345a');
    rect(c,-14,-21,12,21,timber);
    rect(c,-12,-19,8,7,'#f9b359');
    rect(c,-16,-23,16,3,snow);
    const windows=[];
    for(const wx of [-24,8,27,41]) {
      const wy=wx>15?-23:-27;
      rect(c,wx-5,wy-1,10,15,timber);
      rect(c,wx-4,wy,8,11,'#eb924a');
      rect(c,wx-6,wy+12,12,2,snow);
      windows.push([wx,wy]);
    }
    dot(c,-8,-42,5,timber); dot(c,-8,-42,3.8,amber);
    shape(c,timber,[-9,-70,24,-70,58,-34,19,-34]);
    shape(c,'#86abc9',[-9,-73,25,-73,58,-37,19,-37]);
    shape(c,snow,[-9,-73,25,-73,32,-66,2,-65]);
    shape(c,timber,[-40,-36,-8,-69,22,-36],9);
    shape(c,snow,[-41,-39,-8,-73,23,-39,56,-39],6);
    if(!tower) {
      rect(c,22,-80,9,24,'#854235'); rect(c,20,-82,13,5,timber);
      rect(c,19,-85,15,4,snow);
      chimneys.push({x:x+flip*26*s,y:y-85*s,s});
    }
    for(let i=0;i<11;i++) {
      const bx=-38+i*6,by=-31-Math.min(i,10-i)*6.3;
      glint(x+flip*bx*s,y+by*s,1.62*s,roofLights[i%4]);
    }
    if(tower) {
      rect(c,10,-112,26,69,'#d1b3a5');
      rect(c,27,-112,9,69,'#876882');
      rect(c,7,-112,33,5,timber);
      rect(c,7,-87,33,4,timber);
      rect(c,15,-103,8,12,timber); dot(c,19,-103,4,timber);
      rect(c,16,-103,6,11,amber); dot(c,19,-103,3,amber);
      shape(c,'#143653',[2,-110,23,-170,44,-110]);
      shape(c,'#a8cddd',[2,-110,23,-170,16,-110]);
      rect(c,1,-113,44,4,snow); star(c,23,-173,7);
      glint(x+23*s,y-173*s,3*s,amber);
      dot(c,23,-71,9,timber); dot(c,23,-71,7,'#ffdea2');
    }
    homes.push({x,y,s,windows,flip,tower});
    c.restore();
  }

  mountains(c,w,h);
  const hill=(x)=>baseline+unit*14*Math.sin(x/w*10);
  for(let x=0;x<w;x+=3) rect(c,x,hill(x)-8,4,h,'#8eacc8');
  const treeX=w*(portrait?.79:.76), treeY=hill(treeX)+10*unit;
  // Anchor the tower and decorated spruce on opposite sides of the clock.
  const spire=w*.17;
  const count=Math.min(32,Math.floor(w/(103*unit)));
  for(let i=0;i<count;i++) {
    const x=(i+.48)*w/count;
    if(Math.abs(x-spire)<76*unit || Math.abs(x-treeX)<74*unit) continue;
    if(!portrait && (i%5===3 || x<unit*52 || w-x<unit*52)) {
      for(let j=0;j<3;j++) fir(c,x+(j-1)*23*unit,hill(x),unit*(62+noise(j+15)*67),'#14344a','#6492ac');
      continue;
    }
    cottage(x,hill(x),unit*(.70+noise(i)*.25),['#773e40','#934637','#395369','#804c39'][i%4],false,i%2?-1:1,!portrait && i%3===0);
  }
  cottage(spire,hill(spire),unit*1.03,'#9b5848',true);
  const treeSize=unit*(portrait?174:199);
  fir(c,treeX,treeY,treeSize,'#083d43','#407979');
  star(c,treeX,treeY-treeSize,unit*13);
  glint(treeX,treeY-treeSize,unit*4,amber);
  for(let j=0;j<5;j++) {
    const n=4+j*2;
    for(let i=0;i<=n;i++) {
      const u=i/n-.5;
      glint(treeX+u*treeSize*(.105+j*.063),treeY-treeSize*(.79-j*.14+.25*u*u),unit*2.15,roofLights[(i+j)%4]);
    }
  }
  for(let i=0;i<10;i++) {
    const x=w*(i<5?noise(i)*.081:1-noise(i)*.085);
    fir(c,x,baseline+33*unit,unit*(65+noise(17+i)*107),'#0c2940','#688ead');
  }
  for(let j=0;j<2;j++) {
    const pts=[0,h];
    for(let x=0;x<w+6;x+=6) pts.push(x,baseline+unit*(6+32*j+12*Math.sin(x/w*10+j*3)));
    shape(c,j?'#42648b':'#afcce3',[...pts,w,h]);
  }
  // A winding path and a continuous foreground ridge.
  const banks=[[],[]], edge=[0,h];
  for(let i=0;i<=36;i++) {
    const u=i/36, x=w*.49+Math.sin(u*6)*unit*54, y=baseline+unit*(6+116*u);
    banks[0].push(x-unit*(3+30*u),y); banks[1].unshift(x+unit*(3+30*u),y);
  }
  shape(c,'#f3fcff77',[...banks[0],...banks[1]]);
  for(let x=0;x<w+4;x+=3) {
    const y=baseline+unit*(92+23*Math.cos(x/w*7));
    edge.push(x,y);
    if(x%15===0 && Math.abs(x/w-.5)>.15)
      fir(c,x,y+12*unit,unit*(23+noise(x)*56),'#112944','#385776');
  }
  shape(c,night,[...edge,w,h]);
  let flight=-Infinity, nextFlight=17;
  return function illuminate(ctx,t,now,events,audio,towerTime) {
    const music=brightness(audio);
    const wave=x=>lightWave(x,w,now,events);
    if(now && t-flight>8 && (t>=nextFlight || events.some(e=>e.y<h*.68 && now-e.start<.2))) {
      flight=t; nextFlight=t+39;
    }
    if(now) sleigh(ctx,w,h,(t-flight)/8,t);
    ctx.save();
    for(const {x,y,s} of chimneys) {
      for(let j=0;j<8;j++) {
        const a=(t*.22+j/8+noise(x))%1;
        ctx.globalAlpha=.13*(1-a);
        dot(ctx,x+s*(a*27+Math.sin(7*a+t+x)*a*12),y-s*a*64,s*(5+12*a),'#e1eeff');
      }
    }
    for(const {x,y,s,windows,flip,tower} of homes) {
      const warm=wave(x);
      ctx.save(); ctx.translate(x,y); ctx.scale(s*flip,s);
      if(tower && towerTime) {
        ctx.globalAlpha=1;
        const minute=towerTime.getMinutes()+towerTime.getSeconds()/60;
        const hour=towerTime.getHours()+minute/60;
        shape(ctx,night,[23+Math.sin(hour*Math.PI/6)*4,-71-Math.cos(hour*Math.PI/6)*4,
          23,-71,23+Math.sin(minute*Math.PI/30)*6,-71-Math.cos(minute*Math.PI/30)*6],1.55);
      }
      ctx.globalAlpha=.25+.18*music+.36*warm;
      halo(ctx,-8,0,34,amber);
      for(const [wx,wy] of windows) {
        ctx.globalAlpha=.18+.4*music+.42*warm;
        halo(ctx,wx,wy+6,21,amber);
        ctx.globalAlpha=.48+.22*music+.3*warm;
        rect(ctx,wx-4,wy,8,11,'#fff2ad');
        ctx.globalAlpha=1;
        rect(ctx,wx-.6,wy,1.2,12,'#713124'); rect(ctx,wx-4,wy+5,8,1,'#713124');
      }
      ctx.restore();
    }
    for(const {x,y,r,color} of bulbs) {
      const warm=wave(x), shimmer=.5+.5*Math.sin(2*t+x*.045+y*.12);
      ctx.globalAlpha=clamp(.18+.21*shimmer+.35*music+warm*.47);
      halo(ctx,x,y,r*(3.5+music*1.6+warm*3.4),color);
      ctx.globalAlpha=clamp(.53+.22*shimmer+.4*music+warm);
      dot(ctx,x,y,r*(1+music*.3+warm*.55),warm>.65?'#fffbd9':color);
    }
    ctx.restore();
  };
}
