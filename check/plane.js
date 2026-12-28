// Compares the 2D field for straight and bulging openings, and the accelerations on both sides of an opening.
const P=require('../src/plane.js');const {add,sc,mul,con,dot,rot,no}=P;
const g=[{c:[-2.6,.4],e:rot(0),V:[0,-5],a:[0,9]},{c:[.1,-1.6],e:rot(-Math.PI/4),V:[0,0],a:[0,0]}],G=[0,-9.8];
const still=g.map(m=>({...m,V:[0,0],a:[0,0]}));
const pts=[[1,1],[-2.5,2],[-2.4,-.4],[3,-3],[0,0],[-1.45,.5],[-2.6,.41]];
for(const [n,m] of [['still',still],['moving',g]]){const f=[0,1,-1,.5].map(h=>P.solve(m,h,G));
 console.log(n);for(const x of pts)console.log(' ',x.join(),f.map(q=>P.at(q,x).map(v=>v.toFixed(7)).join()).join(' | '));
 // across the opening: acceleration relative to each mouth must agree
 for(const [h,F] of [[0,f[0]],[1,f[1]]]){let w=0;for(const {y,n:nn} of P.points(h)){if(Math.abs(y[0])>.95)continue;const p=add(m[0].c,mul(m[0].e,add(y,nn,1e-7))),q=add(m[1].c,mul(m[1].e,add(y,nn,-1e-7)));
 const a=mul(add(P.at(F,p),m[0].a,-1),con(m[0].e)),b=mul(add(P.at(F,q),m[1].a,-1),con(m[1].e));w=Math.max(w,no(add(a,b,-1)))}console.log('  opening',h,'largest mismatch of the acceleration',w.toExponential(1))}}
let t=performance.now();for(let i=0;i<300;i++)P.solve(g,0,G);console.log('solve ms',((performance.now()-t)/300).toFixed(3));const F=P.solve(g,0,G);t=performance.now();for(let i=0;i<1e6;i++)P.pullAt(F,i%7-3,i%5-2.2);console.log('per point us',((performance.now()-t)/1e6*1e3).toFixed(3));
// the tide must be the same number on both sides of the opening of an accelerating portal
{const F=P.solve(g,0,G);let w=0,j=0;for(const {y} of P.points(0)){if(Math.abs(y[0])>.95)continue;const [p,q]=[1,-1].map((s,k)=>add(g[k].c,mul(g[k].e,[y[0],s*1e-7])));const a=P.tide(F,p),b=P.tide(F,q);w=Math.max(w,Math.abs(a-b)/a);j=Math.max(j,Math.abs(no(P.at(F,p))-no(P.at(F,q))))}
const e=1e-5,x=[1,1],n=no(add(P.at(F,[1+e,1]),P.at(F,x),-1))/e;console.log('opening of an accelerating portal: strength of the pull jumps by up to',j.toFixed(1)+', tide by up to',(100*w).toFixed(4)+'%','| tide',P.tide(F,x).toFixed(6),'from neighbours',n.toFixed(6))}
