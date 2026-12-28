// Runs every scene with flat and with curved doors and compares the places of all things. The fields are solved separately for each surface.
const {mk,LIB}=require('../src/load.js');const F=global.Field,{add}=F;const no=v=>Math.hypot(...v);
const bend=+(process.argv[2]||Math.PI/2),T=+(process.argv[3]||10),only=(process.argv[4]||'').split(',').filter(Boolean),N=+(process.env.N||1);
for(const L of LIB){if(only.length&&!only.includes(L.id))continue;const S=[0,bend].map(b=>{const W=mk();L.set(W);for(const E of W.emitters)delete E.shape;W.bend=b;W.fine=true;W.begin();return W});
let first=null,out=[],who='',m=0,t0=Date.now(),lens=0;
for(let i=1;i<=60*T;i++){for(const W of S)for(let j=0;j<N;j++)W.step(1/60/N,1);const [A,B]=S;if(A.balls.length!=B.balls.length){console.log('  count',A.balls.length,B.balls.length,i/60);break}
let d1=0;A.balls.forEach((p,j)=>{if(p.gone)return;const q=B.balls[j];if(B.out(q.x).length)lens++;const X=A.room(p)[0],Y=B.room(q)[0],d=Math.min(no(add(X,Y,-1)),no(add(A.pass(0,X),Y,-1)),no(add(A.pass(1,X),Y,-1)));if(d>d1)d1=d,who=j});if(d1>.02&&first==null)first=(i/60).toFixed(2)+' bead '+who;if(d1>m)m=d1;if(i%60==0)out.push(d1.toExponential(0))}
console.log(L.id.padEnd(10),'cut',S[1].cut.toFixed(2),'in lens',lens,'>2cm at',first,'max',m.toExponential(1),'|',out.join(' '),(Date.now()-t0)+'ms')}
