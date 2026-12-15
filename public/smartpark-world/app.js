var{cos:Zn,sin:Nn,PI:Xp,round:dt,min:Mn,max:ht,abs:sn,floor:Ii,hypot:Yp}=Math,vr=Xp/180,Jn=(n,e,t)=>ht(e,Mn(t,n));function Uo(n){return n.sort((e,t)=>e-t),n[n.length>>1]??0}function Ff(n,e,t,r,i){return[t+n*Zn(i)-e*Nn(i),r+n*Nn(i)+e*Zn(i)]}function tc(...n){if(!n.every(Number.isFinite))throw new TypeError("Expected finite coordinates and dimensions")}function Xr(n,e,t,r,i="manual"){let[s,o]=n,[a,l]=e;tc(s,o,a,l,t,r);let c=Yp(a-s,l-o);if(!Number.isInteger(t)||t<1||t>1e4||c===0||r<=0)throw new RangeError("Invalid row dimensions");let u=Math.atan2(l-o,a-s),d=c/t,f=Array.from({length:t},(h,g)=>{let x=(m,p)=>Ff(d*(g+m),p*r,s,o,u);return{center:x(.5,0),polygon:[x(0,-.5),x(1,-.5),x(1,.5),x(0,.5)],width:d,depth:r,angle:u/vr,source:i,status:"unknown"}});return{angle:u/vr,spaces:f}}function Zp(n,e,t,r=[]){let i=0;return t=t.filter(s=>s.spaces.length).map((s,o)=>{let a="R"+(o+1);return{...s,id:a,spaces:s.spaces.map((l,c)=>(i++,{...l,id:a+"-"+(c+1)}))}}),{version:1,width:n,height:e,count:i,rows:t,diagnostics:r}}function Jp({data:n,width:e,height:t}){if(!Number.isInteger(e)||!Number.isInteger(t)||e<1||t<1||n?.length!==4*e*t)throw new TypeError("Expected 8-bit RGBA pixels");let r=new Uint8Array(e*t);for(let i=0;i<r.length;i++)r[i]=n[i*4]*77+n[i*4+1]*150+n[i*4+2]*29>>8;return r}function $p(n,e,t){let r=[],i=ht(1,Ii(Math.sqrt(e*t/5e5)));for(let s=5;s<t-5;s+=i)for(let o=5;o<e-5;o+=i){let a=s*e+o;n[a]-Mn(ht(n[a-2],n[a+2]),ht(n[a-2*e],n[a+2*e]))>=4&&r.push(a)}return r}function Kp(n,e,t){let r=$p(n,e,t);if(r.length<20)return[];let i=[],s=ht(1,r.length/6500);function o(l){let c=l*vr,u=[];for(let f of[-8,-5,-2,2,5,8]){let h=-Nn(c)*f,g=Zn(c)*f,x=m=>dt(h+m*Zn(c))+dt(g+m*Nn(c))*e;u.push([x(0),x(-2.5),x(2.5)])}let d=0;for(let f=0;f<r.length;f+=s){let h=r[Ii(f)];if(h<10*e||h>=n.length-10*e||h%e<10||h%e>=e-10)continue;let g=0,x=0;for(let[m,p,M]of u){let _=n[h+m]-ht(n[h+p],n[h+M]);_>2&&(x++,g+=Mn(_,22))}x>=3&&(d+=g*(x-2))}return d}for(let l=0;l<180;l+=2)i.push({angle:l,score:o(l)});i.sort((l,c)=>c.score-l.score);let a=[];for(let l of i){if(!l.score||l.score<.4*i[0].score||a.length===3)break;a.every(c=>sn(Nn((l.angle-c)*vr))>.38)&&a.push(l.angle>90?l.angle-180:l.angle)}return a}function Fo(n,e,t,r){let i=r*vr,s=Zn(i),o=Nn(i),a=Math.ceil(sn(s)*e+sn(o)*t),l=Math.ceil(sn(o)*e+sn(s)*t),c=(d,f)=>Ff(d-a/2,f-l/2,e/2,t/2,i),u=new Uint8Array(a*l);for(let d=0;d<l;d++){let[f,h]=c(0,d);for(let g=d*a,x=g+a;g<x;g++,f+=s,h+=o){if(f<0||h<0||f>=e-1||h>=t-1)continue;let m=Ii(f),p=Ii(h),M=p*e+m,_=f-m,v=h-p;u[g]=dt((n[M]*(1-_)+n[M+1]*_)*(1-v)+(n[M+e]*(1-_)+n[M+e+1]*_)*v)}}return{lum:u,W:a,H:l,back:c}}function If({lum:n,W:e,H:t},r){let i=new Float32Array(n.length),s=new Float32Array(n.length+e);for(let o=0;o<t;o++)for(let a=r;a<e-r;a++){let l=o*e+a;i[l]=Jn(n[l]-ht(n[l-r],n[l+r])-1,0,32)}for(let o=r;o<e-r;o++)for(let a=o;a<n.length;a+=e){let l=i[a];if(l>0){let c=0;for(let u=-3;u<=3;u++)i[a+u*e]>1.5&&c++;l*=c>=5?1:c>=4?.43:.07}s[a+e]=s[a]+l}return{ridge:i,prefix:s}}function Lf({W:n,H:e},t,r,i){let s=new Float64Array(i*2+5);for(let c=0;c<e-12;c+=5)for(let u=3;u<n-4;u++){let d=c*n+u,f=t[d+n*12]-t[d];if(!(f<26))for(let h=0;h<Mn(n-u,s.length);h++){let g=t[d+h+n*12]-t[d+h];g>=18&&(s[h]+=Mn(f,180)*Mn(g,180))}}if(!s[0])return 0;let o=c=>{let u=ht(2,dt(c*.29));return(s[c]-(s[c-u]+s[c+u])*.5)/s[0]},a=.065,l=0;for(let c=r;c<=i;c++){if(s[c]<s[c-1]||s[c]<s[c+1])continue;let u=o(c)+.3*(s[c*2]-(s[c*2-3]+s[c*2+3])/2)/s[0];if(u>a*(l&&c>l*1.75?1.55:1)){a=u;let d=s[c-1],f=s[c],h=s[c+1];l=c+Jn(.5*(d-h)/(d-2*f+h||1),-.5,.5)}}return l}function jp(n,e,t,r,i){let s=r*vr,o=Zn(s),a=Nn(s),l=[],c=ht(1,dt(Math.sqrt(e*t/38e4))),u=dt(o*2.5)+e*dt(a*2.5);for(let h=4;h<t-4;h+=c)for(let g=4;g<e-4;g+=c){let x=h*e+g;n[x]-ht(n[x-u],n[x+u])>4&&l.push([g,h])}let d=0,f=r;for(let h=-16;h<=16;h++){let g=(r+h*.25)*vr,x=Zn(g),m=Nn(g),p=dt(2.5*x)+e*dt(2.5*m),M=0;for(let _=0;_<l.length;_+=ht(1,Math.ceil(l.length/8e3))){let[v,T]=l[_],w=0;for(let C=-4;C<=4;C++){let P=dt(v-m*C*i*.32),y=dt(T+x*C*i*.32);if(P<4||P>=e-4||y<4||y>=t-4)continue;let S=P+y*e;w+=Jn(n[S]-ht(n[S-p],n[S+p])-1,0,14)}M+=w*w}M>d&&(d=M,f=r+h*.25)}return f}function No({W:n,H:e},t,r,i){let s=Jn(dt(r-i),0,e),o=Jn(dt(r+i),0,e),a=new Float32Array(n);for(let l=0;l<n;l++)a[l]=(t[o*n+l]-t[s*n+l])/(o-s||1);return a}function Qp(n,e,t){let r=[],i=ht(1,dt(.31*e));for(let s=2;s<n.length-2;s++){if(n[s]<t)continue;let o=!0;for(let a=1;a<=i;a++)if(n[s-a]>=n[s]||n[s+a]>n[s]){o=!1;break}o&&r.push({x:s+Jn(.5*(n[s-1]-n[s+1])/(n[s-1]+n[s+1]-2*n[s]||1),-.5,.5),v:n[s]})}return r}function nc(n,e,t,r,i){let s=Qp(n,e,t),o=[];for(let a=0;a<s.length;a++){if(s[a].used)continue;let l=[s[a]],c=e,u=a;for(;u<s.length-1;){let h=0,g=-1,x=0;for(let m=u+1;m<s.length;m++){let p=s[m].x-s[u].x;if(p>2.19*e)break;let M=dt(p/c);if(M!==1&&!(i&&M===2))continue;let _=sn(p-M*c)/c;if(_>.2||sn(p/M-e)>.21*e)continue;let v=(1-_*4)*Mn(12,s[m].v)/(M===2?4:1);v>h&&(h=v,g=m,x=M)}if(g===-1)break;x===2&&l.push({x:(s[u].x+s[g].x)/2,v:0}),l.push(s[g]),u=g,c=(s[u].x-s[a].x)/(l.length-1)}let d=l.filter(h=>h.v);if(l.length<=r||d.length<r+1||d.length<l.length*.74)continue;for(let h of d)h.used=!0;let f=(l.at(-1).x-l[0].x)/(l.length-1);l.filter((h,g)=>sn(h.x-l[0].x-f*g)>.24*e).length>l.length*.35||o.push({seq:l,seen:d,dx:f,x:l[0].x,end:l.at(-1).x,strength:Uo(d.map(h=>h.v))})}return o}function em(n,e,t,r){let{W:i,H:s}=n,{prefix:o}=e,{contrast:a,minSpaces:l,depthRatio:c,bridge:u}=r,d=[],f=ht(2,dt(t*.36));for(let g=f;g<s;g+=f){let x=No(n,o,g,t*.64);for(let m of nc(x,t,a,l,u))d.push({...m,y:g,score:m.seen.length*Math.sqrt(m.strength)})}d.sort((g,x)=>x.score-g.score);let h=[];for(let g of d){let w=function(L){let U=ht(1,dt(t*.13)),O=ht(0,L-U),k=Mn(L+U+1,s);return q=>q>=0&&q<i?(o[k*i+q]-o[O*i+q])/(k-O):0},P=function(L){let U=p;for(let O=p;O>=0&&O<s&&sn(p-O)<v*2.34&&(T(O)>=C&&(U=O),!(sn(O-U)>_*.32));O+=L);return U},{x,end:m,y:p,seen:M,dx:_}=g,v=_*c;if(h.some(L=>sn(p-L.y)<v*.53&&Mn(m,L.end)-ht(x,L.x)>.55*(m-x)))continue;let T=L=>{if(L<0||L>=s)return 0;let U=0,O=w(L);for(let{x:k}of M){let q=dt(k);U+=Jn(ht(O(q),O(q-1)*.85,O(q+1)*.85)-.45*(O(q+dt(t*.35))+O(q-dt(t*.35))),0,12)}return U/M.length},C=ht(a*.55,Mn(g.strength*.29,3.5)),y=P(-1),S=P(1),E=S-y+1;if(E<v*.62||E>v*2.6)continue;let D=E>v*1.5?2:1;for(let L=0;L<D;L++){let U=y+(L+.5)*E/D,O=Jn(E/D,.82*v,v*1.13),k=No(n,o,U,O*.4),q=g.seq.map(({x:fe})=>{let Te=ht(1,dt(t*.14)),De=0;for(let X=-Te;X<=Te;X++)De=ht(De,k[dt(fe)+X]||0);return De}),H=[];for(let fe=dt(x);fe<m;fe++)H.push(k[fe]);let ne=Uo(H);if(Uo([...q])<ht(a,ne*2.8+1.2)||q.length<=9&&Uo([...q])<ht(a*1.3,ne*3.1+2))continue;let ue=q.filter(fe=>fe>=a*.83).length;ue<l+1||ue<q.length*.68||h.push({...g,y:U,depth:O,lines:q})}}return h}function Df(n,e,t){let r=!1;for(let i=0,s=n.length-1;i<n.length;s=i++){let[o,a]=n[i],[l,c]=n[s];a>t!=c>t&&e<(l-o)*(t-a)/(c-a)+o&&(r=!r)}return r}function Uf(n,e){let t=e.center[0]-n.center[0],r=e.center[1]-n.center[1],i=n.angle*vr;return sn(t*Zn(i)+r*Nn(i))<n.width*.67&&sn(r*Zn(i)-t*Nn(i))<n.depth*.62}function Nf(n,e={}){let{width:t,height:r}=n,i={minWidth:7,maxWidth:72,minSpaces:4,contrast:3.5,depthRatio:2.08,bridge:!0,...e},{minWidth:s,maxWidth:o,minSpaces:a,contrast:l,depthRatio:c,region:u}=i;if(tc(s,o,a,l,c),s<5||o<s||o>512||!Number.isInteger(a)||a<2||l<=0||c<=0)throw new RangeError("Invalid detector options");if(e.widthPx!=null&&!(e.widthPx>=5&&e.widthPx<=512))throw new RangeError("Invalid widthPx");if(u&&u.length<3)throw new RangeError("Region needs at least three points");let d=Jp(n);if(u)for(let p=0;p<r;p++)for(let M=0;M<t;M++)Df(u,M,p)||(d[p*t+M]=0);let f=i.angles??Kp(d,t,r),h=[],g=[];for(let p of f){tc(p);let M=Fo(d,t,r,p),_=i.widthPx??Lf(M,If(M,2).prefix,Math.ceil(s),Ii(o));if(!_){h.push({angle:p,widthPx:null,reason:"No regular spacing"});continue}i.angles||(p=jp(d,t,r,p,_),M=Fo(d,t,r,p));let v=If(M,Jn(dt(.137*_),2,6));_=i.widthPx||Lf(M,v.prefix,Math.ceil(s),Ii(o))||_;let T=em(M,v,_,i);h.push({angle:p,widthPx:_,bands:T.length});for(let w of T){let{x:C,y:P,end:y,depth:S,lines:E,seq:D}=w,L=Xr(M.back(C,P),M.back(y,P),D.length-1,S,"detected");L.spaces.forEach((U,O)=>{let k=Mn(E[O],E[O+1]);(!D[O].v||!D[O+1].v||k<l*.8)&&(U.source="inferred"),U.support=Number(k.toFixed(2))}),g.push({row:L,score:w.score})}}let x=[],m=[];for(let{row:p}of g.sort((M,_)=>_.score-M.score)){let _=function(){M.length>=a&&(x.push({angle:p.angle,spaces:M}),m.push(...M)),M=[]},M=[];for(let v of p.spaces)v.polygon.some(([T,w])=>T<0||T>t||w<0||w>r)||u&&!Df(u,...v.center)||m.some(T=>Uf(v,T)||Uf(T,v))||!i.bridge&&v.source==="inferred"?_():M.push(v);_()}return x.sort((p,M)=>p.spaces[0].center[1]-M.spaces[0].center[1]),Zp(t,r,x,h)}var $n=[-83.37013,42.49282],Bf=[[-83.385,42.501],[-83.355,42.501],[-83.355,42.485],[-83.385,42.485]];function Ft([n,e],t){let r=!1;for(let i=0,s=t.length-1;i<t.length;s=i++){let[o,a]=t[i],[l,c]=t[s];a>e!=c>e&&n<(l-o)*(e-a)/(c-a)+o&&(r=!r)}return r}function Bo(n){let e=n.length-1;return[0,1].map(t=>n.slice(0,e).reduce((r,i)=>r+i[t],0)/e)}var Sr=(n,e,t={})=>({type:"Feature",geometry:{type:n,coordinates:e},properties:t}),Jt=n=>({type:"FeatureCollection",features:n}),Kn=(n,e)=>Sr("Polygon",[n],e),tm=(n,e)=>[+(-83.385+(n+945)/133e3).toFixed(8),+(42.501-(e+1060)/180500).toFixed(8)];function Of(n){let e,t;function r(s){e=n.find(o=>o.name===s),t=0,e.spaces=[]}function i(s,o,a,l,c=!1){let u=Math.hypot(a-s,l-o),d=(o-l)/u,f=(a-s)/u;for(let h of c?[-4.4,4.4]:[0]){let g=Xr([s+h*d,o+h*f],[a+h*d,l+h*f],Math.max(1,Math.round(u/4.56)),8.7,"inferred");t++,g.spaces.forEach((x,m)=>{let p=x.polygon.map(M=>tm(...M));p.every(M=>Ft(M,e.ring))&&(p.push(p[0]),e.spaces.push(Kn(p,{lot:e.id,id:e.id+"-R"+t+"-"+(m+1),status:"unknown",source:"calibrated row estimate"})))})}}r("East crescent"),i(1469,82,1554,46);for(let s of[[1444,124,1567,69],[1437,159,1557,107],[1430,195,1540,147],[1434,228,1540,183],[1444,259,1548,215],[1454,290,1562,244],[1466,319,1577,273],[1479,349,1596,300],[1492,378,1613,326],[1508,405,1633,353]])i(...s,!0);i(1534,423,1634,381);for(let[s,o,a]of[["Lot 1A",1819,411],["Lot 1B",1748,414],["Lot 1C",1677,416]])r(s),i(o,a,o+18,a+73),i(o+25,a,o+43,a+75,!0),i(o+50,a-4,o+68,a+70,!0);r("Lot 5"),i(1197,428,1286,393),i(1177,461,1293,414,!0),i(1166,499,1302,444),r("Lot 4"),i(1171,510,1370,431),i(1184,538,1373,462,!0),i(1219,557,1363,500,!0),i(1247,567,1333,534),r("West annex"),i(621,501,599,565),r("Lot 6"),i(533,479,588,485);for(let s=0;s<2;s++)i(537+s*27,503,516+s*27,573,!0);i(599,504,573,580),r("Lot 7"),i(441,454,499,473);for(let[s,o,a,l]of[[438,479,495,497],[426,506,486,525],[413,533,478,554],[392,556,471,582]])i(s,o,a,l,!0);i(378,614,466,608),i(410,493,397,521),i(393,529,368,563),r("West lot"),i(283,408,376,430),i(172,420,143,552);for(let[s,o,a,l]of[[188,415,259,431],[184,442,251,458],[177,472,245,487],[171,501,238,516],[164,532,231,546],[276,435,374,460],[268,464,358,486],[261,494,340,513],[254,523,323,539],[246,551,302,564],[239,580,274,589]])i(s,o,a,l,!0);return i(157,558,215,572),i(391,456,371,499),i(363,512,340,546),i(334,554,310,583),i(301,593,265,613),n}var{min:Mr,max:Nt,round:$t,abs:At}=Math;function kf({data:n,width:e,height:t},r,i,s){let o=new Uint8Array(e*t);for(let l=0;l<o.length;l++)o[l]=(n[4*l]*3+n[4*l+1]*6+n[4*l+2])/10;let a=[];for(let{angle:l,widthPx:c}of r){let w=function(y,S){let E=0,D=0,L=Nt(1,$t(u*.072));function U(fe){let Te=S,De=y,X=y;for(let re=S;re>0&&re<m&&At(re-S)<u*4.7;re+=fe){let Se=0,oe=De,Pe=$t(De)-L,Ie=$t(De)+L;for(let Me=Pe;Me<=Ie;Me++){let Oe=M[re*x+Me]-At(Me-De)*2;Oe>Se&&(oe=Me,Se=Oe)}if(Se>0){if(De+=.45*(oe-De),At(De-y)>.29*u)break;Te=re,X=De,E+=Se,D++}if(At(Te-re)>.21*u)break}return[X,Te]}let[O,k]=U(-1),[q,H]=U(1),ne=H-k+1;if(ne<u*1.25||ne>u*4.85||D/ne<(s==="strict"?.78:.6))return[];let ue=ne>u*2.92?2:1;return Array.from({length:ue},(fe,Te)=>{let De=(Te+.5)/ue;return{x:O+(q-O)*De,y:k+(H-k)*De,strength:E/ne,depth:ne/ue}})},C=function(y,S,E){for(let D of[-1,1]){let L=-1/0,U=0;for(let O=$t(S-.68*E);O<=S+.68*E;O++){let k=0,q=0;for(let H=-$t(.31*E);H<=.31*E;H++)M[(O+H*D)*x+$t(y)+H]&&k++,q++;k>=.58*q&&O-L>.2*E&&(L=O,U++)}if(U>=2)return!0}return!1},u=c/i;if(!(u>=12&&u<=130))continue;let d=At(Math.cos(l*Math.PI/180)),f=At(Math.sin(l*Math.PI/180));if(Math.ceil(d*e+f*t)*Math.ceil(d*t+f*e)>145e5)continue;let h=Fo(o,e,t,l),{lum:g,W:x,H:m,back:p}=h;if(x*m>145e5)continue;let M=new Uint8Array(x*m),_=new Float32Array(x*(m+1)),v=Nt(2,$t(u*.12)),T=s==="strict"?16:s==="faint"?6:10;for(let y=0;y<m;y++)for(let S=v;S<x-v;S++){let E=y*x+S,D=g[E]-Nt(g[E-v],g[E+v]);M[E]=D>=T?Mr(24,D):0,_[E+x]=_[E]+M[E]}let P=Nt(2,$t(u*.37));for(let y=P;y<m;y+=P){let S=No(h,_,y,u*.54);for(let{seq:E}of nc(S,u,T*.55,s==="strict"?5:2,!1)){let D=E.map(L=>w(L.x,y));for(let L=1;L<D.length;L++)for(let U of D[L-1])for(let O of D[L]){let k=O.x-U.x,q=(O.x+U.x)/2,H=(O.y+U.y)/2;if(k<u*.85||k>u*1.15||At(U.y-O.y)>u*.41)continue;let ne=Mr(U.strength,O.strength),ue=ne+Mr(E.length,10)*.45-At(U.y-O.y)/u*14-At(k-u)/u*18,fe=Mr(1.8*u,(U.depth+O.depth)/2*.96),Te=(De,X)=>p(q+De*k*.465,H+X*fe*.5);a.push({angle:l,score:ue,support:+ne.toFixed(2),center:p(q,H),polygon:[Te(-1,-1),Te(1,-1),Te(1,1),Te(-1,1)],width:k,depth:fe,source:C(q,H,k)?"inferred":"detected",status:"unknown"})}}}}return a.sort((l,c)=>c.score-l.score)}function zf({width:n,height:e,data:t},r,i,s,o){let a=(l,c)=>{if(l<0||c<0||l>=n||c>=e)return 0;let u=(Math.floor(c)*n+Math.floor(l))*4;return(t[u]*3+t[u+1]*6+t[u+2])/10};for(let{angle:l,widthPx:c}of s){let u=c/o;if(!(u>=12&&u<=130))continue;let d=l*Math.PI/180,f=Math.cos(d),h=Math.sin(d),g=r.filter(_=>_.angle===l&&_.source==="detected"),x=([_,v])=>[(_*f+v*h)/u,(v*f-_*h)/u],m=g.map(_=>x(_.center)),p=(_,v)=>[u*(f*_-h*v),u*(h*_+f*v)],M=[];for(let[_,v]of m)for(let T of[-1,1]){let w=m.filter(([L,U])=>At(U-v)<.58&&At(L-_)<6.35);if(!w.find(([L,U])=>At(L-_+T)<.22)&&w.length<3)continue;let P=w.filter(([L])=>T*(L-_)>.6).sort(([L],[U])=>T*(L-U))[0];if(P&&At(P[0]-_)<1.5)continue;let y=P?$t(At(P[0]-_)):7,S=P?(P[0]-_)/y:T;if(At(At(S)-1)>.11)continue;let E=w.filter(([L])=>T*(L-_)<-1.5).map(([L,U])=>T*(U-v)/(L-_)).sort((L,U)=>L-U),D=P?(P[1]-v)/y:E.length?Nt(-.12,Mr(.12,E[E.length>>1])):0;for(let L=1;L<y;L++){let ne=function(Ie){let Me=0;for(let Oe=-3;Oe<=3;Oe++){let Z=0;for(let ie=-10;ie<=10;ie++){let I=Ie*.5+Oe*.037,ye=ie*.077,ee=H(I-.14,ye),be=H(I+.14,ye),ce=0;for(let pe=-1;pe<=1;pe++)ce=Nt(ce,H(I+pe*.036,ye));let Fe=ce-Nt(ee,be);Fe>=7&&(Z+=Mr(1,Fe/14))}Me=Nt(Me,Z/21)}return Me},U=_+S*L,O=v+D*L,[k,q]=p(U,O),H=(Ie,Me)=>a(k+u*(Ie*f-Me*h),q+u*(Me*f+Ie*h)),ue=ne(-1),fe=ne(1),Te=Mr(ue,fe),De=Nt(ue,fe),X=0;for(let Ie of[-1,1]){let Me=0,Oe=-10;for(let Z=-12;Z<=12;Z++){let ie=0;for(let I=-5;I<=5;I++){let ye=I*.057,ee=Z*.055+Ie*ye;H(ye,ee)-Nt(H(ye-.13,ee),H(ye+.13,ee))>8&&ie++}ie>=6&&Z-Oe>=4&&(Me++,Oe=Z)}X=Nt(X,Me)}if(X>=2)break;let re=0;for(let Ie=-3;Ie<=3;Ie++){let Me=0;for(let Oe=-9;Oe<=9;Oe++){let Z=T*(.5+Ie*.05),ie=Oe*.08,I=H(Z-T*.15,ie),ye=H(Z,ie),ee=H(Z+T*.14,ie);(ye-I>10&&ye-ee>10||I-ee>23&&I>105&&ee>12)&&Me++}re=Nt(re,Me)}let Se=!P&&re>=10&&De>.55,oe=Te>.48&&De>.65||P&&Te>.31&&De>.54||Se;if(!oe&&!P&&(Te<.19||De<.45)&&!(re>=8&&De>.46))break;if(!oe&&P&&De<.26&&y>3)continue;let Pe=(Ie,Me)=>p(U+Ie*.415,O+Me*.79);if(M.push({angle:l,center:[k,q],width:u,depth:1.58*u,polygon:[Pe(-1,-1),Pe(1,-1),Pe(1,1),Pe(-1,1)],source:oe?"detected":"inferred",support:+(Te*21).toFixed(2),status:"unknown",evidence:Se?"curb":oe?"partial stripes":"row gap"}),!P&&!oe&&De<.52)break}}M.sort((_,v)=>v.support-_.support);for(let _ of M)_.source==="detected"&&i(_);for(let _ of M)_.source==="inferred"&&i(_)}}function Hf(n,e){let{width:t,height:r,data:i}=n,{angle:s,width:o,center:[a,l]}=e,c=s*Math.PI/180,u=Math.cos(c),d=Math.sin(c),f=(m,p)=>{let M=$t(a+m*u-p*d),_=$t(l+m*d+p*u);if(M<0||M>=t||_<0||_>=r)return 0;let v=(M+_*t)*4;return(i[v]*3+i[v+1]*6+i[v+2])/10},h=0,g=0;for(let m of[-1,1])for(let p=$t(o*.48);p<o*1.57;p++){let M=0,_=0;for(let T=-6;T<=6;T++){let w=T*.052*o,C=m*p,y=Nt(f(w,C),f(w,C-1),f(w,C+1))-Nt(f(w,C-o*.145),f(w,C+o*.145));y>=9&&(_++,M+=Mr(25,y))}let v=M-At(p/o-1.04)*105;_>=10&&v>h&&(g=m*(p-o*1.04),h=v)}if(!h||At(g)<1)return e;let x=([m,p])=>[m-d*g,p+u*g];return{...e,center:x(e.center),polygon:e.polygon.map(x)}}function Vf(n,e){let{width:t,height:r,data:i}=n,{angle:s,width:o,center:[a,l]}=e,c=s*Math.PI/180,u=Math.cos(c),d=Math.sin(c),f=(h,g)=>{let x=$t(a+o*(h*u-g*d)),m=$t(l+o*(h*d+g*u));if(x<0||x>=t||m<0||m>=r)return 0;let p=(x+m*t)*4;return(i[p]*3+i[p+1]*6+i[p+2])/10};for(let h of[-1,1]){let g=0,x=-20;for(let m=-16;m<=16;m++){let p=0;for(let M=-7;M<=7;M++){let _=M*.055,v=m*.05+_*h;if(At(v)>.85)continue;Nt(f(_,v),f(_,v+.025),f(_,v-.025))-Nt(f(_,v-.14),f(_,v+.14))>10&&p++}p>=8&&m-x>=5&&(g++,x=m)}if(g>=3)return!0}return!1}var nm=[-83.385,42.485,-83.355,42.501];function Ts([n,e],[t,r,i,s],o,a){return[t+n*(i-t)/o,s-e*(s-r)/a]}function Gf([n,e],[t,r,i,s],o,a){return[(n-t)*o/(i-t),(s-e)*a/(s-r)]}function Wf(n,e,t,r=nm){let i=n.map(x=>Gf(x,r,e,t)),s=i.map(x=>x[0]),o=i.map(x=>x[1]),a=Math.max(0,Math.floor(Math.min(...s))-7),l=Math.max(0,Math.floor(Math.min(...o))-7),c=Math.min(e,Math.ceil(Math.max(...s))+7),u=Math.min(t,Math.ceil(Math.max(...o))+7),[d,f]=Ts([a,l],r,e,t),[h,g]=Ts([c,u],r,e,t);return{x:a,y:l,width:c-a,height:u-l,bounds:[d,g,h,f]}}function Yr(n){if(!Array.isArray(n)||n.length!==4||!n.every(Number.isFinite)||n[0]<-180||n[2]>180||n[1]<-85||n[3]>85||n[0]>=n[2]||n[1]>=n[3])throw Error("Check the west, south, east and north edges.")}var Oo=(n,e)=>Math.min(e,Math.max(0,n));function rm({width:n,height:e,data:t},r,i,s,o){let a=new Float32Array(n*e);for(let f=0;f<a.length;f++){let[h,g,x]=[t[f*4],t[f*4+1],t[f*4+2]];a[f]=.38*h+.55*g+.07*x}let l=Math.max(3,Math.round(n/r*13)),c=new Float64Array((n+1)*(e+1)),u=c.slice();for(let f=0;f<e;f++){let h=0,g=0;for(let x=0;x<n;x++){let m=a[f*n+x],p=(f+1)*(n+1)+x+1;h+=m,g+=m*m,c[p]=c[p-n-1]+h,u[p]=u[p-n-1]+g}}for(let f=0;f<e;f++)for(let h=0;h<n;h++){let g=Math.max(h-l,0),x=Math.min(h+l+1,n),m=Math.max(f-l,0)*(n+1),p=Math.min(f+l+1,e)*(n+1),M=T=>(T[p+x]-T[p+g]-T[m+x]+T[m+g])*(n+1)/((x-g)*(p-m)),_=M(c),v=Math.sqrt(Math.max(1,M(u)-_*_));a[f*n+h]=124+Oo(55+(a[f*n+h]-_)*Math.min(4,18/v),110)-55}if(o){let f=a.slice();for(let h=1;h<e-1;h++)for(let g=1;g<n-1;g++){let x=h*n+g,m=(f[x-1]+f[x+1]+f[x-n]+f[x+n])/4,p=f[x]-m;Math.abs(p)>1&&(a[x]+=Oo(p*.7+10,20)-10)}}let d=new Uint8ClampedArray(r*i*4);for(let f=0;f<i;f++){let h=Oo((f+.5)*e/i-.5,e-1),g=Math.floor(h)*n,x=Math.min(g+n,n*e-n),m=h%1;for(let p=0;p<r;p++){let M=Oo((p+.5)*n/r-.5,n-1),_=Math.floor(M),v=Math.min(_+1,n-1),T=M-_,w=(a[g+_]*(1-T)+a[g+v]*T)*(1-m)+(a[x+_]*(1-T)+a[x+v]*T)*m,C=(f*r+p)*4;d[C]=d[C+1]=d[C+2]=124+(w-124)*s,d[C+3]=255}}return{width:r,height:i,data:d}}function jn(n,e){for(let t of[n,e])for(let r=0;r<2;r++){let i=t[r][0]-t[r+1][0],s=t[r][1]-t[r+1][1],o=([c,u])=>i*c+s*u,a=n.map(o),l=e.map(o);if(Math.max(...a)<=Math.min(...l)+1e-6||Math.max(...l)<=Math.min(...a)+1e-6)return!1}return!0}function rc(n,{bounds:e,ring:t,mode:r="balanced",widthPx:i,onEnhanced:s,retrySmall:o=!0}={}){let{width:a,height:l}=n;if(!Number.isInteger(a)||!Number.isInteger(l)||a<=0||l<=0||a*l>16e6||n.data?.length!==4*a*l)throw Error("Use an RGBA image up to 16 megapixels.");let c=i;if(e){Yr(e);let[w,C,P,y]=e,S=111320*(P-w)*Math.cos((C+y)*Math.PI/360)/a,E=111320*(y-C)/l;if(S/E<.8||S/E>1.25)throw Error("Image aspect ratio does not match these geographic edges.");let D=2.76/Math.sqrt(S*E);if(D<3.5)throw Error("Too coarse for reliable detection. Use higher-resolution source imagery.");c??=D}if(c!=null&&(!Number.isFinite(c)||c<3.5))throw Error("Resolution too low. Use a closer image with at least four pixels per space.");let u=Math.min(1600/Math.max(a,l),c?14/c:1),d=Math.round(a*u),f=Math.round(l*u);if(Math.min(d,f)<20||c*u<6)throw Error("Crop closer to one parking area and retry.");let h=e&&t?t.map(w=>Gf(w,e,d,f)):void 0,g=c*u,x={contrast:r==="strict"?5:r==="faint"?1.75:3.2,bridge:r!=="strict",minSpaces:r==="strict"?6:4,depthRatio:1.9,region:h};c&&Object.assign(x,{minWidth:Math.max(5,.83*g),maxWidth:1.18*g});let m=rm(n,d,f,1.25,r==="faint"),p=Nf(m,x);if(!p.rows.length&&!c&&o&&Math.max(a,l)<=650&&r!=="strict"){let w=rc(n,{mode:r,widthPx:5,onEnhanced:s,retrySmall:!1});if(w.spaces.length)return{...w,scaleSource:"estimated"}}s?.(m);let M=[],_=([w,C])=>[w*a/d,C*l/f];for(let w of p.rows){let P=function(){C.length>=3&&M.push(...C),C=[]},C=[];for(let y of w.spaces){let S=y.polygon.map(([D,L])=>_([D*.985+.015*y.center[0],L*.985+.015*y.center[1]])),E=_(y.center);if(t&&e&&!S.every(D=>Ft(Ts(D,e,a,l),t))||M.some(D=>Math.abs(E[0]-D.center[0])<4*y.width/u&&Math.abs(E[1]-D.center[1])<4*y.width/u&&jn(S,D.polygon))){P();continue}C.push({...y,polygon:S,center:E,width:y.width/u,depth:y.depth/u})}P()}let v=M,T=a*l<=72e5&&Math.max(a,l)<=8192&&p.diagnostics.some(w=>w.widthPx/u>=12&&w.widthPx/u<=130);if(T){let P=function(y){for(let E of C)if(Math.abs(y.center[0]-E.center[0])<y.width*.43&&Math.abs(y.center[1]-E.center[1])<y.width*.43)return;if(y.source==="detected"){let E=y.angle*Math.PI/180,D=Math.cos(E),L=Math.sin(E);w.some(O=>{let k=O.center[0]-y.center[0],q=O.center[1]-y.center[1],H=Math.abs(D*q-L*k)/y.width;return H>1.38&&H<2.85&&Math.abs(k*D+q*L)<y.width*6.7&&Math.abs(O.angle-y.angle)<6})&&(y=Hf(n,y))}let S=([E,D])=>E<0||E>=a||D<0||D>=l||e&&t&&!Ft(Ts([E,D],e,a,l),t);if(y.polygon.some(S)){let E=y.polygon,D=S(E[0])||S(E[1]),L=S(E[2])||S(E[3]);if(D&&L)return;let U=!1;for(let O=1;O<=6;O++){let k=O*.04,q=E.map(([H,ne],ue)=>{if(ue<2!==D)return[H,ne];let[fe,Te]=E[3-ue];return[H+k*(fe-H),ne+k*(Te-ne)]});if(!q.some(S)){y={...y,polygon:q,depth:y.depth*(1-k),center:q[0].map((H,ne)=>(H+q[2][ne])/2),trimmed:!0},U=!0;break}}if(!U)return}for(let E of C){let D=Math.abs(y.center[0]-E.center[0]),L=Math.abs(y.center[1]-E.center[1]),U=Math.max(y.width,E.width);if(!(D>U*3||L>U*3)&&(D<U*.45&&L<U*.45||jn(y.polygon,E.polygon)))return}Vf(n,y)||C.push(y)},w=kf(n,p.diagnostics,u,r),C=[];for(let y of w)y.source==="detected"&&P(y);if(r!=="strict"){zf(n,C,P,p.diagnostics,u);for(let y of w)y.source==="inferred"&&P(y);for(let y of M)P({...y,source:"inferred"})}v=C.map(({score:y,...S},E)=>({...S,id:"P"+(E+1)}))}return{width:a,height:l,bounds:e,spaces:v,diagnostics:p.diagnostics,traceEnabled:T,sourceWidthPx:c||(M.length?M.map(w=>w.width).sort((w,C)=>w-C)[Math.floor(M.length/2)]:null),scaleSource:i?"provided":e?"geographic":"estimated",processingScale:u,sharpened:r==="faint",reviewRequired:!0}}function ko(n,e="scan",t=""){let{width:r,height:i,bounds:s,spaces:o}=n;return Yr(s),{...Jt(o.map(a=>{let l=a.polygon.map(c=>Ts(c,s,r,i)).reverse();return Kn([...l,l[0]],{id:a.featureId||e+"-scan-"+a.id,lot:e,source:a.source,evidence:a.evidence||(a.source==="detected"?n.traceEnabled?"traced dividers":"repeated lines":a.source),support:a.support,trimmed:!!a.trimmed,status:"unknown",reviewRequired:!0,imagery:t})})),attribution:t,sourceWidthPx:n.sourceWidthPx,scaleSource:n.scaleSource,traceEnabled:n.traceEnabled,reviewRequired:!0}}var br=111320;function hn(n){let e=1/0,t=-1/0,r=1/0,i=-1/0;for(let[s,o]of n)e=Math.min(e,s),r=Math.min(r,o),t=Math.max(t,s),i=Math.max(i,o);return[e,r,t,i]}var Zr=([n,e],[t,r,i,s])=>n>=t&&n<=i&&e>=r&&e<=s,Es=([n,e,t,r],[i,s,o,a])=>i<=t&&o>=n&&s<=r&&a>=e;function Bn(n,e){return Ft(n,e.ring)&&!e.holes?.some(t=>Ft(n,t))}function Li(n,e=[]){let t=Bo(n);if(Bn(t,{ring:n,holes:e}))return t;let[r,i,s,o]=hn(n),a=1/0,l=n[0];for(let c=1;c<10;c++)for(let u=1;u<10;u++){let d=[r+(s-r)*c/10,i+(o-i)*u/10],f=(c-5)**2+(u-5)**2;f<a&&Bn(d,{ring:n,holes:e})&&(a=f,l=d)}return l}function Ho(n){let e=2166136261;for(let t of n)for(let r of t)e=Math.imul(e^Math.round(r*1e6),16777619);return"site-"+(e>>>0).toString(36)}function Jr(n){let[e,t]=n[0],r=0;for(let i=1;i<n.length;i++)r+=(n[i-1][0]-e)*(n[i][1]-t)-(n[i][0]-e)*(n[i-1][1]-t);return Math.abs(r)*.5*br*br*Math.cos(t*Math.PI/180)}var bn=n=>["underground","multi-storey","rooftop","garage_boxes"].includes(n.parking)||/\b(garage|parking structure|parking deck|underground|parkhaus|souterrain)\b/i.test(n.name||""),zo=(n,e,t)=>(e[0]-n[0])*(t[1]-n[1])-(e[1]-n[1])*(t[0]-n[0]);function sc(n,e,t,r){return zo(n,e,t)*zo(n,e,r)<0&&zo(t,r,n)*zo(t,r,e)<0}function Di(n,e){if(!n.every(t=>Bn(t,e)))return!1;for(let t of[e.ring,...e.holes||[]])for(let r=1;r<t.length;r++){if(Ft(t[r],n))return!1;for(let i=0;i<4;i++)if(sc(n[i],n[(i+1)%4],t[r-1],t[r]))return!1}return!0}function ic(n,e,t){let r=t[0]-e[0],i=t[1]-e[1],s=Math.max(0,Math.min(1,((n[0]-e[0])*r+(n[1]-e[1])*i)/(r*r+i*i||1)));return Math.hypot(n[0]-e[0]-s*r,n[1]-e[1]-s*i)}function im(n){let e=[];for(let t=0;t<n.length-1;){let r=n[t],i=t+1;for(;i+1<n.length&&i-t<32&&!n.slice(t+1,i+1).some(a=>ic(a,r,n[i+1])>.68);)i++;let s=n[i],o=Math.hypot(r[0]-s[0],r[1]-s[1]);o>1&&e.push({a:r,b:s,len:o}),t=i}return e}function Cs(n,e,t=800){if(!n.ring||bn(n)||n.ring.length>950)return[];let[r,i]=n.pos||Li(n.ring),s=br*Math.cos(i*Math.PI/180),o=([f,h])=>[(f-r)*s,(h-i)*br],a=([f,h])=>[r+f/s,i+h/br],l={ring:n.ring.map(o),holes:n.holes?.map(f=>f.map(o))},c=hn(n.ring),u=e.filter(f=>Es(c,f.box||hn(f))).flatMap(f=>im(f.map(o))).sort((f,h)=>h.len-f.len);if(!u.length||u.length>350)return[];let d=[];for(let f of u){let{a:h,b:g,len:x}=f;if(x<8||x>900)continue;let m=(g[0]-h[0])/x,p=(g[1]-h[1])/x,M=(T,w)=>[h[0]+T*m-w*p,h[1]+T*p+w*m],_=2.73,v=Math.floor((x+1.4)/_);for(let T of[-1,1]){let C=function(){w.length>=3&&d.push(...w),w=[]},w=[];for(let P=0;P<v;P++){let y=(x-v*_)/2+(P+.5)*_;if(!Bn(M(y,0),l)){C();continue}let S;for(let[E,D]of[[3.05,5.04],[2.76,4.85],[2.56,4.67]]){let L=T*E,U=T*(E+D),O=[M(y-_*.485,L),M(y+_*.485,L),M(y+_*.485,U),M(y-_*.485,U)],k=M(y,(L+U)/2);if(Di(O,l)&&!u.some(q=>q!==f&&(ic(k,q.a,q.b)<3.9||O.some(H=>ic(H,q.a,q.b)<2.45)))&&!d.some(q=>Math.abs(k[0]-q.p[0])<6&&Math.abs(k[1]-q.p[1])<6&&jn(O,q.rect))){S={p:k,rect:T<0?O.reverse():O};break}}S?w.push(S):C()}if(C(),d.length>=t)break}if(d.length>=t)break}return d.slice(0,t).map(({rect:f},h)=>{let g=f.map(a);return Kn([...g,g[0]],{id:n.id+"-aisle-"+(h+1),lot:n.id,source:"aisle estimate",evidence:"Mapped parking aisle \xB7 assumed perpendicular stalls",status:"unknown",reviewRequired:!0,imagery:"\xA9 OpenStreetMap contributors (ODbL 1.0)"})})}function qf(n){if(!n?.ring||bn(n)||n.covered||n.ring.length>500)return[];let[e,t]=n.pos||Li(n.ring),r=br*Math.cos(t*Math.PI/180),i=n.ring.map(([p,M])=>[(p-e)*r,(M-t)*br]),s;for(let p=1;p<i.length;p++){let M=i[p][0]-i[p-1][0],_=i[p][1]-i[p-1][1],v=Math.hypot(M,_);if(v<2)continue;let T=M/v,w=_/v,[C,P,y,S]=hn(i.map(([D,L])=>[D*T+L*w,L*T-D*w])),E=(y-C)*(S-P);(!s||s.area>E)&&(s={w:C,b:P,e:y,t:S,c:T,s:w,area:E})}if(!s||s.area>15e4)return[];let{w:o,b:a,e:l,t:c,c:u,s:d}=s,f=(p,M)=>[e+(p*u-M*d)/r,t+(p*d+M*u)/br],h=[],g=l-o>=c-a,x=g?c-a:l-o;if(x<11.2)return[];let m=Math.max(1,Math.floor(x/16.32));for(let p=0;p<m;p++){let M=x<15.5?8.17:(x-m*16.32)/2+(p+.5)*16.32;h.push(g?[f(o+1,a+M),f(l-1,a+M)]:[f(o+M,a+1),f(o+M,c-1)])}return Cs(n,h).map((p,M)=>({...p,properties:{...p.properties,id:n.id+"-proposal-"+(M+1),source:"Layout proposal",evidence:"Hypothetical aisle placement \xB7 unverified",imagery:n.custom?"User outline":"\xA9 OpenStreetMap contributors (ODbL 1.0)"}}))}var $r=[-83.0709436,42.3571895],Kr=([n,e])=>Math.abs(n-$r[0])<.011&&Math.abs(e-$r[1])<.0083,Rs={name:"Wayne State University",display_name:"Wayne State University, Detroit, Michigan, US",lon:$r[0],lat:$r[1],zoom:15.75,wsu:!0},ac=n=>/^(?:wayne state(?: univ(?:ersity)?)?|wsu)(?: (?:detroit|mi|michigan|campus|usa|us))*$/i.test(n.toLowerCase().replace(/[^a-z0-9]+/g," ").trim());function Ui(n){return n.spaces?.some(e=>e.properties.source==="aisle estimate")?"aisle estimates":n.spaces?.some(e=>e.properties.source==="photo row estimate")?"photo row estimates":n.spaces?.some(e=>e.properties.source==="Layout proposal")?"Proposed layout":bn(n)?"Parking structure":n.ring?"Mapped lot":"Parking point"}function Xf(n,e){return Math.hypot((n[0]-e[0])*Math.cos(e[1]*Math.PI/180),n[1]-e[1])*111320}function oc(n,e){let t=[];for(let r of n){let i=r.geometry;i.type===e?t.push(i.coordinates):i.type==="Multi"+e&&t.push(...i.coordinates)}return t}function Yf(n){for(let e of n)e.box=hn(e);return n}function Zf({points:n,sites:e,streets:t,buildings:r,box:i,anchor:s,zoom:o,local:a,cache:l,prep:c,limit:u=70}){let d=o>=13.5,f=new Map,h=a&&Es(i,a.bounds),g=h&&Kr(s);function x(T){l.has(T.id)||(l.size>800&&l.delete(l.keys().next().value),l.set(T.id,c(T)));let w=l.get(T.id);return f.set(w.id,w),w}if(h&&d)for(let T of a.lots)(T.wsu&&g||Zr(T.pos,i))&&x(T);let m=[];if(d){let T=oc(e,"Polygon").sort((y,S)=>Jr(S[0])-Jr(y[0])),w=[],C=oc(r,"Polygon").filter(y=>y[0].length>3).map(y=>({b:hn(y[0]),p:y})),P=oc(t.filter(y=>!y.properties?.tunnel&&!y.properties?.bridge),"LineString");m=Yf(P);for(let[y,...S]of T){if(y.length<4||y.length>950||!Es(i,hn(y)))continue;let E=Ho(y);if(f.has(E))continue;let D=Li(y,S);if(h&&Zr(D,a.bounds)||Jr(y)<45)continue;let L=hn(y);if(w.some(O=>Zr(D,O.extent)&&Bn(D,O)&&Bn(O.pos,{ring:y,holes:S})))continue;w.push({extent:L,ring:y,holes:S,pos:D});let U=x({id:E,ring:y,holes:S,pos:D,source:"OpenStreetMap",name:"Parking \xB7 "+D[1].toFixed(4)+", "+D[0].toFixed(4),unnamed:!0});C.some(({b:O,p:k})=>Zr(D,O)&&Ft(D,k[0])&&!k.slice(1).some(q=>Ft(D,q)))&&(U.covered=!0,U.spaces.every(O=>O.properties.source==="aisle estimate")&&(U.spaces=[]))}}let p=[...f.values()];for(let T of n){if(T.geometry.type!=="Point")continue;let w=T.geometry.coordinates;if(!Zr(w,i))continue;let C=T.properties||{},P=C["name:en"]||C.name,y=p.find(E=>Bn(w,E));if(y){P&&y.unnamed&&(y.name=P,y.unnamed=!1);continue}if(h&&Zr(w,a.bounds)&&p.some(E=>Xf(E.pos,w)<22))continue;let S=String(T.id||w.join(","));x({pos:w,id:S,name:P||"Parking \xB7 "+w[1].toFixed(4)+", "+w[0].toFixed(4),unnamed:!P,source:"OpenStreetMap",access:C.access})}let M=T=>(g&&T.wsu&&!T.unnamed?-1100:0)+(bn(T)||T.covered?400:T.ring?0:160)+Xf(T.pos,s),_=[...f.values()].sort((T,w)=>M(T)-M(w)).slice(0,u);h&&Yf(a.aisles);let v=5400;for(let T of _){if(!T.ring||bn(T)||T.covered||T.skipEstimate||T.spaces?.length||v<=0)continue;let w=T.id.startsWith("osm-w")?a.aisles:m,C=hn(T.ring),P=w.filter(y=>Es(y.box,C));!P.length||T.seenLanes===P.length||(T.seenLanes=P.length,T.spaces=Cs(T,P),v-=T.spaces.length)}return _}var Vo={"235765763":{file:"0.jpg",bounds:[-83.374042,42.491770599999995,-83.37326159999999,42.492560600000004]},"235765764":{file:"1.jpg",bounds:[-83.3753401,42.491617999999995,-83.37393929999999,42.4927038]},"235913827":{file:"2.jpg",bounds:[-83.3692216,42.491901899999995,-83.3674391,42.4928325]},"235913828":{file:"3.jpg",bounds:[-83.3692216,42.4922639,-83.36800099999999,42.493026300000004]},"236003140":{file:"4.jpg",bounds:[-83.37350830000001,42.491908099999996,-83.3731229,42.4924312]},"1057225227":{file:"5.jpg",bounds:[-83.3643117,42.4923524,-83.3635661,42.4929549]},"1057225228":{file:"6.jpg",bounds:[-83.36483460000001,42.4923041,-83.36408569999999,42.492918700000004]},"1057225229":{file:"7.jpg",bounds:[-83.36536740000001,42.4923034,-83.3646212,42.492929600000004]},"1147135849":{file:"8.jpg",bounds:[-83.3672308,42.4927023,-83.3655175,42.4949293]},west:{file:"9.jpg",bounds:[-83.37690211,42.491636979999996,-83.37478962,42.49298352]}};function Jf([n,e]){return n>=-83.677&&n<=-83.108&&e>=42.457&&e<=42.87}var lc={us:[[[-74.7089,45.0039],[-74.6632,45.0039],[-74.4304,45.0042],[-74.0143,45.0047],[-73.5981,45.0052],[-73.182,45.0056],[-72.7659,45.0061],[-72.3498,45.0066],[-71.9336,45.0071],[-71.5175,45.0076],[-71.419,45.2003],[-71.3273,45.2901],[-71.2016,45.2604],[-71.1347,45.2628],[-71.0603,45.3091],[-70.9999,45.3373],[-70.9602,45.3331],[-70.9262,45.2907],[-70.898,45.2625],[-70.865,45.2707],[-70.8368,45.3107],[-70.8378,45.3662],[-70.7992,45.4048],[-70.7533,45.4107],[-70.7109,45.4095],[-70.6898,45.4283],[-70.6921,45.4554],[-70.7074,45.4989],[-70.7022,45.5514],[-70.5964,45.644],[-70.4666,45.7068],[-70.4211,45.7382],[-70.4079,45.8019],[-70.3334,45.8681],[-70.2962,45.9061],[-70.2872,45.9392],[-70.3064,45.9798],[-70.3045,46.0574],[-70.2789,46.15],[-70.2483,46.2509],[-70.1797,46.3418],[-70.0672,46.4411],[-70.0382,46.5714],[-70.0077,46.7089],[-69.8717,46.8429],[-69.7175,46.9949],[-69.6298,47.0813],[-69.4715,47.2387],[-69.3589,47.3506],[-69.3021,47.402],[-69.2429,47.463],[-69.1463,47.4448],[-69.0502,47.4266],[-69.0643,47.3381],[-69.0486,47.2736],[-69.0031,47.2364],[-68.9372,47.2112],[-68.8874,47.2028],[-68.8287,47.2033],[-68.6686,47.2535],[-68.4804,47.2858],[-68.3769,47.3162],[-68.358,47.3445],[-68.3109,47.3545],[-68.2355,47.3459],[-68.0968,47.2749],[-67.9349,47.1676],[-67.8068,47.0828],[-67.8028,46.9357],[-67.8003,46.7799],[-67.7977,46.6156],[-67.7958,46.4984],[-67.7925,46.3374],[-67.7899,46.2093],[-67.7865,46.0421],[-67.7847,45.9528],[-67.767,45.927],[-67.7776,45.8918],[-67.7823,45.8742],[-67.7812,45.8602],[-67.7741,45.8425],[-67.7753,45.8179],[-67.7917,45.7956],[-67.7999,45.7698],[-67.8022,45.7275],[-67.7847,45.7017],[-67.7553,45.6865],[-67.7307,45.6865],[-67.699,45.6712],[-67.6579,45.6442],[-67.5958,45.6208],[-67.5312,45.6125],[-67.4866,45.6184],[-67.4327,45.6031],[-67.4139,45.5656],[-67.4244,45.5304],[-67.4549,45.514],[-67.4878,45.501],[-67.4937,45.4741],[-67.4772,45.4459],[-67.4538,45.4212],[-67.4279,45.3779],[-67.4385,45.3404],[-67.462,45.3087],[-67.4726,45.2759],[-67.4526,45.2477],[-67.3998,45.2102],[-67.3669,45.1738],[-67.3153,45.1538],[-67.2907,45.1679],[-67.2707,45.1867],[-67.2496,45.2008],[-67.2132,45.1925],[-67.171,45.182],[-67.1249,45.1694],[-67.1304,45.139],[-67.1022,45.0877],[-67.0805,44.9892],[-67.1139,44.9444],[-67.1067,44.8851],[-67.014,44.8678],[-66.9915,44.8496],[-66.987,44.8277],[-67.1913,44.6756],[-67.3641,44.6969],[-67.4578,44.6565],[-67.556,44.6448],[-67.5991,44.5768],[-67.653,44.5624],[-67.7268,44.5665],[-67.7905,44.5857],[-67.8391,44.5763],[-67.907,44.4536],[-67.9627,44.4643],[-67.9849,44.4202],[-68.014,44.4009],[-68.0566,44.3843],[-68.0937,44.4388],[-68.1173,44.4906],[-68.1521,44.502],[-68.1982,44.5152],[-68.2458,44.5148],[-68.2774,44.5074],[-68.3167,44.4739],[-68.3737,44.4451],[-68.4168,44.4691],[-68.4506,44.5076],[-68.4794,44.4457],[-68.5214,44.3802],[-68.5145,44.3039],[-68.5325,44.2586],[-68.5724,44.2709],[-68.612,44.3105],[-68.7233,44.3423],[-68.8119,44.3394],[-68.7939,44.3817],[-68.7101,44.4426],[-68.7359,44.4545],[-68.777,44.446],[-68.7949,44.4545],[-68.7655,44.5098],[-68.7627,44.5708],[-68.8002,44.5494],[-68.8474,44.4851],[-68.9615,44.4338],[-68.9562,44.3481],[-69.0636,44.1724],[-69.0684,44.0976],[-69.1373,44.0378],[-69.2261,43.9865],[-69.3445,44.0009],[-69.435,43.9563],[-69.4809,43.9051],[-69.5208,43.8974],[-69.5416,43.9626],[-69.5567,43.9828],[-69.59,43.8866],[-69.6239,43.8806],[-69.6368,43.9488],[-69.6529,43.9939],[-69.6991,43.955],[-69.7298,43.852],[-69.762,43.8607],[-69.7723,43.899],[-69.7953,43.9106],[-69.8032,43.8668],[-69.7916,43.8052],[-69.8084,43.7723],[-69.8403,43.7899],[-69.8725,43.8195],[-69.9256,43.797],[-69.9743,43.7879],[-69.9745,43.8181],[-69.9652,43.8551],[-70.0624,43.8346],[-70.1788,43.7664],[-70.2692,43.6719],[-70.2379,43.6562],[-70.2026,43.6261],[-70.3597,43.4802],[-70.5207,43.3488],[-70.6423,43.1344],[-70.6912,43.1093],[-70.7331,43.07],[-70.7776,42.9406],[-70.8291,42.8253],[-70.8003,42.774],[-70.7813,42.7212],[-70.7357,42.6693],[-70.6969,42.6646],[-70.6548,42.674],[-70.624,42.6718],[-70.6042,42.6497],[-70.6129,42.6232],[-70.6614,42.6166],[-70.7519,42.5704],[-70.8312,42.5526],[-70.8709,42.4966],[-70.9305,42.432],[-71.0462,42.3311],[-70.9967,42.3],[-70.818,42.2649],[-70.7383,42.2289],[-70.6177,42.0404],[-70.6452,42.0216],[-70.6562,41.9871],[-70.5489,41.9386],[-70.5147,41.8033],[-70.4267,41.7573],[-70.2955,41.729],[-70.135,41.7699],[-70.0014,41.8262],[-70.0061,41.8723],[-70.09,41.9797],[-70.1103,42.0301],[-70.1726,42.0628],[-70.1962,42.0351],[-70.2365,42.071],[-70.2411,42.0912],[-70.2035,42.101],[-70.1599,42.0971],[-70.1089,42.0783],[-69.9779,41.9613],[-69.9416,41.8079],[-69.9338,41.7104],[-69.9486,41.6771],[-69.9868,41.684],[-70.0595,41.6773],[-70.4047,41.6269],[-70.4813,41.5825],[-70.6571,41.5342],[-70.6681,41.5583],[-70.6554,41.6081],[-70.6665,41.7101],[-70.7011,41.7148],[-70.9742,41.5485],[-71.0798,41.5381],[-71.1686,41.4894],[-71.1884,41.5164],[-71.2043,41.6411],[-71.1487,41.7457],[-71.1783,41.744],[-71.2711,41.6812],[-71.3107,41.7199],[-71.3306,41.7623],[-71.3592,41.7862],[-71.3901,41.7953],[-71.3637,41.7027],[-71.4266,41.6333],[-71.4438,41.4537],[-71.5229,41.379],[-71.7693,41.3309],[-71.9299,41.3411],[-72.0739,41.3261],[-72.2653,41.2916],[-72.371,41.3122],[-72.4794,41.2758],[-72.8472,41.2659],[-72.9247,41.2852],[-73.0237,41.2165],[-73.1823,41.1758],[-73.583,41.0219],[-73.6714,40.9659],[-73.779,40.8784],[-73.8513,40.8314],[-73.9107,40.8161],[-73.9472,40.777],[-73.9871,40.7514],[-73.9486,40.8388],[-73.9067,40.9125],[-73.872,41.0552],[-73.8822,41.1706],[-73.9253,41.2181],[-73.9699,41.2497],[-73.9177,41.1358],[-73.9092,40.9961],[-73.9272,40.9143],[-74.0255,40.7564],[-74.0673,40.7196],[-74.1163,40.6873],[-74.1531,40.6732],[-74.1872,40.648],[-74.2267,40.608],[-74.2642,40.5286],[-74.2415,40.4562],[-74.0499,40.4298],[-73.9984,40.4521],[-73.9723,40.4003],[-73.9576,40.3284],[-73.972,40.2505],[-74.004,40.1713],[-74.0283,40.073],[-74.0489,39.923],[-74.0799,39.7881],[-74.084,39.8291],[-74.0646,39.9931],[-74.096,39.976],[-74.1176,39.9381],[-74.1761,39.7266],[-74.2565,39.6139],[-74.3306,39.5359],[-74.407,39.5488],[-74.3898,39.4868],[-74.4108,39.4545],[-74.4288,39.3872],[-74.4744,39.3426],[-74.5172,39.3469],[-74.5787,39.3161],[-74.603,39.2926],[-74.6048,39.2475],[-74.6459,39.2079],[-74.7945,39.0019],[-74.9234,38.9411],[-74.9543,38.95],[-74.9203,39.0472],[-74.897,39.1455],[-74.9753,39.1882],[-75.0502,39.2108],[-75.1361,39.2079],[-75.2311,39.2843],[-75.3534,39.3398],[-75.5242,39.4902],[-75.5192,39.5319],[-75.5235,39.6019],[-75.4716,39.7124],[-75.4219,39.7897],[-75.3532,39.8297],[-75.1538,39.8705],[-75.1038,39.9318],[-75.0742,39.9835],[-75.1729,39.8948],[-75.3209,39.8647],[-75.4006,39.8316],[-75.4644,39.781],[-75.5021,39.7174],[-75.5876,39.6408],[-75.5816,39.5895],[-75.5673,39.553],[-75.5739,39.477],[-75.5198,39.4028],[-75.4126,39.2814],[-75.3922,39.0928],[-75.3104,38.9666],[-75.1851,38.8194],[-75.0887,38.7775],[-75.084,38.7228],[-75.1285,38.6324],[-75.1871,38.5911],[-75.1108,38.5994],[-75.0729,38.5787],[-75.0359,38.5033],[-75.0388,38.4264],[-75.0513,38.383],[-75.0744,38.3657],[-75.0734,38.41],[-75.0897,38.4254],[-75.1167,38.4062],[-75.1342,38.3843],[-75.1415,38.2981],[-75.16,38.2551],[-75.2254,38.2423],[-75.2918,38.1292],[-75.3535,38.065],[-75.5964,37.6312],[-75.5871,37.5587],[-75.6315,37.5354],[-75.6988,37.5164],[-75.7669,37.473],[-75.8121,37.4252],[-75.854,37.2966],[-75.9344,37.1519],[-75.9845,37.2122],[-75.9974,37.2638],[-75.975,37.3984],[-75.8881,37.6191],[-75.7924,37.7563],[-75.7193,37.8214],[-75.6593,37.954],[-75.7352,37.9737],[-75.8508,37.9716],[-75.8291,38.0328],[-75.7953,38.0867],[-75.8556,38.1404],[-75.8913,38.1472],[-75.9281,38.1692],[-75.885,38.214],[-75.8639,38.2612],[-75.8768,38.3188],[-75.8587,38.3621],[-75.8888,38.3555],[-75.9373,38.3097],[-75.9674,38.2914],[-75.9857,38.3319],[-76.0067,38.3228],[-76.0203,38.2949],[-76.0512,38.2795],[-76.1165,38.3177],[-76.2117,38.3613],[-76.2646,38.4364],[-76.2949,38.4946],[-76.2642,38.6],[-76.1984,38.6187],[-76.1129,38.6016],[-76.0009,38.6017],[-76.0169,38.6251],[-76.0569,38.6212],[-76.175,38.7067],[-76.213,38.7583],[-76.2783,38.7725],[-76.3081,38.7229],[-76.3412,38.7097],[-76.3003,38.8182],[-76.247,38.8227],[-76.1682,38.8527],[-76.1911,38.9156],[-76.2408,38.9431],[-76.3307,38.9086],[-76.3296,38.9528],[-76.3127,39.0094],[-76.245,39.0092],[-76.1857,38.9907],[-76.1352,39.0821],[-76.133,39.1229],[-76.2168,39.0636],[-76.2357,39.1916],[-76.1531,39.315],[-76.0744,39.3688],[-75.976,39.3673],[-75.876,39.376],[-75.9387,39.3986],[-76.0031,39.4108],[-75.9547,39.4596],[-75.9135,39.4684],[-75.8729,39.5109],[-75.9704,39.5046],[-75.9589,39.5851],[-76.0063,39.5687],[-76.063,39.5611],[-76.0851,39.527],[-76.0807,39.4703],[-76.0973,39.4331],[-76.1414,39.4032],[-76.2158,39.3799],[-76.223,39.4203],[-76.2477,39.4386],[-76.2568,39.3521],[-76.2764,39.3228],[-76.3308,39.4039],[-76.3472,39.3875],[-76.3451,39.3645],[-76.359,39.3247],[-76.4057,39.3039],[-76.4028,39.2528],[-76.4209,39.225],[-76.5704,39.2693],[-76.5739,39.2543],[-76.4894,39.1587],[-76.4276,39.126],[-76.4201,39.0739],[-76.4731,39.0306],[-76.5462,39.068],[-76.5585,39.0652],[-76.5188,39.0012],[-76.4938,38.9452],[-76.5195,38.8983],[-76.5155,38.8406],[-76.5211,38.7883],[-76.5369,38.7426],[-76.5013,38.5322],[-76.4585,38.475],[-76.4164,38.4202],[-76.3941,38.369],[-76.4388,38.3615],[-76.5099,38.4037],[-76.5724,38.4358],[-76.6469,38.5385],[-76.6592,38.5795],[-76.6773,38.612],[-76.6686,38.5375],[-76.642,38.4543],[-76.4088,38.2683],[-76.3657,38.1969],[-76.3329,38.1408],[-76.3412,38.087],[-76.402,38.125],[-76.4544,38.1735],[-76.5936,38.2283],[-76.7691,38.2629],[-76.8681,38.3903],[-76.8678,38.3372],[-76.8897,38.2921],[-76.9502,38.347],[-76.9884,38.3939],[-77.0012,38.4453],[-77.0767,38.4417],[-77.1559,38.3971],[-77.2325,38.4077],[-77.2416,38.4948],[-77.2209,38.541],[-77.1349,38.6501],[-77.0539,38.7058],[-77.0182,38.7777],[-77.0304,38.8893],[-77.0456,38.7758],[-77.0919,38.7195],[-77.1646,38.6766],[-77.2604,38.6],[-77.2838,38.5292],[-77.3137,38.3966],[-77.2732,38.3518],[-77.2319,38.34],[-77.1099,38.3701],[-77.0468,38.3567],[-76.9063,38.1971],[-76.6449,38.1339],[-76.5495,38.0945],[-76.4718,38.0112],[-76.3549,37.9632],[-76.2643,37.8936],[-76.2618,37.8481],[-76.2932,37.7943],[-76.3056,37.7216],[-76.3441,37.6757],[-76.4366,37.6704],[-76.4925,37.6822],[-76.7928,37.938],[-76.8286,37.9615],[-76.94,38.0955],[-77.0707,38.1672],[-77.1111,38.1657],[-76.9251,38.033],[-76.8492,37.9402],[-76.7154,37.8102],[-76.6198,37.7551],[-76.5495,37.6691],[-76.4841,37.6289],[-76.3056,37.5715],[-76.3676,37.5303],[-76.2686,37.4952],[-76.2544,37.4306],[-76.2635,37.357],[-76.401,37.3861],[-76.4055,37.3319],[-76.3932,37.3],[-76.4539,37.2735],[-76.5384,37.3094],[-76.7577,37.5054],[-76.7559,37.4792],[-76.7381,37.4488],[-76.6109,37.3226],[-76.4974,37.2469],[-76.4011,37.2127],[-76.327,37.1493],[-76.3008,37.1109],[-76.2833,37.0527],[-76.3383,37.0131],[-76.4009,36.9913],[-76.462,37.0308],[-76.5068,37.0723],[-76.6023,37.1429],[-76.6309,37.2217],[-76.7035,37.2177],[-77.007,37.3177],[-77.2509,37.3292],[-77.2271,37.3091],[-77.1962,37.2957],[-77.002,37.271],[-76.9252,37.225],[-76.7654,37.1841],[-76.6719,37.1729],[-76.6339,37.0474],[-76.5046,36.961],[-76.4878,36.897],[-76.3996,36.8898],[-76.2442,36.9526],[-76.144,36.9306],[-75.9994,36.9126],[-75.9664,36.862],[-75.9416,36.7655],[-75.8904,36.657],[-75.7579,36.2292],[-75.5587,35.8793],[-75.5342,35.8191],[-75.5805,35.872],[-75.7282,36.1037],[-75.8098,36.271],[-75.8936,36.5665],[-75.9179,36.6327],[-75.9465,36.6591],[-75.9653,36.6376],[-75.9734,36.6],[-75.9598,36.571],[-75.9928,36.4738],[-75.9785,36.4291],[-75.9249,36.383],[-75.8666,36.2679],[-75.8201,36.1128],[-75.883,36.1757],[-75.9502,36.209],[-76.0547,36.2345],[-76.1479,36.2793],[-76.1411,36.2151],[-76.15,36.1458],[-76.2218,36.1669],[-76.2706,36.1899],[-76.2274,36.116],[-76.3212,36.1382],[-76.3837,36.1335],[-76.4243,36.068],[-76.4788,36.0282],[-76.5594,36.0153],[-76.6789,36.0753],[-76.7176,36.1481],[-76.7336,36.2291],[-76.74,36.1333],[-76.7188,36.0335],[-76.7262,35.9576],[-76.6111,35.9437],[-76.5035,35.9561],[-76.3583,35.9529],[-76.2636,35.9671],[-76.2065,35.9912],[-76.0698,35.9703],[-76.0601,35.8787],[-76.0757,35.7875],[-76.0836,35.6905],[-76.0457,35.6912],[-76.0012,35.7222],[-75.9789,35.8959],[-75.8539,35.9602],[-75.812,35.9558],[-75.7722,35.8999],[-75.7588,35.8433],[-75.7447,35.7655],[-75.7739,35.647],[-75.966,35.5084],[-76.1035,35.3803],[-76.1738,35.3541],[-76.2752,35.369],[-76.3902,35.4013],[-76.4466,35.4078],[-76.4895,35.397],[-76.5156,35.4365],[-76.5325,35.5084],[-76.5772,35.5323],[-76.611,35.5297],[-76.6341,35.4532],[-76.7414,35.4315],[-76.8873,35.4631],[-77.04,35.5274],[-76.9745,35.4584],[-76.5955,35.3297],[-76.5528,35.3056],[-76.5129,35.2704],[-76.566,35.2152],[-76.6075,35.153],[-76.6134,35.1041],[-76.628,35.0733],[-76.7792,34.9903],[-76.861,35.005],[-77.0703,35.1546],[-76.975,35.0252],[-76.8986,34.9703],[-76.745,34.941],[-76.4567,34.9894],[-76.3622,34.9365],[-76.4398,34.8429],[-76.5169,34.7772],[-76.618,34.7699],[-76.7071,34.7521],[-76.7332,34.707],[-76.7967,34.7041],[-76.8959,34.7015],[-77.0495,34.6974],[-77.1339,34.7079],[-77.2518,34.6156],[-77.2962,34.6029],[-77.3584,34.6203],[-77.3845,34.6944],[-77.4123,34.7308],[-77.4129,34.5921],[-77.4021,34.5548],[-77.3798,34.5266],[-77.5177,34.4514],[-77.6497,34.3575],[-77.697,34.332],[-77.7507,34.285],[-77.8608,34.1492],[-77.888,34.0501],[-77.9278,33.9397],[-77.9329,33.9895],[-77.926,34.0731],[-77.9533,34.169],[-77.9706,33.9934],[-78.0133,33.9118],[-78.4059,33.9176],[-78.5777,33.8732],[-78.8415,33.7241],[-78.9203,33.6587],[-79.1382,33.4059],[-79.1938,33.2441],[-79.2384,33.3122],[-79.2273,33.3632],[-79.2265,33.4049],[-79.2813,33.3154],[-79.2292,33.1852],[-79.276,33.1354],[-79.4199,33.0425],[-79.4987,33.0273],[-79.5871,33.0009],[-79.6149,32.9093],[-79.735,32.8248],[-79.805,32.7874],[-79.9331,32.8101],[-79.8937,32.7287],[-79.9407,32.6671],[-80.0218,32.6199],[-80.1226,32.5891],[-80.1803,32.5929],[-80.2297,32.5765],[-80.2684,32.5374],[-80.3628,32.5007],[-80.461,32.5213],[-80.5722,32.5337],[-80.6342,32.5117],[-80.53,32.4754],[-80.4743,32.4228],[-80.4857,32.3518],[-80.5136,32.3244],[-80.5793,32.2873],[-80.6082,32.2928],[-80.6258,32.3263],[-80.6472,32.3959],[-80.6778,32.3811],[-80.6831,32.3486],[-80.7093,32.3371],[-80.8025,32.448],[-80.7979,32.3634],[-80.7653,32.2983],[-80.7338,32.2653],[-80.7021,32.2459],[-80.6942,32.2157],[-80.758,32.1422],[-80.7908,32.1258],[-80.8492,32.1139],[-80.8821,32.0686],[-80.8724,32.0296],[-80.9234,31.9449],[-81.0456,31.892],[-81.0829,31.8941],[-81.1133,31.8786],[-81.0955,31.8409],[-81.065,31.8135],[-81.0661,31.788],[-81.0984,31.7534],[-81.1621,31.7437],[-81.1979,31.7042],[-81.1866,31.6669],[-81.1655,31.6461],[-81.1699,31.6103],[-81.2424,31.5743],[-81.2594,31.5389],[-81.2234,31.5285],[-81.1957,31.5389],[-81.1754,31.5313],[-81.2189,31.4721],[-81.2579,31.436],[-81.295,31.3712],[-81.381,31.3533],[-81.3777,31.3323],[-81.3291,31.3138],[-81.2885,31.2639],[-81.3649,31.1719],[-81.4126,31.1794],[-81.4417,31.1997],[-81.4604,31.1271],[-81.4532,31.0883],[-81.4714,31.009],[-81.5006,30.9138],[-81.5204,30.8747],[-81.5162,30.8018],[-81.504,30.7314],[-81.4572,30.6408],[-81.3857,30.27],[-81.3371,30.1412],[-81.2495,29.7938],[-81.1045,29.457],[-80.9,29.0499],[-80.5643,28.5564],[-80.5241,28.4861],[-80.5678,28.4265],[-80.5812,28.3647],[-80.585,28.2716],[-80.5729,28.1809],[-80.5332,28.0701],[-80.4569,27.9007],[-80.4996,27.9345],[-80.61,28.1776],[-80.6229,28.3204],[-80.6069,28.5229],[-80.6329,28.518],[-80.6539,28.4522],[-80.6655,28.3749],[-80.6935,28.345],[-80.7317,28.4629],[-80.7291,28.5162],[-80.6885,28.5785],[-80.7002,28.6009],[-80.7659,28.6328],[-80.7799,28.683],[-80.771,28.7325],[-80.8087,28.7589],[-80.8382,28.7577],[-80.8184,28.6356],[-80.7872,28.5606],[-80.7486,28.381],[-80.6864,28.2722],[-80.6501,28.1809],[-80.2261,27.207],[-80.1258,27.083],[-80.0887,26.9939],[-80.05,26.8077],[-80.0413,26.5686],[-80.1106,26.1316],[-80.1264,25.8335],[-80.1363,25.8426],[-80.1429,25.874],[-80.1589,25.8783],[-80.2191,25.7417],[-80.3008,25.6186],[-80.3277,25.4271],[-80.3669,25.3313],[-80.4847,25.2298],[-80.5576,25.2324],[-80.7365,25.1563],[-80.8622,25.1762],[-81.012,25.1333],[-81.1105,25.138],[-81.1674,25.2285],[-81.1587,25.269],[-81.136,25.3097],[-81.0977,25.3191],[-80.9654,25.2243],[-80.9404,25.2642],[-80.9804,25.3117],[-81.0568,25.3381],[-81.1133,25.3672],[-81.2271,25.5834],[-81.3451,25.7318],[-81.3649,25.8311],[-81.5683,25.8916],[-81.7155,25.9832],[-81.8115,26.1461],[-81.8666,26.435],[-81.9315,26.4675],[-81.9589,26.4899],[-81.8955,26.5972],[-81.8287,26.6871],[-81.8815,26.6647],[-81.9206,26.6314],[-81.9702,26.5521],[-82.0064,26.5398],[-82.0396,26.5521],[-82.0779,26.7043],[-82.0669,26.8916],[-82.0133,26.9616],[-82.0957,26.9634],[-82.1811,26.9368],[-82.1686,26.8744],[-82.1807,26.8401],[-82.2429,26.8489],[-82.29,26.8708],[-82.3541,26.9357],[-82.4414,27.0597],[-82.6205,27.4011],[-82.6554,27.4492],[-82.7146,27.4996],[-82.6867,27.5153],[-82.6358,27.5246],[-82.5208,27.6783],[-82.4305,27.7711],[-82.4005,27.8354],[-82.4058,27.8629],[-82.4457,27.9028],[-82.4981,27.8679],[-82.5206,27.8779],[-82.5796,27.9584],[-82.6359,27.9812],[-82.6752,27.9638],[-82.6338,27.8978],[-82.5966,27.8732],[-82.611,27.7772],[-82.626,27.746],[-82.6609,27.7184],[-82.7153,27.7331],[-82.7429,27.7094],[-82.7753,27.7344],[-82.8076,27.7766],[-82.8435,27.846],[-82.7485,28.2368],[-82.6606,28.4858],[-82.6506,28.7699],[-82.644,28.812],[-82.6515,28.8875],[-82.7693,29.0516],[-83.2905,29.4519],[-83.6944,29.926],[-84.0442,30.1038],[-84.3097,30.0647],[-84.3556,30.029],[-84.3753,29.9823],[-84.3587,29.9294],[-84.3828,29.9074],[-84.4541,29.9102],[-84.55,29.8979],[-84.8005,29.773],[-84.8889,29.7776],[-84.9692,29.7453],[-85.0293,29.7211],[-85.186,29.7079],[-85.3189,29.6802],[-85.3764,29.6952],[-85.4138,29.7676],[-85.4138,29.8425],[-85.3834,29.7851],[-85.3364,29.7401],[-85.3149,29.7581],[-85.3068,29.7979],[-85.3536,29.8757],[-85.5043,29.9758],[-85.6758,30.1219],[-85.6235,30.1171],[-85.6103,30.1484],[-85.6634,30.1895],[-85.641,30.2369],[-85.6035,30.2868],[-85.6759,30.2793],[-85.7408,30.2444],[-85.743,30.2013],[-85.7558,30.167],[-85.7908,30.172],[-85.8557,30.2144],[-86.1751,30.3325],[-86.4544,30.3991],[-86.2401,30.4291],[-86.1238,30.4058],[-86.1377,30.4416],[-86.1657,30.4643],[-86.2574,30.493],[-86.3742,30.4821],[-86.4479,30.4956],[-86.5234,30.4671],[-86.6061,30.4247],[-86.6796,30.4029],[-86.9676,30.3724],[-87.2012,30.3393],[-87.1637,30.3742],[-87.1238,30.3967],[-86.9858,30.4309],[-86.9651,30.5019],[-86.9976,30.5703],[-87.0339,30.5539],[-87.072,30.5004],[-87.1188,30.539],[-87.1706,30.5388],[-87.1847,30.4537],[-87.2511,30.3967],[-87.2811,30.3393],[-87.4758,30.2943],[-87.5007,30.3093],[-87.4437,30.3638],[-87.4483,30.3941],[-87.5133,30.3681],[-87.6223,30.2647],[-88.006,30.2309],[-87.985,30.2544],[-87.904,30.2591],[-87.7903,30.2918],[-87.8133,30.3469],[-87.8571,30.4074],[-87.8976,30.4142],[-87.9243,30.4497],[-87.923,30.5615],[-87.9489,30.6269],[-88.0113,30.6942],[-88.0324,30.6812],[-88.0784,30.5662],[-88.1166,30.4153],[-88.1354,30.3666],[-88.2492,30.3632],[-88.3499,30.3735],[-88.6921,30.3554],[-88.8199,30.4065],[-88.8729,30.4163],[-88.9052,30.4151],[-89.0541,30.3683],[-89.2236,30.3324],[-89.2636,30.3437],[-89.3206,30.3453],[-89.4435,30.2231],[-89.5885,30.166],[-89.9542,30.2688],[-90.0452,30.3514],[-90.126,30.3691],[-90.2253,30.3793],[-90.332,30.2776],[-90.413,30.1403],[-90.285,30.0651],[-90.1753,30.0291],[-89.9942,30.0593],[-89.894,30.1259],[-89.8123,30.1237],[-89.7731,30.1372],[-89.7375,30.172],[-89.6675,30.1445],[-89.665,30.117],[-89.7147,30.0783],[-89.7772,30.0457],[-89.8152,30.0073],[-89.7438,29.9298],[-89.6317,29.9038],[-89.5895,29.915],[-89.5634,30.0021],[-89.4944,30.0582],[-89.4007,30.046],[-89.4141,30.0109],[-89.4009,29.9777],[-89.3579,29.921],[-89.3628,29.8398],[-89.3544,29.8202],[-89.4554,29.7844],[-89.5307,29.7722],[-89.5909,29.7253],[-89.5593,29.698],[-89.6207,29.6741],[-89.6621,29.6837],[-89.683,29.6749],[-89.6892,29.646],[-89.7209,29.6193],[-89.6748,29.5387],[-89.5803,29.486],[-89.5137,29.4201],[-89.2457,29.3332],[-89.1808,29.3357],[-89.1168,29.2482],[-89.0653,29.2182],[-89.0157,29.2029],[-89.0214,29.1427],[-89.1095,29.0987],[-89.1333,29.0461],[-89.1555,29.0166],[-89.1953,29.054],[-89.2361,29.0811],[-89.3306,28.9987],[-89.3761,28.9813],[-89.3535,29.0702],[-89.3892,29.105],[-89.4432,29.1941],[-89.5218,29.2493],[-89.5771,29.2675],[-89.6203,29.3024],[-89.6725,29.3165],[-89.717,29.3129],[-89.7924,29.3332],[-89.7974,29.3806],[-89.8183,29.4161],[-89.8772,29.458],[-90.1591,29.5372],[-90.1608,29.5044],[-90.1413,29.4797],[-90.1008,29.4633],[-90.0523,29.4314],[-90.0528,29.3368],[-90.0737,29.2968],[-90.0827,29.2397],[-90.1014,29.1818],[-90.1358,29.1361],[-90.2128,29.1049],[-90.2467,29.131],[-90.3016,29.2558],[-90.3792,29.2951],[-90.5025,29.2998],[-90.5862,29.2715],[-90.6775,29.1506],[-90.751,29.1309],[-91.0027,29.1935],[-91.2901,29.289],[-91.2827,29.3208],[-91.2375,29.331],[-91.1508,29.3179],[-91.1554,29.3507],[-91.244,29.4573],[-91.2603,29.5055],[-91.2488,29.5642],[-91.2777,29.5629],[-91.331,29.5136],[-91.5142,29.5554],[-91.5648,29.6053],[-91.6725,29.7461],[-91.8244,29.7507],[-91.8932,29.836],[-92.0173,29.8003],[-92.0802,29.7607],[-92.1355,29.6995],[-92.114,29.6677],[-92.0589,29.6172],[-92.084,29.5928],[-92.2608,29.5568],[-92.6713,29.5971],[-92.7913,29.6347],[-92.9524,29.7142],[-93.1757,29.779],[-93.2832,29.7894],[-93.3885,29.7766],[-93.6948,29.7699],[-93.7659,29.7527],[-93.8265,29.7251],[-93.8657,29.7556],[-93.8839,29.81],[-93.8483,29.8188],[-93.8088,29.8508],[-93.7731,29.9141],[-93.769,29.9523],[-93.794,29.9772],[-93.8415,29.9797],[-93.9463,29.815],[-93.8864,29.7227],[-93.8905,29.6894],[-94.0997,29.6704],[-94.5745,29.4845],[-94.7596,29.3843],[-94.7501,29.418],[-94.5263,29.5479],[-94.6053,29.5678],[-94.7326,29.5354],[-94.7783,29.5479],[-94.7244,29.6553],[-94.7419,29.75],[-94.8323,29.7526],[-94.8899,29.677],[-94.9299,29.6802],[-94.9823,29.7126],[-95.0229,29.7023],[-94.9928,29.531],[-94.9359,29.4604],[-94.8883,29.3706],[-95.0183,29.2595],[-95.1391,29.1678],[-95.1521,29.0792],[-95.2735,28.9639],[-95.3876,28.8984],[-95.6559,28.7446],[-95.7324,28.7117],[-95.8534,28.6403],[-96.0204,28.5868],[-96.1805,28.5019],[-96.2345,28.489],[-96.1323,28.5609],[-96.011,28.6319],[-96.115,28.6222],[-96.2753,28.6551],[-96.3734,28.657],[-96.3741,28.6311],[-96.4487,28.5945],[-96.526,28.6483],[-96.5597,28.6845],[-96.5757,28.7157],[-96.6085,28.7233],[-96.64,28.7088],[-96.5247,28.4887],[-96.4755,28.4792],[-96.4211,28.4573],[-96.4888,28.4061],[-96.5617,28.3671],[-96.6764,28.3413],[-96.7735,28.4216],[-96.7946,28.3209],[-96.8069,28.2202],[-96.8395,28.1944],[-96.8916,28.1576],[-96.9199,28.1854],[-96.9333,28.2243],[-96.9667,28.1896],[-97.0155,28.1635],[-97.096,28.1583],[-97.1565,28.1443],[-97.1551,28.1026],[-97.1413,28.0607],[-97.0343,28.0938],[-97.0731,27.9861],[-97.1714,27.8796],[-97.2516,27.8544],[-97.3741,27.87],[-97.4044,27.8593],[-97.4315,27.8372],[-97.2887,27.6706],[-97.3805,27.4193],[-97.4391,27.3283],[-97.4798,27.3166],[-97.5239,27.314],[-97.6821,27.3949],[-97.7685,27.4575],[-97.6924,27.2872],[-97.4851,27.2374],[-97.4745,27.1729],[-97.4757,27.1179],[-97.5165,27.0532],[-97.5547,26.9673],[-97.5265,26.9075],[-97.4938,26.7596],[-97.4658,26.6917],[-97.4351,26.4858],[-97.4023,26.3965],[-97.2139,26.0679],[-97.1504,26.0653],[-97.1402,26.0297],[-97.1462,25.9615],[-97.2818,25.9416],[-97.3387,25.9112],[-97.3498,25.8848],[-97.3582,25.8705],[-97.3756,25.8718],[-97.4403,25.8908],[-97.5873,25.9842],[-97.8014,26.042],[-98.0828,26.0645],[-98.275,26.1112],[-98.3781,26.1824],[-98.4859,26.2246],[-98.5983,26.2378],[-98.6914,26.2765],[-98.7652,26.3404],[-98.8732,26.3813],[-99.0153,26.399],[-99.1078,26.4469],[-99.1721,26.5642],[-99.1724,26.5659],[-99.2299,26.7619],[-99.3024,26.8847],[-99.4436,27.0367],[-99.4565,27.0566],[-99.4565,27.0567],[-99.4577,27.0817],[-99.4402,27.1701],[-99.4551,27.2337],[-99.4998,27.2855],[-99.5101,27.3403],[-99.4858,27.398],[-99.4843,27.4674],[-99.5053,27.5483],[-99.5953,27.6359],[-99.7542,27.7299],[-99.8896,27.8673],[-100.0014,28.0479],[-100.112,28.1729],[-100.2213,28.2426],[-100.296,28.3277],[-100.3363,28.4281],[-100.3481,28.4864],[-100.3317,28.5025],[-100.3989,28.6142],[-100.5497,28.8213],[-100.6363,28.9728],[-100.6586,29.0686],[-100.7546,29.1825],[-100.9241,29.3147],[-101.0163,29.4007],[-101.0386,29.4603],[-101.039,29.4604],[-101.3035,29.6341],[-101.3804,29.7426],[-101.4404,29.7769],[-101.5093,29.7731],[-101.5446,29.7835],[-101.5464,29.8081],[-101.5687,29.8092],[-101.6116,29.787],[-101.7523,29.7825],[-101.9909,29.7957],[-102.1631,29.8252],[-102.2689,29.8712],[-102.3431,29.865],[-102.3856,29.8066],[-102.4763,29.7691],[-102.6149,29.7523],[-102.7342,29.6439],[-102.834,29.4439],[-102.8778,29.3153],[-102.8657,29.258],[-102.892,29.2164],[-102.9568,29.1904],[-103.0229,29.1322],[-103.09,29.0419],[-103.1683,28.9982],[-103.2577,29.0011],[-103.4229,29.0707],[-103.664,29.2069],[-103.8529,29.2911],[-103.9897,29.3231],[-104.1106,29.3861],[-104.2155,29.4799],[-104.3122,29.5424],[-104.4006,29.5737],[-104.504,29.6777],[-104.6222,29.8543],[-104.6813,29.9905],[-104.6813,30.1344],[-104.8359,30.4477],[-104.9179,30.5833],[-104.9788,30.6459],[-105.0981,30.7206],[-105.2758,30.8073],[-105.514,30.9808],[-105.8127,31.241],[-106.0241,31.3978],[-106.148,31.4509],[-106.2557,31.5447],[-106.347,31.679],[-106.436,31.7645],[-106.4454,31.7684],[-106.4532,31.7702],[-106.673,31.7713],[-106.8929,31.7725],[-107.1127,31.7736],[-107.3325,31.7748],[-107.5523,31.7759],[-107.7722,31.7771],[-107.992,31.7782],[-108.2118,31.7793],[-108.2125,31.6668],[-108.2132,31.5544],[-108.2138,31.4419],[-108.2145,31.3294],[-108.5679,31.3288],[-108.9213,31.3281],[-109.2748,31.3274],[-109.6282,31.3268],[-109.9816,31.3262],[-110.3351,31.3255],[-110.6885,31.3249],[-111.042,31.3242],[-111.5162,31.4723],[-111.9905,31.6202],[-112.4647,31.7683],[-112.939,31.9163],[-113.4132,32.0643],[-113.8875,32.2123],[-114.3617,32.3603],[-114.8359,32.5083],[-114.788,32.5648],[-114.7248,32.7153],[-114.8391,32.7047],[-115.1252,32.6833],[-115.4114,32.6619],[-115.6975,32.6405],[-115.9837,32.619],[-116.2698,32.5976],[-116.556,32.5762],[-116.8421,32.5548],[-117.1283,32.5333],[-117.1305,32.5397],[-117.1374,32.6492],[-117.1837,32.6879],[-117.2435,32.664],[-117.2707,32.8062],[-117.2558,32.8734],[-117.263,32.9389],[-117.3188,33.1],[-117.4674,33.2955],[-117.7885,33.5385],[-117.9521,33.6196],[-118.0805,33.7222],[-118.1619,33.7507],[-118.2644,33.7586],[-118.2942,33.7123],[-118.4104,33.7439],[-118.393,33.8583],[-118.5062,34.0174],[-118.5988,34.035],[-118.832,34.0245],[-119.1437,34.112],[-119.2358,34.1641],[-119.2677,34.2574],[-119.4137,34.3386],[-119.6061,34.418],[-119.7132,34.3997],[-119.8533,34.412],[-120.053,34.4693],[-120.1695,34.4765],[-120.3965,34.4596],[-120.4812,34.4716],[-120.5598,34.5439],[-120.6447,34.58],[-120.6267,34.6689],[-120.6376,34.7494],[-120.6249,34.812],[-120.663,34.9493],[-120.6336,35.0765],[-120.6591,35.1224],[-120.707,35.1577],[-120.8574,35.2097],[-120.8849,35.275],[-120.8603,35.3654],[-120.8996,35.4251],[-121.0229,35.4808],[-121.1379,35.6071],[-121.2838,35.6763],[-121.3438,35.7922],[-121.4337,35.8639],[-121.465,35.9274],[-121.6644,36.1541],[-121.8774,36.3311],[-121.9102,36.4329],[-121.9187,36.5724],[-121.8352,36.6575],[-121.79,36.7323],[-121.7945,36.801],[-121.8074,36.8512],[-121.8807,36.9389],[-122.1642,36.991],[-122.3949,37.2075],[-122.4084,37.3731],[-122.4992,37.5426],[-122.5004,37.6528],[-122.5142,37.772],[-122.4456,37.798],[-122.3841,37.7885],[-122.3903,37.7411],[-122.3697,37.6559],[-122.2976,37.5918],[-122.2287,37.5639],[-122.166,37.5017],[-122.119,37.4828],[-122.0705,37.4783],[-122.0965,37.5182],[-122.1241,37.5438],[-122.1581,37.6265],[-122.2222,37.732],[-122.296,37.7903],[-122.3334,37.8966],[-122.3655,37.9212],[-122.3854,37.9606],[-122.3143,38.0073],[-122.217,38.0406],[-122.0867,38.0496],[-121.7168,38.0341],[-121.6381,38.0613],[-121.573,38.0524],[-121.5253,38.0559],[-121.6257,38.0839],[-121.6822,38.0748],[-121.7486,38.0805],[-121.8808,38.075],[-121.9342,38.0868],[-121.9931,38.1201],[-122.0315,38.1235],[-122.1538,38.0655],[-122.2083,38.0726],[-122.3371,38.1359],[-122.3934,38.1448],[-122.4839,38.1088],[-122.4949,37.9536],[-122.4669,37.8382],[-122.5213,37.8264],[-122.5842,37.8741],[-122.6807,37.9023],[-122.7604,37.9457],[-122.8729,38.0261],[-122.932,38.0555],[-122.9988,37.9886],[-123.0015,38.0193],[-122.9682,38.097],[-122.9776,38.2273],[-122.8768,38.1233],[-122.9082,38.1966],[-122.9865,38.2771],[-123.0462,38.3051],[-123.1211,38.4493],[-123.2897,38.5358],[-123.4248,38.6756],[-123.7011,38.9073],[-123.7195,39.111],[-123.8203,39.3684],[-123.7778,39.5149],[-123.7835,39.6187],[-123.8329,39.7755],[-123.8845,39.8608],[-124.1085,40.0945],[-124.324,40.252],[-124.3565,40.3711],[-124.3717,40.4912],[-124.3245,40.5981],[-124.2837,40.7105],[-124.2539,40.7403],[-124.2423,40.7279],[-124.2506,40.7039],[-124.22,40.6965],[-124.2084,40.7461],[-124.1902,40.7717],[-124.2225,40.775],[-124.2192,40.7907],[-124.1999,40.8221],[-124.1331,40.9698],[-124.14,41.1559],[-124.0685,41.3842],[-124.0719,41.4595],[-124.1177,41.6217],[-124.1632,41.719],[-124.2446,41.7879],[-124.2087,41.8886],[-124.2117,41.9846],[-124.3553,42.1229],[-124.41,42.3043],[-124.4205,42.381],[-124.4062,42.5837],[-124.4438,42.6702],[-124.5396,42.8129],[-124.4986,42.9369],[-124.4544,43.0124],[-124.3466,43.3417],[-124.3206,43.3682],[-124.2755,43.3674],[-124.1969,43.4233],[-124.2332,43.4364],[-124.288,43.4097],[-124.2392,43.54],[-124.1844,43.6516],[-124.1487,43.6917],[-124.1307,44.0557],[-124.0992,44.3338],[-124.0475,44.4255],[-124.0654,44.5201],[-124.0445,44.6482],[-124.0592,44.7777],[-123.9486,45.4008],[-123.9631,45.4761],[-123.9293,45.577],[-123.9612,45.843],[-123.9471,46.1406],[-123.9752,46.1783],[-123.9893,46.2194],[-123.9629,46.2254],[-123.9117,46.1822],[-123.6736,46.1826],[-123.5216,46.2227],[-123.4664,46.2094],[-123.4023,46.155],[-123.3216,46.144],[-123.2206,46.1536],[-123.2513,46.1673],[-123.2987,46.1709],[-123.4047,46.221],[-123.4648,46.2711],[-123.6503,46.2677],[-123.6884,46.2999],[-123.8957,46.2678],[-123.9598,46.3007],[-124.0728,46.2794],[-124.0451,46.3729],[-124.0502,46.4905],[-124.0443,46.6051],[-124.0164,46.5214],[-123.9461,46.4326],[-123.9124,46.5333],[-123.8892,46.66],[-123.9577,46.7087],[-124.0717,46.7448],[-124.1125,46.8627],[-123.8429,46.9632],[-123.986,46.9845],[-124.0422,47.0297],[-124.1117,47.0352],[-124.1168,47.0003],[-124.1393,46.9547],[-124.1636,47.0153],[-124.1705,47.0867],[-124.1988,47.2085],[-124.3093,47.4046],[-124.376,47.6586],[-124.4601,47.7842],[-124.6211,47.9042],[-124.6631,47.9741],[-124.7017,48.1517],[-124.68,48.2859],[-124.71,48.3804],[-124.6326,48.375],[-124.4291,48.3008],[-124.1755,48.2424],[-124.0988,48.2],[-123.9758,48.1685],[-123.2944,48.1195],[-123.2499,48.1242],[-123.1619,48.1545],[-123.1244,48.1509],[-123.0242,48.0816],[-122.9739,48.0733],[-122.9089,48.0769],[-122.8609,48.09],[-122.7786,48.1376],[-122.7675,48.12],[-122.7691,48.076],[-122.7397,48.0132],[-122.6795,47.9318],[-122.6566,47.8812],[-122.7784,47.7384],[-122.8018,47.7354],[-122.8054,47.7836],[-122.8214,47.7932],[-123.0506,47.552],[-123.1311,47.4377],[-123.1391,47.3861],[-123.1363,47.3558],[-123.1042,47.3484],[-123.0309,47.3602],[-122.9222,47.4077],[-122.9169,47.418],[-123.0182,47.4011],[-123.0668,47.3997],[-123.0602,47.4537],[-123.0486,47.4793],[-122.9825,47.5594],[-122.9129,47.6074],[-122.8141,47.6585],[-122.7571,47.7005],[-122.7179,47.7621],[-122.6082,47.8355],[-122.5879,47.856],[-122.5927,47.9164],[-122.5857,47.9279],[-122.5328,47.9197],[-122.5108,47.8157],[-122.5239,47.7693],[-122.6184,47.7128],[-122.6302,47.6928],[-122.6136,47.6156],[-122.6283,47.6082],[-122.6643,47.6172],[-122.6755,47.6124],[-122.5858,47.5284],[-122.5574,47.4632],[-122.5536,47.4049],[-122.5779,47.2932],[-122.6039,47.2746],[-122.6486,47.2814],[-122.7077,47.3164],[-122.7209,47.3051],[-122.7678,47.2184],[-122.7833,47.226],[-122.8125,47.329],[-122.8285,47.3366],[-122.9195,47.2896],[-122.9562,47.2446],[-122.9876,47.1726],[-123.0276,47.1389],[-122.9142,47.1315],[-122.812,47.146],[-122.7299,47.1118],[-122.702,47.1109],[-122.6271,47.1442],[-122.6042,47.167],[-122.5422,47.2756],[-122.5111,47.295],[-122.4648,47.2958],[-122.4201,47.3121],[-122.3538,47.3716],[-122.3511,47.3952],[-122.3752,47.5284],[-122.3684,47.6039],[-122.3808,47.6278],[-122.4105,47.6526],[-122.4068,47.6768],[-122.3836,47.7165],[-122.382,47.7523],[-122.4018,47.7843],[-122.3929,47.8206],[-122.3303,47.8986],[-122.3185,47.9331],[-122.242,48.0107],[-122.2613,48.042],[-122.3175,48.0802],[-122.353,48.1138],[-122.3887,48.1664],[-122.4158,48.1839],[-122.4247,48.1759],[-122.3866,48.0899],[-122.3948,48.0841],[-122.494,48.1305],[-122.517,48.1597],[-122.5292,48.1993],[-122.5203,48.2291],[-122.467,48.2585],[-122.4034,48.2692],[-122.4085,48.2939],[-122.4884,48.3743],[-122.5417,48.4109],[-122.5826,48.4287],[-122.6378,48.4333],[-122.6625,48.4464],[-122.669,48.4652],[-122.6573,48.49],[-122.628,48.4979],[-122.5427,48.488],[-122.4968,48.5056],[-122.5011,48.5375],[-122.5148,48.5552],[-122.5127,48.6694],[-122.5451,48.7623],[-122.562,48.778],[-122.5802,48.7796],[-122.5994,48.7671],[-122.653,48.7639],[-122.6859,48.7943],[-122.7225,48.853],[-122.7888,48.993],[-122.6864,48.993],[-122.26,48.993],[-121.8336,48.993],[-121.4072,48.993],[-120.9809,48.993],[-120.5545,48.993],[-120.1281,48.993],[-119.7017,48.993],[-119.2753,48.9931],[-118.8489,48.9931],[-118.4226,48.9931],[-117.9962,48.9931],[-117.5698,48.9931],[-117.1434,48.9931],[-116.717,48.9931],[-116.2906,48.9931],[-115.8643,48.9931],[-115.4379,48.9931],[-115.0115,48.9931],[-114.5851,48.9931],[-114.1587,48.9931],[-113.7324,48.9931],[-113.306,48.9931],[-112.8796,48.9931],[-112.4532,48.9931],[-112.0268,48.9931],[-111.6004,48.9931],[-111.1741,48.9931],[-110.7477,48.9931],[-110.3213,48.9931],[-109.8949,48.9931],[-109.4686,48.9931],[-109.0421,48.9931],[-108.6158,48.9931],[-108.1894,48.9931],[-107.763,48.9931],[-107.3366,48.9931],[-106.9103,48.9931],[-106.4838,48.9931],[-106.0575,48.9931],[-105.6311,48.9931],[-105.2047,48.9931],[-104.7783,48.9931],[-104.352,48.9931],[-103.9256,48.9931],[-103.4992,48.9931],[-103.0728,48.9931],[-102.6464,48.9931],[-102.22,48.9931],[-101.7937,48.9931],[-101.3673,48.9931],[-100.9409,48.9931],[-100.5145,48.9931],[-100.0881,48.9931],[-99.6617,48.9931],[-99.2354,48.9931],[-98.809,48.9932],[-98.3826,48.9932],[-97.9562,48.9932],[-97.5298,48.9932],[-97.1035,48.9932],[-96.6771,48.9932],[-96.2507,48.9932],[-95.8243,48.9932],[-95.3979,48.9932],[-95.1621,48.9917],[-95.1583,49.2031],[-95.1553,49.3697],[-94.9394,49.3494],[-94.8748,49.319],[-94.8543,49.3046],[-94.8604,49.2586],[-94.8426,49.1192],[-94.8035,49.0029],[-94.7128,48.8634],[-94.7125,48.863],[-94.7051,48.8085],[-94.6753,48.7744],[-94.6209,48.7426],[-94.4142,48.7041],[-94.0552,48.659],[-93.8516,48.6073],[-93.8036,48.5489],[-93.7077,48.5254],[-93.5643,48.5369],[-93.4636,48.5613],[-93.3779,48.6166],[-93.258,48.6289],[-93.1552,48.6253],[-93.0517,48.6199],[-92.9962,48.6118],[-92.8367,48.5678],[-92.7327,48.5318],[-92.5833,48.4651],[-92.5006,48.4354],[-92.4609,48.3659],[-92.4146,48.2766],[-92.3484,48.2766],[-92.2987,48.3289],[-92.1718,48.3384],[-92.0052,48.3019],[-91.8584,48.1976],[-91.6473,48.1046],[-91.5183,48.0583],[-91.3872,48.0585],[-91.2207,48.1046],[-91.0435,48.1937],[-90.9161,48.2091],[-90.8403,48.2005],[-90.7973,48.1311],[-90.7444,48.1046],[-90.6071,48.1126],[-90.3201,48.0992],[-90.0918,48.1181],[-90.0399,48.0782],[-89.9937,48.0153],[-89.901,47.9955],[-89.7754,48.0153],[-89.5506,47.9999],[-89.4557,47.9962],[-89.2732,48.02],[-89.1856,48.0474],[-89.0626,48.0938],[-88.8987,48.1557],[-88.6118,48.264],[-88.3782,48.3031],[-88.1606,48.2254],[-87.9875,48.1569],[-87.9205,48.1304],[-87.7439,48.0605],[-87.4942,47.9618],[-87.208,47.8485],[-86.9218,47.7352],[-86.6722,47.6364],[-86.4956,47.5666],[-86.4286,47.5401],[-86.2345,47.4601],[-86.0404,47.38],[-85.8463,47.3],[-85.6522,47.22],[-85.4582,47.1399],[-85.2641,47.06],[-85.0701,46.9799],[-84.876,46.8999],[-84.8271,46.7668],[-84.7794,46.6373],[-84.6658,46.5433],[-84.5618,46.4574],[-84.5016,46.4619],[-84.4405,46.4981],[-84.4017,46.5156],[-84.3367,46.5185],[-84.1922,46.5496],[-84.1495,46.5428],[-84.1252,46.5272],[-84.1232,46.5029],[-84.1281,46.4836],[-84.1505,46.4448],[-84.1152,46.3708],[-84.1078,46.2886],[-84.0884,46.2265],[-84.0292,46.147],[-83.9778,46.0849],[-83.913,46.0729],[-83.7632,46.1091],[-83.6693,46.1228],[-83.616,46.1168],[-83.5248,46.0587],[-83.4801,46.0237],[-83.4695,45.9947],[-83.5927,45.8171],[-83.3973,45.7291],[-83.1793,45.6328],[-82.9193,45.518],[-82.7604,45.4477],[-82.5511,45.3474],[-82.5152,45.2044],[-82.4851,45.0837],[-82.4466,44.9155],[-82.4074,44.7439],[-82.3683,44.573],[-82.3268,44.3916],[-82.2812,44.1922],[-82.2408,44.0153],[-82.1966,43.8222],[-82.1378,43.5709],[-82.1904,43.4741],[-82.3048,43.2632],[-82.4082,43.0727],[-82.4172,43.0174],[-82.4883,42.7395],[-82.5453,42.6247],[-82.6451,42.5581],[-82.7442,42.4935],[-82.8678,42.3852],[-83.0037,42.3317],[-83.0731,42.3003],[-83.1095,42.2507],[-83.1497,42.1419],[-83.1419,41.9759],[-83.03,41.833],[-82.8662,41.753],[-82.69,41.6752],[-82.4391,41.6749],[-82.2133,41.7787],[-81.9742,41.8887],[-81.7609,41.9868],[-81.5073,42.1035],[-81.2776,42.2092],[-81.0282,42.2472],[-80.6826,42.2998],[-80.2476,42.366],[-80.0357,42.4415],[-79.762,42.539],[-79.4462,42.6515],[-79.1737,42.7485],[-79.0367,42.8023],[-78.9393,42.8637],[-78.9151,42.9091],[-78.9209,42.9352],[-78.946,42.9613],[-78.9808,42.9806],[-79.0117,42.997],[-79.0262,43.0173],[-79.0291,43.0618],[-79.048,43.0873],[-79.0661,43.1061],[-79.0592,43.2781],[-79.0831,43.3314],[-79.1719,43.4666],[-79.0025,43.5271],[-78.8456,43.5834],[-78.7204,43.625],[-78.4583,43.6315],[-78.2148,43.6307],[-77.8792,43.6295],[-77.5965,43.6286],[-77.2667,43.6275],[-77.0733,43.6269],[-76.82,43.6288],[-76.6965,43.7848],[-76.5861,43.9243],[-76.4646,44.0576],[-76.2485,44.2141],[-76.1858,44.2422],[-76.1512,44.304],[-76.0202,44.3626],[-75.8759,44.417],[-75.8193,44.468],[-75.7919,44.4971],[-75.4013,44.7723],[-75.1794,44.8994],[-74.9961,44.9701],[-74.8566,45.0039],[-74.7625,44.9991],[-74.7089,45.0039]],[[-72.5098,40.986],[-72.5809,40.9213],[-72.5166,40.9148],[-72.4613,40.9338],[-72.409,40.9722],[-72.2875,41.0241],[-72.1839,41.0468],[-72.1513,41.0515],[-72.1019,41.015],[-72.004,41.0443],[-71.9032,41.0607],[-72.339,40.8941],[-72.4281,40.8754],[-72.5556,40.8258],[-72.6761,40.7906],[-72.7628,40.7778],[-73.1943,40.6542],[-73.2285,40.6515],[-73.2655,40.6636],[-73.6209,40.5999],[-73.7667,40.5927],[-73.8996,40.5705],[-73.8013,40.6218],[-73.7992,40.641],[-73.8227,40.656],[-73.8752,40.6516],[-73.929,40.5988],[-74.0149,40.5812],[-74.032,40.6387],[-74.0034,40.6832],[-73.9646,40.7253],[-73.8792,40.7916],[-73.7572,40.8337],[-73.6952,40.87],[-73.6522,40.838],[-73.6428,40.8813],[-73.6098,40.9062],[-73.5738,40.9196],[-73.4874,40.92],[-73.4409,40.9268],[-73.4072,40.9411],[-73.3727,40.9438],[-73.2782,40.9242],[-73.1858,40.9298],[-73.1113,40.9569],[-73.0338,40.966],[-72.8288,40.9721],[-72.6251,40.9918],[-72.5437,41.027],[-72.3726,41.1255],[-72.2741,41.153],[-72.4274,41.0385],[-72.5098,40.986]],[[-68.1873,44.3325],[-68.2455,44.313],[-68.3093,44.3215],[-68.308,44.2687],[-68.3151,44.2497],[-68.3858,44.2769],[-68.4117,44.2943],[-68.4095,44.3643],[-68.347,44.4304],[-68.2994,44.4565],[-68.238,44.4384],[-68.1909,44.3644],[-68.1873,44.3325]],[[-74.1881,40.5229],[-74.2359,40.5187],[-74.1882,40.6146],[-74.1005,40.6584],[-74.0687,40.6493],[-74.0674,40.6154],[-74.0797,40.5865],[-74.1385,40.5418],[-74.1881,40.5229]],[[-70.5099,41.3763],[-70.7853,41.3274],[-70.8292,41.359],[-70.7605,41.3736],[-70.6737,41.4485],[-70.616,41.4572],[-70.5253,41.4148],[-70.5099,41.3763]],[[-71.2414,41.4919],[-71.2909,41.4646],[-71.3462,41.4694],[-71.3182,41.5063],[-71.3075,41.5605],[-71.2802,41.62],[-71.2645,41.6382],[-71.232,41.6543],[-71.2414,41.4919]],[[-69.9779,41.2656],[-70.0551,41.2495],[-70.2331,41.2863],[-70.0866,41.3176],[-70.0627,41.3285],[-70.0436,41.3744],[-70.0412,41.3975],[-69.9856,41.2986],[-69.9779,41.2656]],[[-75.6357,35.8559],[-75.6508,35.8356],[-75.7172,35.9461],[-75.6489,35.9104],[-75.6367,35.8807],[-75.6357,35.8559]],[[-75.5441,35.2401],[-75.6783,35.2128],[-75.6901,35.2216],[-75.5364,35.2786],[-75.4879,35.4795],[-75.4813,35.5721],[-75.5043,35.7354],[-75.5035,35.7691],[-75.4785,35.7165],[-75.4564,35.5642],[-75.4647,35.4486],[-75.5093,35.2803],[-75.5441,35.2401]],[[-75.7819,35.1902],[-75.9637,35.1188],[-75.9842,35.1231],[-75.8649,35.1741],[-75.7819,35.1902]],[[-76.5037,34.643],[-76.5286,34.6315],[-76.437,34.7563],[-76.2562,34.9147],[-76.2074,34.9389],[-76.3577,34.8037],[-76.5037,34.643]],[[-82.0372,26.4536],[-82.0729,26.4275],[-82.145,26.4467],[-82.1844,26.481],[-82.2014,26.548],[-82.1386,26.477],[-82.1161,26.4609],[-82.0372,26.4536]],[[-82.0838,26.5523],[-82.0852,26.4936],[-82.1356,26.592],[-82.1691,26.7007],[-82.1211,26.6655],[-82.0838,26.5523]],[[-80.3818,25.1423],[-80.5806,24.9542],[-80.5585,25.0013],[-80.4811,25.102],[-80.456,25.1493],[-80.4037,25.1793],[-80.3549,25.2336],[-80.3513,25.297],[-80.2805,25.3413],[-80.2571,25.3476],[-80.3818,25.1423]],[[-91.7937,29.5007],[-91.8309,29.4865],[-91.9962,29.5731],[-92.0066,29.6103],[-91.925,29.6439],[-91.8752,29.641],[-91.7965,29.597],[-91.7677,29.5847],[-91.7543,29.5669],[-91.7619,29.539],[-91.7937,29.5007]],[[-97.0144,27.9016],[-97.036,27.8992],[-96.9876,27.9811],[-96.9787,28.0139],[-96.8993,28.1175],[-96.8574,28.1329],[-96.8397,28.0888],[-96.9213,28.016],[-97.0144,27.9016]],[[-96.7644,28.1526],[-96.8011,28.1484],[-96.7556,28.2024],[-96.6816,28.2297],[-96.5193,28.3334],[-96.4531,28.3406],[-96.4187,28.3763],[-96.4036,28.3816],[-96.4133,28.3378],[-96.5439,28.2756],[-96.7644,28.1526]],[[-97.3536,27.3],[-97.3848,27.2425],[-97.3762,27.3283],[-97.295,27.5231],[-97.13,27.7792],[-97.0605,27.822],[-97.2509,27.5412],[-97.3536,27.3]],[[-95.0397,29.1459],[-95.0896,29.1363],[-94.8717,29.2901],[-94.826,29.3413],[-94.7676,29.3391],[-94.8649,29.2529],[-95.0397,29.1459]],[[-97.1707,26.1594],[-97.1845,26.1129],[-97.2673,26.3298],[-97.4021,26.8205],[-97.4072,27.1002],[-97.386,27.1965],[-97.3512,26.8015],[-97.2022,26.2998],[-97.1707,26.1594]],[[-120.3066,34.0249],[-120.3597,34.0223],[-120.4416,34.0329],[-120.4129,34.0563],[-120.3677,34.0733],[-120.3533,34.0606],[-120.3066,34.0249]],[[-119.438,33.2172],[-119.4825,33.2153],[-119.5437,33.2246],[-119.5752,33.2783],[-119.5251,33.282],[-119.4788,33.2746],[-119.442,33.2324],[-119.438,33.2172]],[[-118.3504,32.8276],[-118.4086,32.8185],[-118.4732,32.8389],[-118.5289,32.9356],[-118.5902,33.0112],[-118.5571,33.0327],[-118.5075,32.9599],[-118.3832,32.8495],[-118.3504,32.8276]],[[-120.0436,33.9188],[-120.1139,33.9049],[-120.1671,33.9181],[-120.2519,34.0139],[-120.0718,34.0265],[-119.9944,33.9849],[-119.9839,33.9733],[-120.0436,33.9188]],[[-119.8824,34.0797],[-119.6789,34.0285],[-119.5691,34.053],[-119.5493,34.0282],[-119.5622,34.0066],[-119.8096,33.9678],[-119.8855,33.9949],[-119.8924,34.0322],[-119.9181,34.0678],[-119.8824,34.0797]],[[-118.3479,33.3857],[-118.2975,33.3121],[-118.3702,33.3212],[-118.4463,33.3171],[-118.4693,33.3571],[-118.492,33.4128],[-118.5073,33.427],[-118.5594,33.432],[-118.5633,33.4371],[-118.5694,33.4642],[-118.5548,33.4771],[-118.3917,33.4151],[-118.3479,33.3857]],[[-122.7821,48.6727],[-122.7688,48.651],[-122.809,48.6298],[-122.8376,48.6266],[-122.8831,48.6606],[-122.903,48.6647],[-122.887,48.6123],[-122.8925,48.5945],[-122.9856,48.6267],[-123.0028,48.6522],[-122.9767,48.6791],[-122.918,48.707],[-122.8977,48.7104],[-122.7821,48.6727]],[[-123.0131,48.5009],[-122.9868,48.468],[-123.0944,48.4891],[-123.1399,48.508],[-123.1534,48.5263],[-123.1696,48.5867],[-123.1622,48.6064],[-123.1142,48.6133],[-123.0242,48.5385],[-123.0131,48.5009]],[[-122.5728,48.1566],[-122.5238,48.0254],[-122.5028,48.0801],[-122.3667,47.9854],[-122.3666,47.9388],[-122.3832,47.9232],[-122.4114,47.9177],[-122.4376,47.9313],[-122.4616,47.964],[-122.4923,47.9813],[-122.5575,47.9925],[-122.5914,48.0296],[-122.6032,48.055],[-122.6063,48.1286],[-122.6227,48.1514],[-122.6573,48.1565],[-122.6904,48.1739],[-122.7415,48.2253],[-122.7487,48.239],[-122.7245,48.2809],[-122.669,48.351],[-122.6286,48.3842],[-122.6035,48.3806],[-122.5725,48.3596],[-122.5355,48.3212],[-122.5424,48.294],[-122.6921,48.2411],[-122.697,48.2287],[-122.6244,48.2138],[-122.5976,48.2004],[-122.5728,48.1566]],[[-71.3653,41.4853],[-71.3931,41.4667],[-71.4034,41.515],[-71.384,41.5706],[-71.3643,41.5718],[-71.3545,41.5423],[-71.3653,41.4853]],[[-74.1332,39.6808],[-74.2505,39.5294],[-74.2532,39.5585],[-74.1067,39.7464],[-74.1332,39.6808]],[[-75.3331,37.8883],[-75.3785,37.8721],[-75.226,38.0723],[-75.1374,38.2401],[-75.0979,38.2981],[-75.1362,38.1805],[-75.2032,38.0724],[-75.3331,37.8883]],[[-76.5462,34.6549],[-76.5685,34.6525],[-76.6078,34.6636],[-76.662,34.6847],[-76.6739,34.7001],[-76.6223,34.6945],[-76.5462,34.6549]],[[-81.3348,24.6505],[-81.3648,24.6299],[-81.3791,24.6363],[-81.3791,24.6663],[-81.4217,24.7326],[-81.4201,24.75],[-81.3223,24.6851],[-81.3198,24.6676],[-81.3348,24.6505]],[[-80.8294,24.8037],[-80.8483,24.8037],[-80.8389,24.8179],[-80.7994,24.8463],[-80.7852,24.8353],[-80.7868,24.821],[-80.8294,24.8037]],[[-80.6383,24.9032],[-80.6651,24.8984],[-80.6257,24.9411],[-80.6146,24.9379],[-80.6383,24.9032]],[[-81.0442,24.7168],[-81.09,24.6931],[-81.1374,24.7105],[-81.0853,24.7342],[-80.9305,24.7595],[-80.9889,24.7279],[-81.0442,24.7168]],[[-81.419,30.9714],[-81.4635,30.7278],[-81.4827,30.8141],[-81.4846,30.8979],[-81.4509,30.9474],[-81.419,30.9714]],[[-81.5667,24.5999],[-81.6315,24.59],[-81.5792,24.6294],[-81.5623,24.6892],[-81.5316,24.6425],[-81.5322,24.6142],[-81.5667,24.5999]],[[-80.1868,27.2784],[-80.1705,27.2048],[-80.2625,27.3756],[-80.3761,27.6434],[-80.4369,27.8505],[-80.3958,27.7945],[-80.3555,27.6786],[-80.1868,27.2784]],[[-81.7838,24.5446],[-81.8092,24.5423],[-81.8114,24.5578],[-81.7677,24.5767],[-81.7387,24.5754],[-81.7397,24.5545],[-81.7838,24.5446]],[[-88.8893,29.7126],[-88.9436,29.6603],[-88.9411,29.6802],[-88.9012,29.7326],[-88.8727,29.753],[-88.8893,29.7126]],[[-88.5581,30.2159],[-88.5707,30.2048],[-88.6592,30.2256],[-88.7131,30.2449],[-88.7229,30.2643],[-88.574,30.2292],[-88.5581,30.2159]],[[-88.0713,30.2523],[-88.1593,30.2309],[-88.2897,30.2329],[-88.3163,30.2404],[-88.2639,30.2547],[-88.1094,30.2737],[-88.0713,30.2523]],[[-89.224,30.0841],[-89.2205,30.0376],[-89.2694,30.0607],[-89.342,30.0628],[-89.3101,30.0787],[-89.2876,30.0942],[-89.2765,30.1108],[-89.1847,30.1687],[-89.2107,30.1262],[-89.224,30.0841]],[[-88.8274,29.8077],[-88.8557,29.7759],[-88.828,29.9284],[-88.8669,30.0567],[-88.8259,30.0004],[-88.8126,29.9334],[-88.8274,29.8077]],[[-84.9079,29.6426],[-85.0083,29.6066],[-85.1167,29.6328],[-85.0493,29.6378],[-85.0005,29.6272],[-84.877,29.6787],[-84.8122,29.7176],[-84.7372,29.7324],[-84.9079,29.6426]],[[-122.8531,47.2047],[-122.8626,47.1851],[-122.8768,47.1861],[-122.908,47.2261],[-122.9119,47.2543],[-122.8851,47.2747],[-122.8492,47.2163],[-122.8531,47.2047]],[[-122.3941,47.3953],[-122.3987,47.3725],[-122.4371,47.3548],[-122.457,47.3593],[-122.4582,47.3861],[-122.4686,47.3902],[-122.5099,47.358],[-122.5068,47.4217],[-122.4865,47.4888],[-122.4686,47.49],[-122.4421,47.4461],[-122.3941,47.3953]],[[-122.4973,47.5946],[-122.5026,47.5754],[-122.5578,47.5983],[-122.5759,47.6195],[-122.5737,47.6668],[-122.5601,47.6978],[-122.5498,47.704],[-122.5172,47.6906],[-122.5079,47.6827],[-122.4973,47.5946]],[[-122.8209,48.4313],[-122.8366,48.4215],[-122.89,48.4347],[-122.9216,48.4569],[-122.9323,48.4848],[-122.9122,48.538],[-122.8855,48.5516],[-122.8689,48.5486],[-122.8619,48.5019],[-122.8146,48.4523],[-122.8209,48.4313]],[[-68.6232,44.196],[-68.6612,44.1763],[-68.7017,44.1827],[-68.703,44.232],[-68.6908,44.2487],[-68.6768,44.2562],[-68.656,44.2423],[-68.6232,44.196]]],fr:[[[9.4804,42.8054],[9.4542,42.6586],[9.4732,42.6156],[9.5094,42.5856],[9.5262,42.5526],[9.5564,42.1609],[9.5507,42.1297],[9.4284,41.9724],[9.4009,41.9262],[9.3948,41.7312],[9.3742,41.6788],[9.3309,41.6271],[9.2534,41.4601],[9.1861,41.3849],[9.003,41.4766],[8.895,41.5162],[8.8421,41.5589],[8.8075,41.5884],[8.8298,41.6277],[8.879,41.6686],[8.8868,41.7007],[8.771,41.7371],[8.718,41.7614],[8.7187,41.804],[8.7587,41.8704],[8.7404,41.9251],[8.6736,41.9224],[8.6219,41.9307],[8.6151,41.9591],[8.6534,41.9956],[8.7025,42.0431],[8.701,42.0956],[8.6416,42.1182],[8.5878,42.1608],[8.5662,42.2188],[8.6079,42.2584],[8.6755,42.284],[8.6259,42.3434],[8.5924,42.3447],[8.5656,42.3577],[8.5875,42.3853],[8.64,42.4266],[8.7131,42.5498],[8.8148,42.6079],[8.9949,42.6453],[9.0437,42.6617],[9.0884,42.705],[9.1379,42.7329],[9.198,42.7292],[9.2535,42.7125],[9.2877,42.6946],[9.3134,42.7132],[9.3384,42.7669],[9.323,42.8141],[9.331,42.9438],[9.3632,43.0174],[9.4152,43.0215],[9.4633,42.981],[9.4608,42.9452],[9.4786,42.8605],[9.4804,42.8054]],[[7.6156,47.5927],[7.4949,47.5474],[7.4674,47.5077],[7.42,47.4552],[7.3432,47.4331],[7.2657,47.4258],[7.2031,47.4327],[7.1675,47.4537],[7.1692,47.4732],[7.136,47.4898],[7.0534,47.4894],[6.9684,47.4532],[6.9004,47.3942],[6.9215,47.3612],[6.9841,47.3525],[7.0006,47.3395],[7.0006,47.3225],[6.9785,47.3021],[6.9521,47.2672],[6.8207,47.1632],[6.6881,47.0583],[6.6669,47.0265],[6.6248,47.0043],[6.4562,46.9483],[6.4386,46.9259],[6.429,46.8323],[6.4102,46.7554],[6.2852,46.6831],[6.1607,46.611],[6.1297,46.567],[6.107,46.5161],[6.068,46.4585],[6.0603,46.4282],[6.1232,46.3786],[6.1159,46.3376],[6.0959,46.2794],[6.0361,46.2381],[5.97,46.2147],[5.9715,46.1512],[6.0066,46.1423],[6.0866,46.147],[6.1994,46.1931],[6.2729,46.2522],[6.2296,46.3084],[6.2242,46.3194],[6.2347,46.3326],[6.3219,46.3937],[6.4289,46.4305],[6.5782,46.4374],[6.7581,46.4158],[6.7761,46.4066],[6.7674,46.3692],[6.7842,46.314],[6.8168,46.2752],[6.7721,46.1651],[6.8057,46.1307],[6.858,46.0894],[6.8973,46.0518],[6.9537,46.0171],[7.0039,45.9588],[7.0211,45.9258],[6.9408,45.8684],[6.8045,45.8146],[6.7892,45.7801],[6.7909,45.7409],[6.8063,45.71],[6.8814,45.6704],[6.9624,45.5806],[7.0137,45.5005],[7.1261,45.4237],[7.1534,45.4009],[7.1464,45.3817],[7.1168,45.349],[7.0783,45.2399],[7.0324,45.2226],[6.9813,45.2156],[6.8423,45.1356],[6.7804,45.1453],[6.6923,45.1443],[6.6277,45.118],[6.6348,45.0682],[6.6914,45.0226],[6.7247,44.973],[6.7382,44.9214],[6.8011,44.8832],[6.8894,44.8603],[6.9398,44.8587],[6.9729,44.845],[6.9927,44.8273],[7.0307,44.7167],[7.0079,44.689],[6.9604,44.6771],[6.9319,44.6316],[6.8752,44.5646],[6.843,44.5107],[6.8786,44.4633],[6.8938,44.4282],[6.8748,44.392],[6.9002,44.3357],[6.9673,44.28],[7.1494,44.2017],[7.3186,44.138],[7.3709,44.1274],[7.5994,44.1684],[7.6372,44.1648],[7.665,44.116],[7.6771,44.0832],[7.6515,44.0336],[7.5896,43.9654],[7.5227,43.9111],[7.482,43.8649],[7.4905,43.8229],[7.4932,43.7671],[7.4387,43.7504],[7.4369,43.7615],[7.4145,43.7709],[7.395,43.7653],[7.3801,43.7532],[7.3777,43.7317],[7.2615,43.6961],[7.1814,43.6591],[6.8647,43.4383],[6.7166,43.3736],[6.6874,43.3346],[6.6572,43.2617],[6.5702,43.1991],[6.494,43.1693],[6.3054,43.1387],[6.1159,43.0724],[6.0306,43.101],[5.8095,43.0979],[5.6716,43.1778],[5.4065,43.2285],[5.3202,43.3449],[5.1995,43.3525],[5.1204,43.349],[5.0731,43.3666],[5.0608,43.4063],[5.0598,43.4445],[4.976,43.427],[4.9119,43.427],[4.8737,43.4116],[4.8436,43.3939],[4.8079,43.4052],[4.7872,43.4014],[4.7891,43.3789],[4.7121,43.3733],[4.6287,43.3871],[4.4098,43.4472],[4.3762,43.4564],[4.2242,43.4796],[4.1628,43.5037],[4.1131,43.563],[4.0751,43.5818],[4.0526,43.5931],[3.9108,43.5631],[3.8616,43.5164],[3.7848,43.4616],[3.2589,43.1932],[3.1629,43.0808],[3.0518,42.9151],[3.0431,42.8379],[3.0909,42.5909],[3.1979,42.4612],[3.2114,42.4312],[3.1521,42.431],[3.0526,42.4472],[2.97,42.4672],[2.8914,42.4561],[2.8156,42.4292],[2.7494,42.413],[2.7019,42.4085],[2.67,42.393],[2.6548,42.3621],[2.6517,42.3405],[2.568,42.3458],[2.3744,42.3903],[2.2004,42.4209],[2.0983,42.3861],[2.0327,42.3535],[1.9865,42.3585],[1.9515,42.3928],[1.9279,42.4263],[1.8598,42.4571],[1.7061,42.5033],[1.714,42.5256],[1.7402,42.5567],[1.7395,42.5759],[1.7099,42.6044],[1.5682,42.635],[1.5014,42.6427],[1.4589,42.6217],[1.4283,42.5959],[1.3494,42.6907],[1.2933,42.71],[1.2083,42.7131],[1.1111,42.742],[1.0101,42.779],[.7645,42.838],[.6969,42.8451],[.6698,42.8357],[.6518,42.8004],[.642,42.7006],[.6316,42.6896],[.5177,42.6863],[.3772,42.7001],[.3129,42.6933],[.2555,42.6929],[.2014,42.7193],[-.0412,42.6891],[-.0815,42.7039],[-.14,42.7489],[-.2053,42.7853],[-.2561,42.804],[-.2993,42.8253],[-.3386,42.8288],[-.3984,42.8081],[-.4812,42.7993],[-.5498,42.802],[-.5864,42.799],[-.7402,42.9095],[-.7626,42.9398],[-.8392,42.9482],[-.9338,42.9495],[-1.1754,43.0211],[-1.2854,43.0596],[-1.3016,43.0825],[-1.3,43.101],[-1.3188,43.097],[-1.3527,43.0643],[-1.3705,43.0376],[-1.394,43.0326],[-1.4288,43.0368],[-1.4608,43.0518],[-1.4805,43.0711],[-1.4594,43.105],[-1.4226,43.1491],[-1.4073,43.1971],[-1.4107,43.2401],[-1.4717,43.2677],[-1.5615,43.2792],[-1.6271,43.2825],[-1.7128,43.307],[-1.7533,43.3247],[-1.7927,43.3726],[-1.794,43.4073],[-1.6314,43.438],[-1.4849,43.5638],[-1.346,44.0202],[-1.2455,44.5599],[-1.1708,44.6618],[-1.077,44.6898],[-1.1529,44.764],[-1.2004,44.7265],[-1.2203,44.6866],[-1.2452,44.6667],[-1.1891,45.1615],[-1.1491,45.3426],[-1.081,45.5324],[-.9417,45.4571],[-.8263,45.3807],[-.7667,45.3144],[-.6911,45.0935],[-.634,45.0471],[-.5485,45.0006],[-.5823,45.0514],[-.6411,45.0902],[-.7331,45.3846],[-.7908,45.468],[-.8807,45.5382],[-1.17,45.6859],[-1.196,45.7145],[-1.21,45.7709],[-1.1144,45.7685],[-1.0317,45.7411],[-1.0415,45.7727],[-1.066,45.8057],[-1.1044,45.9253],[-1.1364,46.2048],[-1.132,46.2527],[-1.1463,46.3114],[-1.2388,46.3245],[-1.3128,46.3269],[-1.3925,46.3501],[-1.7865,46.5148],[-1.9214,46.6848],[-2.0594,46.8103],[-2.0925,46.865],[-2.0903,46.9205],[-2.0189,47.0376],[-2.0819,47.1116],[-2.1436,47.1263],[-2.1971,47.1629],[-2.1486,47.2239],[-2.1083,47.2629],[-2.0276,47.2736],[-1.9217,47.2606],[-1.8213,47.2253],[-1.7425,47.216],[-1.9754,47.3107],[-2.353,47.2788],[-2.4344,47.291],[-2.5031,47.3121],[-2.53,47.3816],[-2.4763,47.4129],[-2.4277,47.4709],[-2.4827,47.5116],[-2.5541,47.5271],[-2.6659,47.5262],[-2.7703,47.5139],[-2.7968,47.5373],[-2.7331,47.6018],[-2.7872,47.6255],[-2.8594,47.6145],[-2.9641,47.6011],[-3.0642,47.6213],[-3.1588,47.6947],[-3.2216,47.6941],[-3.2647,47.6851],[-3.3286,47.7133],[-3.3959,47.7204],[-3.4439,47.711],[-3.5078,47.7531],[-3.9009,47.8375],[-4.0707,47.8479],[-4.2264,47.8096],[-4.3121,47.8229],[-4.3751,47.8774],[-4.428,47.9689],[-4.6788,48.0395],[-4.6292,48.0858],[-4.5124,48.0967],[-4.3778,48.1288],[-4.3294,48.17],[-4.4346,48.218],[-4.5122,48.2297],[-4.5443,48.247],[-4.5771,48.29],[-4.5307,48.3097],[-4.4979,48.2993],[-4.4033,48.2931],[-4.2414,48.3037],[-4.3018,48.3471],[-4.3644,48.3567],[-4.3932,48.3676],[-4.5248,48.3723],[-4.5847,48.3575],[-4.7194,48.3631],[-4.7485,48.41],[-4.7625,48.4502],[-4.7208,48.5399],[-4.5312,48.62],[-4.0589,48.7075],[-3.8557,48.6947],[-3.7148,48.7105],[-3.546,48.7657],[-3.4715,48.8129],[-3.2314,48.8408],[-3.0032,48.7907],[-2.7929,48.6011],[-2.6923,48.5368],[-2.4462,48.6483],[-2.0794,48.645],[-2.0037,48.5821],[-1.9731,48.6351],[-1.9057,48.6971],[-1.852,48.6688],[-1.8247,48.6305],[-1.4376,48.6414],[-1.3765,48.6526],[-1.4805,48.6976],[-1.5655,48.8055],[-1.5831,49.2024],[-1.6903,49.3132],[-1.8134,49.4901],[-1.8701,49.5951],[-1.8754,49.6314],[-1.8564,49.6838],[-1.7051,49.681],[-1.5882,49.6677],[-1.3657,49.7073],[-1.2586,49.6802],[-1.2649,49.5982],[-1.2323,49.4949],[-1.195,49.4448],[-1.1385,49.3879],[-.9591,49.3932],[-.7655,49.3597],[-.5209,49.3545],[-.1635,49.2968],[-.0112,49.3302],[.1361,49.4015],[.4169,49.4484],[.4393,49.4732],[.2776,49.4633],[.1294,49.5084],[.1094,49.5575],[.1266,49.6016],[.1867,49.703],[.6162,49.8629],[.9241,49.9102],[1.2455,49.9982],[1.4072,50.0885],[1.5141,50.2051],[1.5484,50.2307],[1.5928,50.2522],[1.5516,50.2939],[1.5795,50.7393],[1.6096,50.8195],[1.6723,50.885],[1.7677,50.9357],[1.9125,50.9906],[2.4457,51.0665],[2.5249,51.0971],[2.536,51.0495],[2.5748,50.9886],[2.6015,50.9553],[2.5793,50.9118],[2.5968,50.8759],[2.6691,50.8114],[2.7594,50.7506],[2.8397,50.7118],[2.8624,50.716],[2.922,50.7271],[3.0229,50.7669],[3.1068,50.7794],[3.1549,50.7489],[3.182,50.7317],[3.235,50.6629],[3.2498,50.5912],[3.2733,50.5315],[3.3162,50.5074],[3.477,50.4995],[3.5954,50.4773],[3.6268,50.4573],[3.6673,50.3248],[3.6894,50.3061],[3.7188,50.3217],[3.748,50.3435],[3.7886,50.347],[3.8581,50.3386],[3.9497,50.3359],[4.0441,50.3213],[4.1746,50.2465],[4.1696,50.2218],[4.1441,50.1784],[4.1353,50.1438],[4.1577,50.1299],[4.1922,50.0941],[4.1839,50.0528],[4.1503,50.0239],[4.1368,50],[4.137,49.9845],[4.1493,49.9716],[4.1761,49.9603],[4.3688,49.945],[4.545,49.9603],[4.6562,50.0024],[4.6751,50.0469],[4.7066,50.0971],[4.7729,50.1391],[4.8187,50.1532],[4.8605,50.1359],[4.79,49.9596],[4.8415,49.9145],[4.8491,49.8471],[4.8676,49.7881],[4.9306,49.7893],[5.0069,49.7784],[5.061,49.7565],[5.1241,49.7215],[5.215,49.6893],[5.2788,49.6779],[5.302,49.651],[5.3535,49.6198],[5.4347,49.5545],[5.5073,49.5109],[5.5424,49.511],[5.6101,49.5282],[5.7104,49.5392],[5.7897,49.5383],[5.8234,49.5051],[5.9014,49.4897],[5.9289,49.4775],[5.9595,49.4546],[6.0114,49.4455],[6.0741,49.4546],[6.1199,49.4852],[6.1811,49.4989],[6.2422,49.4943],[6.2773,49.4775],[6.3443,49.4527],[6.3822,49.4582],[6.4581,49.4429],[6.5343,49.3947],[6.5663,49.3462],[6.5747,49.3197],[6.6076,49.2909],[6.7354,49.1606],[6.7763,49.1542],[6.8207,49.1739],[6.8495,49.202],[6.8912,49.2075],[6.9583,49.1946],[7.0015,49.1799],[7.0222,49.1234],[7.0367,49.1127],[7.0657,49.1249],[7.1174,49.1275],[7.1999,49.1136],[7.3134,49.1295],[7.4042,49.1531],[7.4506,49.1522],[7.5255,49.0864],[7.6109,49.0618],[7.7992,49.0419],[8.0013,49.0109],[8.0807,48.9859],[8.1349,48.9736],[8.1403,48.8864],[8.124,48.8733],[7.9228,48.6985],[7.838,48.636],[7.7948,48.5468],[7.7651,48.41],[7.7057,48.28],[7.6166,48.1568],[7.5842,48.0643],[7.6085,48.0026],[7.5933,47.9057],[7.5386,47.7736],[7.5294,47.6739],[7.5654,47.6065],[7.6156,47.5927]],[[-1.1783,45.9041],[-1.2136,45.8166],[-1.2803,45.8971],[-1.3687,45.9677],[-1.3889,46.033],[-1.3887,46.0504],[-1.2851,46.0027],[-1.1783,45.9041]]],es:[[[1.5939,38.6721],[1.5712,38.6588],[1.505,38.671],[1.4058,38.671],[1.402,38.7114],[1.4172,38.7396],[1.4363,38.7682],[1.4969,38.7119],[1.5927,38.7015],[1.5939,38.6721]],[[3.1453,39.7901],[3.2411,39.7567],[3.3422,39.7867],[3.3959,39.7773],[3.4489,39.7612],[3.4618,39.6978],[3.4146,39.6271],[3.3487,39.5557],[3.293,39.4771],[3.2447,39.3866],[3.1546,39.3333],[3.0729,39.3013],[2.9001,39.3684],[2.7998,39.3851],[2.7698,39.4103],[2.746,39.5103],[2.7006,39.5421],[2.6341,39.5562],[2.5759,39.5307],[2.4995,39.4779],[2.4588,39.5305],[2.3943,39.5404],[2.37,39.5721],[2.3713,39.6131],[2.785,39.8548],[2.9048,39.9083],[3.1587,39.9705],[3.1976,39.9611],[3.1645,39.9242],[3.167,39.9077],[3.1986,39.8898],[3.1909,39.8614],[3.1587,39.8366],[3.1453,39.7901]],[[4.2937,39.8418],[4.2753,39.8303],[3.9677,39.9459],[3.8672,39.9587],[3.8427,39.9764],[3.8454,40.0365],[3.8534,40.063],[4.0592,40.0751],[4.2258,40.0324],[4.3151,39.9172],[4.3221,39.8975],[4.2937,39.8418]],[[1.4452,38.9187],[1.409,38.8573],[1.2569,38.879],[1.2233,38.9039],[1.2563,38.9734],[1.2998,38.9817],[1.3025,39.0312],[1.3486,39.0808],[1.5645,39.121],[1.6132,39.0874],[1.6236,39.0388],[1.4945,38.9325],[1.4452,38.9187]],[[-1.794,43.4073],[-1.7927,43.3726],[-1.7533,43.3247],[-1.7128,43.307],[-1.6271,43.2825],[-1.5615,43.2792],[-1.4717,43.2677],[-1.4107,43.2401],[-1.4073,43.1971],[-1.4226,43.1491],[-1.4594,43.105],[-1.4805,43.0711],[-1.4608,43.0518],[-1.4288,43.0368],[-1.394,43.0326],[-1.3705,43.0376],[-1.3527,43.0643],[-1.3188,43.097],[-1.3,43.101],[-1.3016,43.0825],[-1.2854,43.0596],[-1.1754,43.0211],[-.9338,42.9495],[-.8392,42.9482],[-.7626,42.9398],[-.7402,42.9095],[-.5864,42.799],[-.5498,42.802],[-.4812,42.7993],[-.3984,42.8081],[-.3386,42.8288],[-.2993,42.8253],[-.2561,42.804],[-.2053,42.7853],[-.14,42.7489],[-.0815,42.7039],[-.0412,42.6891],[.2014,42.7193],[.2555,42.6929],[.3129,42.6933],[.3772,42.7001],[.5177,42.6863],[.6316,42.6896],[.642,42.7006],[.6518,42.8004],[.6698,42.8357],[.6969,42.8451],[.7645,42.838],[1.0101,42.779],[1.1111,42.742],[1.2083,42.7131],[1.2933,42.71],[1.3494,42.6907],[1.4283,42.5959],[1.4148,42.5484],[1.422,42.5308],[1.4303,42.4979],[1.4281,42.4613],[1.4488,42.4375],[1.4862,42.4345],[1.5341,42.4417],[1.5864,42.456],[1.6785,42.4967],[1.7061,42.5033],[1.8598,42.4571],[1.9279,42.4263],[1.9515,42.3928],[1.9865,42.3585],[2.0327,42.3535],[2.0983,42.3861],[2.2004,42.4209],[2.3744,42.3903],[2.568,42.3458],[2.6517,42.3405],[2.6548,42.3621],[2.67,42.393],[2.7019,42.4085],[2.7494,42.413],[2.8156,42.4292],[2.8914,42.4561],[2.97,42.4672],[3.0526,42.4472],[3.1521,42.431],[3.2114,42.4312],[3.2398,42.3679],[3.2879,42.3437],[3.3067,42.289],[3.2187,42.2604],[3.1664,42.2565],[3.1504,42.1625],[3.1752,42.136],[3.2246,42.1111],[3.2381,42.0822],[3.248,41.9442],[3.1469,41.861],[3.0049,41.7674],[2.3109,41.4665],[2.1456,41.3208],[2.0826,41.2874],[1.5666,41.1956],[1.2059,41.0976],[1.0329,41.0621],[.8169,40.8916],[.7146,40.8229],[.7961,40.8038],[.8911,40.7224],[.8592,40.6862],[.7206,40.6305],[.6601,40.6133],[.6271,40.6222],[.5961,40.6145],[.3637,40.319],[.1584,40.1066],[.0431,40.014],[-.0751,39.8759],[-.327,39.5199],[-.329,39.4171],[-.2049,39.0626],[-.1338,38.9695],[-.0341,38.8912],[.1549,38.8247],[.2016,38.7592],[.1363,38.6968],[-.0527,38.5857],[-.3812,38.4356],[-.5208,38.3173],[-.5507,38.2031],[-.6468,38.1519],[-.6832,37.992],[-.7416,37.8861],[-.7527,37.8502],[-.8146,37.7699],[-.8231,37.7116],[-.7216,37.6311],[-.7719,37.5962],[-.8222,37.5808],[-.9381,37.5713],[-1.3275,37.5611],[-1.641,37.387],[-1.7976,37.2329],[-1.9393,36.9459],[-2.1115,36.7767],[-2.1877,36.7455],[-2.3056,36.8198],[-2.4528,36.8312],[-2.5957,36.8065],[-2.6706,36.7476],[-2.7875,36.7147],[-2.9019,36.7432],[-3.1492,36.7585],[-3.2591,36.7558],[-3.4312,36.7079],[-3.5788,36.7398],[-3.8278,36.7561],[-4.3668,36.7181],[-4.4349,36.7002],[-4.5022,36.6292],[-4.6741,36.5064],[-4.9353,36.5021],[-5.1715,36.4238],[-5.2305,36.3736],[-5.3297,36.2357],[-5.3609,36.1349],[-5.3816,36.1341],[-5.4072,36.1589],[-5.4436,36.1506],[-5.4625,36.0738],[-5.5513,36.0388],[-5.6255,36.0259],[-5.8084,36.0883],[-5.9607,36.1817],[-6.0407,36.1884],[-6.1705,36.3338],[-6.2263,36.4265],[-6.2659,36.5265],[-6.2577,36.5648],[-6.2689,36.5967],[-6.3841,36.637],[-6.4123,36.7289],[-6.3283,36.8481],[-6.2594,36.899],[-6.2168,36.9136],[-6.3209,36.9085],[-6.3962,36.8316],[-6.4924,36.9546],[-6.8846,37.1942],[-6.8594,37.2492],[-6.8638,37.2789],[-6.9295,37.2149],[-6.9747,37.1984],[-7.175,37.2088],[-7.4062,37.1794],[-7.4672,37.428],[-7.496,37.5236],[-7.5035,37.5855],[-7.4439,37.7283],[-7.3789,37.7864],[-7.2922,37.9064],[-7.1854,38.0063],[-7.0725,38.03],[-7.0229,38.0447],[-6.9811,38.122],[-6.9576,38.1879],[-6.9748,38.1944],[-7.1064,38.181],[-7.343,38.4574],[-7.3358,38.5015],[-7.306,38.5668],[-7.2864,38.6494],[-7.2815,38.7146],[-7.2199,38.7705],[-7.1255,38.827],[-7.046,38.907],[-7.0062,38.9853],[-6.9979,39.0564],[-7.043,39.1071],[-7.1724,39.1352],[-7.3058,39.3381],[-7.3354,39.4651],[-7.3627,39.4783],[-7.4451,39.5362],[-7.5242,39.6447],[-7.5357,39.6616],[-7.4541,39.6807],[-7.1177,39.6817],[-7.0474,39.7056],[-7.0367,39.714],[-6.9754,39.7984],[-6.9112,39.9371],[-6.8961,40.0218],[-6.9164,40.0568],[-7.0278,40.1426],[-7.0326,40.1679],[-7.0147,40.2084],[-6.9484,40.2516],[-6.8589,40.3007],[-6.8102,40.3431],[-6.8218,40.3763],[-6.8479,40.411],[-6.8521,40.4433],[-6.8357,40.4832],[-6.8298,40.6191],[-6.8184,40.6541],[-6.8359,40.7775],[-6.8577,40.8783],[-6.9285,41.0091],[-6.9155,41.038],[-6.8828,41.0624],[-6.7758,41.1077],[-6.6901,41.2145],[-6.5659,41.3037],[-6.4031,41.3754],[-6.2894,41.455],[-6.2443,41.5159],[-6.2125,41.532],[-6.2217,41.5604],[-6.2431,41.6018],[-6.3081,41.6422],[-6.3917,41.6654],[-6.4847,41.6644],[-6.5422,41.6725],[-6.559,41.7041],[-6.5526,41.7896],[-6.5575,41.8741],[-6.5753,41.9131],[-6.6183,41.9424],[-6.7036,41.9346],[-6.7773,41.9585],[-6.8332,41.9642],[-6.8655,41.9453],[-7.0305,41.9506],[-7.0991,41.9642],[-7.1471,41.9812],[-7.1779,41.9717],[-7.1954,41.9552],[-7.1983,41.9294],[-7.2096,41.8953],[-7.2686,41.8644],[-7.4036,41.8337],[-7.5126,41.836],[-7.6126,41.858],[-7.6447,41.874],[-7.6931,41.8885],[-7.8964,41.8706],[-7.9208,41.8836],[-7.991,41.8519],[-8.0944,41.8142],[-8.1525,41.812],[-8.1735,41.82],[-8.1813,41.837],[-8.2248,41.8959],[-8.2133,41.9271],[-8.13,42.0182],[-8.1393,42.0399],[-8.1736,42.0694],[-8.2042,42.1119],[-8.2131,42.1337],[-8.2661,42.1374],[-8.3226,42.1151],[-8.5381,42.0693],[-8.5896,42.0527],[-8.683,42.0085],[-8.7771,41.9411],[-8.8523,41.9269],[-8.8783,41.9469],[-8.8872,42.1053],[-8.7725,42.2106],[-8.6909,42.2742],[-8.7292,42.287],[-8.8158,42.2853],[-8.81,42.3345],[-8.7694,42.3582],[-8.73,42.4117],[-8.7762,42.4348],[-8.8121,42.4701],[-8.8099,42.5624],[-8.7999,42.5999],[-8.8115,42.6403],[-8.9878,42.5856],[-9.0331,42.5938],[-9.0351,42.6624],[-8.9372,42.7667],[-8.9272,42.7986],[-9.0416,42.814],[-9.1272,42.8652],[-9.1794,42.911],[-9.2352,42.9769],[-9.2356,43.0358],[-9.1781,43.174],[-9.0956,43.2142],[-9.0245,43.239],[-8.8737,43.3344],[-8.6656,43.3166],[-8.5371,43.3371],[-8.4216,43.3858],[-8.3555,43.3968],[-8.2489,43.4394],[-8.2523,43.4969],[-8.2889,43.5396],[-8.2567,43.5799],[-8.1372,43.6291],[-8.0047,43.6944],[-7.8527,43.707],[-7.6981,43.7646],[-7.5946,43.7273],[-7.5036,43.7399],[-7.3993,43.6958],[-7.262,43.5946],[-7.061,43.554],[-6.9007,43.5856],[-6.6173,43.5924],[-6.4757,43.5789],[-6.2241,43.6039],[-6.0801,43.5949],[-5.8467,43.6451],[-5.6658,43.5825],[-5.3157,43.5532],[-5.1053,43.5019],[-4.523,43.4157],[-4.3128,43.4147],[-4.0153,43.4631],[-3.8894,43.4994],[-3.774,43.4779],[-3.6046,43.5195],[-3.5236,43.511],[-3.4179,43.4517],[-3.0456,43.3716],[-2.9477,43.4397],[-2.875,43.4544],[-2.6071,43.4127],[-2.3371,43.328],[-2.1967,43.3219],[-1.9913,43.3451],[-1.8285,43.4008],[-1.794,43.4073]]]};var Go=6378137,Fi=Math.PI/180,$f=n=>n*Fi*Go,Kf=n=>Math.asinh(Math.tan(n*Fi))*Go,jf=n=>n/(Go*Fi),cc=n=>Math.atan(Math.sinh(n/Go))/Fi,Qn=([n,e],[t,r,i,s])=>n>=t&&n<=i&&e>=r&&e<=s,Qf=([n,e,t,r])=>[[n,r],[t,r],[t,e],[n,e]],ed=860/(111320*Math.cos(42.3571895*Fi)),td=860/111320,Wo=[{key:"orchard",label:"Oakland County \xB7 2025",credit:"Oakland County, Michigan (2025)",bounds:[-83.3797,42.48845,-83.3602,42.49725],url:"./orchard-2025.jpg",resolution:.41},{key:"detroit",label:"Wayne State \xB7 2022",credit:"USDA NAIP via USGS",bounds:[-83.0709436-ed,42.3571895-td,-83.0709436+ed,42.3571895+td],url:"./detroit-naip.jpg",resolution:.6}],nd="https://wmts.terrascope.be/?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&LAYER=esa-worldcover-s2rgbnir-10m-2021-v2_tcc&STYLE=default&TIME=2021-01-01&TILEMATRIXSET=EPSG:3857&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}&FORMAT=image/png",om="\xA9 ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium",uc={fr:{key:"fr",label:"IGN France \xB7 BD ORTHO",credit:"\xA9 IGN France \xB7 BD ORTHO\xAE \xB7 Licence Ouverte 2.0 \xB7 "+new Date().toISOString().slice(0,10),resolution:.2,url:"https://data.geopf.fr/wms-r",wms:"ORTHOIMAGERY.ORTHOPHOTOS"},es:{key:"es",label:"Spain \xB7 PNOA",credit:"Ortofoto PNOA vigente \xA9 Instituto Geogr\xE1fico Nacional de Espa\xF1a",resolution:.25,url:"https://www.ign.es/wms-inspire/pnoa-ma",wms:"OI.OrthoimageCoverage"},oak:{key:"oak",label:"Oakland County \xB7 2025",credit:Wo[0].credit,resolution:.0762,url:"https://gisservices.oakgov.com/arcgis/rest/services/ImageServices/EnterpriseOrthoTC2025ImageService/ImageServer/exportImage"},us:{key:"us",label:"USDA aerial",credit:"USDA NAIP via USGS",resolution:.6,url:"https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage"}};function fc(n,e){if(e.satellite)return null;if(e.allowOakland!==!1&&Jf(n))return uc.oak;if(e.allowUSGS!==!1&&Qn(n,[-124.8,24.5,-66.94,49.45])&&lc.us.some(t=>[[0,0],[.012,0],[-.012,0],[0,.012],[0,-.012]].some(([r,i])=>Ft([n[0]+r,n[1]+i],t))))return uc.us;if(e.allowIGN!==!1&&Qn(n,[-10,36,11,52])){for(let t of["fr","es"])if(lc[t].some(r=>Ft(n,r)))return uc[t]}return null}function dc(n,e,t,r){let[i,s,o,a]=e,l=$f(i),c=$f(o),u=Kf(s),d=Kf(a),f=(l+c)/2,h=(d+u)/2,g=Math.cos(cc(h)*Fi),x=(c-l)*1.26,m=(d-u)*1.26,p=Math.max(n.resolution/g,Math.max(x,m)/2048,(c-l)/t/1.35,(d-u)/r/1.35),M=Math.max(2,Math.round(x/p)),_=Math.max(2,Math.round(m/p)),v=[f-x/2,h-m/2,f+x/2,h+m/2],T=[jf(v[0]),cc(v[1]),jf(v[2]),cc(v[3])],w=new URL(n.url);return w.search=new URLSearchParams(n.wms?{SERVICE:"WMS",VERSION:"1.3.0",REQUEST:"GetMap",LAYERS:n.wms,STYLES:"",CRS:"EPSG:3857",BBOX:v.map(C=>C.toFixed(3)).join(","),WIDTH:M,HEIGHT:_,FORMAT:"image/jpeg"}:{bbox:v.map(C=>C.toFixed(3)).join(","),bboxSR:3857,imageSR:3857,size:M+","+_,format:"jpgpng",adjustAspectRatio:"false",compressionQuality:94,interpolation:"RSP_CubicConvolution",...n.key==="oak"?{bandIds:"0,1,2"}:{},f:"image"}),{...n,bounds:T,width:M,height:_,resolution:p*g,url:w.href}}function rd(n,e,t,r){let i=_=>document.getElementById(_),s,o,a,l=0,c=!1,u=()=>{l++,clearTimeout(a),o?.abort()},d=i("photoTools");function f(_,v="",T=!1,w=""){i("photoText").textContent=_,d.classList.toggle("sharp",T),i("photoAction").hidden=!w,i("photoAction").textContent=w,r(v)}let h=_=>{_&&(n.getLayer(_.id)&&n.removeLayer(_.id),n.getSource(_.id)&&n.removeSource(_.id),_.image?.close())},g=new Map;function x(_){let v=n.getBounds(),T=new Set;if(_&&n.getZoom()>=16.3)for(let[w,C]of Object.entries(Vo)){let[P,y,S,E]=C.bounds;if(S<v.getWest()||P>v.getEast()||y>v.getNorth()||E<v.getSouth())continue;let D="campus-crop-"+w;T.add(D),!g.has(D)&&(n.addSource(D,{type:"image",url:"./crops/"+C.file,coordinates:Qf(C.bounds)}),n.addLayer({id:D,type:"raster",source:D,paint:{"raster-fade-duration":0,"raster-contrast":.11,"raster-saturation":.04}},"pavement"),g.set(D,{id:D}))}for(let[w,C]of g)T.has(w)||(h(C),g.delete(w))}let m=_=>{if(x(_.key==="orchard"),_.key==="orchard"&&g.size){f("Oakland \xB7 2025 \xB7 HD lots",_.credit,!0);return}let v=_.label;["oak","orchard","detroit"].includes(_.key)&&(v+=" \xB7 "+Math.round(_.resolution*100)+" cm/px"),f(v,_.credit,!0)};async function p(_,v){let T,w;try{o=new AbortController;let C=o,P=setTimeout(()=>C.abort(),24e3),y;try{let S=await fetch(_.url,{signal:C.signal,credentials:"omit",referrerPolicy:"no-referrer"});if(!S.ok||!S.headers.get("content-type")?.startsWith("image/"))throw Error("Imagery unavailable");y=await S.blob()}finally{clearTimeout(P)}if(v!==l)return;if(T=await createImageBitmap(y),v!==l){T.close();return}if(_.width&&(T.width!==_.width||T.height!==_.height))throw Error("Unexpected dimensions");w={..._,id:"ortho-view-"+v,image:T},n.addSource(w.id,{type:"image",coordinates:Qf(_.bounds)}),n.getSource(w.id).updateImage({image:T}),n.addLayer({id:w.id,type:"raster",source:w.id,paint:{"raster-fade-duration":0,"raster-contrast":.11,"raster-saturation":.04}},"pavement"),h(s),s=w,m(s)}catch{if(w?h(w):T?.close(),v!==l)return;let C=n.getCenter().toArray();s&&Qn(C,s.bounds)?f("Using cached aerial",s.credit,!0,"Retry"):f("Aerial unavailable \xB7 Map shown","",!1,"Retry")}}function M(){u();let _=l;if(!c)return;let v=n.getZoom(),T=n.getCenter().toArray(),w=s&&Qn(T,s.bounds);if(s&&(!w||v<13.7)&&(h(s),s=null),s||x(!1),t.satellite){f(t.satelliteCredit||"Configured imagery",t.satelliteCredit||"",!0);return}if(v<13.7){let D=t.allowWorldCover!==!1&&v>=7&&T[1]>=-60&&T[1]<83;f(D?"Sentinel-2 \xB7 10 m overview":"Landsat \xB7 Overview",D?om:"NASA GIBS / Landsat");return}let C=Wo.find(D=>Qn(T,D.bounds)&&!(D.key==="orchard"&&t.allowOakland===!1)),P=fc(T,t),y=n.getBounds(),S=P&&dc(P,[y.getWest(),y.getSouth(),y.getEast(),y.getNorth()],n.getContainer().clientWidth,n.getContainer().clientHeight),E=C||S;if(!E){s?m(s):f("No close-up imagery \xB7 Map shown","",!1,"Overview");return}if(s&&s.key===E.key&&(!E.width||s.resolution<=E.resolution*1.17&&Qn(y.getSouthWest().toArray(),s.bounds)&&Qn(y.getNorthEast().toArray(),s.bounds))){m(s);return}f("Loading aerial\u2026",s?.credit||""),a=setTimeout(()=>p(E,_),E.width?420:30)}return i("photoAction").onclick=()=>{i("photoAction").textContent==="Overview"?n.easeTo({zoom:12.8,duration:500}):M()},n.on("movestart",u),n.on("moveend",M),n.on("remove",()=>{u(),s?.image?.close()}),{set(_){c=_,d.hidden=!_,_||(x(!1),h(s),s=null),M()}}}function id(n,e){let[t,r]=e,i=111320*Math.cos(r*Math.PI/180),[s,o,a,l]=n?.ring?hn(n.ring):[t,r,t,r],c=n?.ring?5:90;return[s-c/i,o-c/111320,a+c/i,l+c/111320]}async function sd(n,e,t){if(t.loadImagery){let u=await t.loadImagery(n||{name:"Map center",pos:e});if(u){if(u.analysisAllowed!==!0||u.commercialUse!==!0||!u.attribution?.trim()||!(u.blob instanceof Blob))throw Error("Commercial analysis and geometry rights are required.");return Yr(u.bounds),u}}let r=Wo[1],i=id(n,e);if(Yr(i),n?.ring&&n.ring.every(u=>Qn(u,r.bounds))){let u=await fetch(r.url);if(u.ok)return{blob:await u.blob(),bounds:r.bounds,crop:!0,attribution:"USDA NAIP / USGS \xB7 Detroit 2022"}}let s=fc(e,{...t,satellite:void 0});if(!s)return null;let o=(i[2]-i[0])*111320*Math.cos(e[1]*Math.PI/180),a=(i[3]-i[1])*111320;if(Math.max(o,a)>1350)throw Error("Outline a smaller section for a detailed scan.");let l=dc(s,i,1700,1700),c=await fetch(l.url,{credentials:"omit",signal:AbortSignal.timeout(17e3),referrerPolicy:"no-referrer"});if(!c.ok||!c.headers.get("content-type")?.startsWith("image/"))throw Error("The aerial service could not supply this area.");return{bounds:l.bounds,blob:await c.blob(),attribution:s.credit}}function od(n,e,t,r){let[i,s,o,a]=e,l=([c,u])=>[t*(c-i)/(o-i),r*(a-u)/(a-s)];return(n?.spaces||[]).flatMap(c=>{let u=c.geometry.coordinates[0].slice(0,-1).map(l).reverse();return u.length!==4||u.some(([d,f])=>d<0||f<0||d>t||f>r)?[]:[{...c.properties,featureId:c.properties.id,id:c.properties.id.slice(n.id.length+1),center:u[0].map((d,f)=>(d+u[2][f])/2),polygon:u}]})}function ad(n,e){let t=id(e,e.pos),[r,i,s,o]=t,a=(s-r)*Math.cos((o+i)*Math.PI/360),l=o-i,c=1200/Math.max(a,l),u=n.width=Math.max(1,Math.round(a*c)),d=n.height=Math.max(1,Math.round(l*c)),f=n.getContext("2d");f.fillStyle="#0e1c22",f.fillRect(0,0,u,d),f.fillStyle="#2e424d",f.strokeStyle="#a0b3b6",f.lineWidth=2,f.beginPath();for(let h of[e.ring,...e.holes||[]])h.forEach(([g,x],m)=>f[m?"lineTo":"moveTo"]((g-r)/(s-r)*u,(o-x)/(o-i)*d)),f.closePath();return f.fill("evenodd"),f.stroke(),t}var Q=n=>document.getElementById(n),Is=Q("review"),On=Q("preview"),Gt=Q("viewport"),Ct=On.getContext("2d"),Ps=document.createElement("canvas"),jr=!1,qo=!1,er,Kt=document.createElement("canvas"),ld=Kt.getContext("2d",{willReadFrequently:!0}),wn=!1,Qr,kn,qe,cd,Wt,Bi,Ni,Mt,pn=0,ki=1,wr=!0,tr=!1,An,Oi=[],Xo=!1,yt=n=>Q("hint").textContent=n,hc=n=>!n.excluded&&(n.source!=="inferred"||Q("include").checked);function qt(){let n=Mt?.spaces||[],e=n.filter(hc);if(Q("kept").textContent=e.length,Q("found").textContent=e.filter(o=>o.source==="detected").length+" detected",wn?(Q("found").textContent=e.filter(o=>o.source!=="manual").length+(e.some(o=>o.source==="Layout proposal")?" proposed":" estimates"),Q("gaps").textContent=e.filter(o=>o.source==="manual").length+" manual"):Q("gaps").textContent=n.filter(o=>!o.excluded&&o.source==="inferred").length+(Q("include").checked?" inferred":" hidden guesses"),Q("exportScan").disabled=!e.length,Q("exportScan").textContent=Mt?.bounds?"Export GeoJSON":"Export pixel JSON",Q("applyScan").hidden=!(Mt?.bounds&&qe),Q("applyScan").disabled=!e.length,Q("countyScan").hidden||(Q("countyScan").disabled=!Mt),Q("manual").disabled=Q("rescan").disabled=Q("sensitivity").disabled=!Mt,Q("layoutChoice").hidden=!kn||!Qr,Q("layoutChoice").textContent=wn?"View photo scan ("+(Qr?.spaces.filter(o=>o.source==="detected").length||0)+")":"View mapped estimates ("+(kn?.spaces.length||0)+")",Q("include").parentElement.hidden=wn,Q("sensitivity").parentElement.hidden=wn,Q("rescan").hidden=wn,Q("compare").hidden=wn,Q("undoScan").disabled=!Oi.length,Q("addFields").hidden=!tr,Q("manual").textContent=tr?"Cancel":"Add row",Q("overlay").textContent=wr?"Hide markings":"Show markings",Q("compare").disabled=!qo,Q("compare").textContent=jr?"Original":"Enhanced",Q("compare").setAttribute("aria-pressed",String(jr)),!Wt){On.hidden=!0;return}On.hidden=!1;let t=Kt.width,r=Kt.height,i=Math.max(.001,Math.min((Gt.clientWidth-8)/t,(Gt.clientHeight-8)/r)*ki),s=Math.min(2*i,3800/Math.max(t,r));if(On.width=Math.ceil(t*s),On.height=Math.ceil(r*s),On.style.width=t*i+"px",On.style.height=r*i+"px",Ct.scale(s,s),Ct.drawImage(jr&&qo?Ps:Kt,0,0,t,r),!!wr){Ct.lineWidth=.86/i;for(let o of n){if(!hc(o)&&!o.excluded)continue;let a=o.excluded?"#ff7884":o.source==="detected"?"#3fffc1":o.source==="manual"||wn?"#67c5ff":"#ffc267";Ct.strokeStyle=a,Ct.fillStyle=a+(o.excluded?"12":"40"),Ct.beginPath(),o.polygon.forEach(([l,c])=>Ct.lineTo(l,c)),Ct.closePath(),Ct.fill(),Ct.stroke(),o.excluded&&(Ct.beginPath(),Ct.moveTo(...o.polygon[0]),Ct.lineTo(...o.polygon[2]),Ct.stroke())}An&&(Ct.fillStyle="#60cfff",Ct.beginPath(),Ct.arc(...An,5/i,0,Math.PI*2),Ct.fill())}}function gc(n){let e=(Gt.scrollLeft+Gt.clientWidth/2)/Gt.scrollWidth,t=(Gt.scrollTop+Gt.clientHeight/2)/Gt.scrollHeight;ki=Math.max(1,Math.min(8,n)),qt(),Gt.scrollLeft=Gt.scrollWidth*e-Gt.clientWidth/2,Gt.scrollTop=Gt.scrollHeight*t-Gt.clientHeight/2}Q("compare").onclick=()=>{jr=!jr,qt()};Q("grow").onclick=()=>gc(ki*1.6);Q("shrink").onclick=()=>gc(ki/1.6);Q("fitScan").onclick=()=>gc(1);Q("overlay").onclick=()=>{wr=!wr,qt()};Q("include").onchange=qt;new ResizeObserver(()=>{Is.open&&Wt&&qt()}).observe(Gt);function Ls(){pn++,qo=jr=!1,Q("quality").hidden=!0,Ni?.terminate(),Mt=null,Oi=[],tr=!1,An=null,wr=!0,Q("scanBusy").hidden=!0}function xc(n){wn=n,Mt=n?kn:Qr,Oi=[],tr=!1,An=null,wr=!0,jr=!1,yt(n?Mt.spaces.some(e=>e.source==="Layout proposal")?"This design assumes aisle locations. It is a proposal only.":Mt.spaces.length?"Blue spaces are estimates. Tap to remove or restore. Verify the layout before export.":"No mapped aisles here. Add rows using measurements or import a licensed overhead image.":Mt.spaces.length?"Review the photo detections. Tap a space to exclude it.":"No clear painted rows. Try a sharper image or switch to estimates."),qt()}Q("layoutChoice").onclick=()=>xc(!wn);function ud(n){let e=Kt.width,t=Kt.height;return{width:e,height:t,bounds:n,spaces:od(qe,n,e,t),reviewRequired:!0,scaleSource:"geographic"}}function pc(n){Ls(),Wt={bounds:ad(Kt,qe),ring:qe.ring},ki=1,Bi=(qe.custom?"User outline":"\xA9 OpenStreetMap contributors (ODbL 1.0)")+(qe.spaces?.some(e=>e.properties.source==="photo row estimate")?" \xB7 USDA NAIP / USGS":""),Q("scanCredit").textContent=Bi+" \xB7 Plan view",Q("emptyScan").hidden=!0,Q("importPhoto").open=!1,Qr=null,kn=ud(Wt.bounds),Q("quality").hidden=!1,Q("quality").classList.add("low"),Q("quality").textContent=n||"No aerial coverage here \xB7 Mapped outline",xc(!0)}function fd(){wn=!1,Qr=kn=null,Ls();let n=pn;Q("scanBusy").hidden=!1,yt("Looking for repeated dividers and checking spacing\u2026"),qt();let e=ld.getImageData(0,0,Kt.width,Kt.height);function t({result:r,error:i,preview:s}){if(pn===n){if(Ni?.terminate(),Q("scanBusy").hidden=!0,s){Ps.width=s.width,Ps.height=s.height,Ps.getContext("2d").putImageData(new ImageData(s.data,s.width,s.height),0,0),qo=!0;let o=r.sourceWidthPx,a=o&&o<8;Q("quality").hidden=!1,Q("quality").classList.toggle("low",!!a),Q("quality").textContent=(o?"\u2248 "+o.toFixed(1)+" source px per space":"Unknown image scale")+" \xB7 "+(a?"Low detail. Verify against a sharper photo.":r.traceEnabled?"Divider traces checked":r.sharpened?"Contrast + sharpening":"Contrast enhanced")}if(i&&Wt.allowEstimates&&qe?.ring){pc("Photo scan unavailable \xB7 Mapped outline");return}if(r&&Wt.bounds&&qe?.holes?.length){let[o,a,l,c]=Wt.bounds;r.spaces=r.spaces.filter(u=>Di(u.polygon.map(([d,f])=>[o+d/r.width*(l-o),c-f/r.height*(c-a)]),qe))}if(r&&Wt.allowEstimates&&qe?.spaces?.length&&Wt.bounds){Qr=r,kn=ud(Wt.bounds);let o=r.spaces.filter(a=>a.source==="detected").length;if(kn.spaces.length)return xc(o<kn.spaces.length*.55);kn=null}Mt=r||{spaces:[],width:e.width,height:e.height,bounds:void 0},yt(i||(r.spaces.length?"Tap to remove or restore a space. Check aisles, markings and signs before use.":"No clear rows found. Try Faint paint, add a row, or use a sharper image.")),qt()}}try{Ni=new Worker("./scan.worker.js",{type:"module"}),Ni.onmessage=r=>t(r.data),Ni.onerror=()=>t({error:"Scan unavailable. Check the worker URL or map rows manually."}),Ni.postMessage({image:e,options:{...Wt,mode:Q("sensitivity").value}},[e.data.buffer])}catch{t({error:"Worker unavailable. Try a browser that supports module workers."})}}Q("rescan").onclick=Q("sensitivity").onchange=fd;Q("manual").onclick=()=>{tr=!tr,An=null,wr=!0,yt(tr?"Set the row count and tap the midpoint of the first divider.":"Tap a space to remove or restore it."),qt()};On.onclick=n=>{if(!Mt||!wr)return;let e=On.getBoundingClientRect(),t=Kt.width,r=Kt.height,i=[(n.clientX-e.left)/e.width*t,(n.clientY-e.top)/e.height*r];if(tr){if(!An){An=i,yt("Tap the midpoint of the last divider."),qt();return}let s=+Q("countRow").value,o=Math.hypot(i[0]-An[0],i[1]-An[1])/s;if(!Number.isInteger(s)||s<1||s>100||o<2)return yt("Check the row count and last point.");let a=Xr(An,i,s,o*1.9).spaces;if(a.some(c=>c.polygon.some(([u,d])=>u<0||u>t||d<0||d>r)))return yt("Row extends outside the photo. Adjust the endpoint or cancel.");let l=Date.now();a.forEach((c,u)=>c.id="M"+l+"-"+u),Mt.spaces.push(...a),Oi.push(()=>Mt.spaces.splice(-s)),tr=!1,An=null,yt("Blue spaces are manual estimates. Check for overlaps.")}else{let s=Mt.spaces.findLast(a=>(a.source!=="inferred"||Q("include").checked)&&Ft(i,a.polygon));if(!s)return;let o=()=>s.excluded=!s.excluded;o(),Oi.push(o)}qt()};Q("undoScan").onclick=()=>{Oi.pop()?.(),qt()};function dd(){let n={...Mt,spaces:Mt.spaces.filter(hc)};if(n.spaces.some((r,i)=>r.source==="manual"&&n.spaces.some((s,o)=>i!==o&&jn(r.polygon,s.polygon)))){yt("A manual row overlaps another space. Undo the row or remove overlapping spaces.");return}let e=Bi;if(!n.bounds)return{...n,attribution:e,units:"pixels",origin:"top-left"};let t=ko(n,qe?.id,e);if(qe&&(t.osmLicense="https://opendatacommons.org/licenses/odbl/1-0/"),(Xo||qe?.source==="OpenStreetMap")&&(t.license="https://opendatacommons.org/licenses/odbl/1-0/"),qe?.ring&&t.features.some(r=>!Di(r.geometry.coordinates[0].slice(0,4),qe))){yt("Some added spaces extend outside this lot. Remove those spaces or undo the row.");return}return t}Q("exportScan").onclick=()=>{let n=dd();if(!n)return;let e=document.createElement("a"),t=URL.createObjectURL(new Blob([JSON.stringify(n)],{type:Mt.bounds?"application/geo+json":"application/json"}));e.href=t,e.download="smartpark-draft."+(Mt.bounds?"geojson":"json"),e.click(),setTimeout(()=>URL.revokeObjectURL(t),5e3),window.dispatchEvent(new CustomEvent("smartpark:export",{detail:n}))};Q("applyScan").onclick=()=>{let n=dd();if(!n)return;let[e,t,r,i]=Mt.bounds;if(!qe.ring&&(qe.pos[0]<e||qe.pos[0]>r||qe.pos[1]<t||qe.pos[1]>i))return yt("This photo does not cover the selected lot. Check the coordinates.");Is.close(),cd(qe,n.features)};async function mc(n,e,t,r=!1){Ls(),Wt=null,qt();let i=pn;Q("scanBusy").hidden=!1;try{let s=await createImageBitmap(n);try{if(i!==pn)return;let o=r?Wf(qe.ring,s.width,s.height,e.bounds):{x:0,y:0,width:s.width,height:s.height};if(o.width*o.height>16e6||Math.max(o.width,o.height)>8192)throw Error("Crop to one lot, up to 16 megapixels and 8192 pixels per side.");Kt.width=o.width,Kt.height=o.height,ld.drawImage(s,-o.x,-o.y),r&&(e.bounds=o.bounds),Wt=e,Bi=t,ki=1,Q("scanCredit").textContent=Bi+" \xB7 "+o.width+" \xD7 "+o.height+" px",Q("emptyScan").hidden=!0,Q("importPhoto").open=!1,fd()}finally{s.close()}}catch(s){i===pn&&(Q("scanBusy").hidden=!0,yt(s.message),qt())}}Q("rights").onchange=()=>{Q("photoFile").disabled=Q("usePhoto").disabled=!Q("rights").checked};Q("photoFile").onchange=()=>{Q("photoFile").files.length&&Q("usePhoto").click()};Q("usePhoto").onclick=()=>{let n=Q("photoFile").files[0];if(!Q("rights").checked||!n)return yt("Confirm rights and choose a photo first.");if(!["image/png","image/jpeg","image/webp"].includes(n.type)||n.size>32e6)return yt("Use JPEG, PNG or WebP under 32 MB.");let e=[0,1,2,3].map(i=>Q("edge"+i).value),t;if(e.some(Boolean)){if(e.some(i=>!i))return yt("Enter all four geographic edges or leave them all blank.");t=e.map(Number);try{Yr(t)}catch(i){return yt(i.message)}}qe=er&&t&&er.pos[0]>=t[0]&&er.pos[0]<=t[2]&&er.pos[1]>=t[1]&&er.pos[1]<=t[3]?er:null,Xo=!1,Q("countyScan").hidden=!0,Q("scanTitle").textContent=qe?.name||"Imported image";let r=Q("pitchHint").value?+Q("pitchHint").value:void 0;mc(n,{bounds:t,ring:t?qe?.ring:void 0,widthPx:r},(Q("imageCredit").value.trim()||"User-provided image")+(qe?" \xB7 Map reference \xA9 OpenStreetMap contributors (ODbL 1.0)":""))};Q("closeReview").onclick=()=>Is.close();Is.onclose=()=>{Ls(),Wt=null,Kt.width=Ps.width=On.width=1,Q("photoFile").value=""};async function hd(n,e,t,r,i){Ls(),wn=!1,Qr=kn=null,er=qe=n,cd=t,Xo=e,Wt=null,Bi="",Q("scanTitle").textContent=qe?.name||"Scan an overhead image",Q("scanCredit").textContent="",Q("sensitivity").value="balanced",Q("include").checked=!1;for(let l of["edge0","edge1","edge2","edge3","pitchHint","imageCredit","photoFile"])Q(l).value="";Q("rights").checked=!1,Q("rights").onchange(),Q("emptyScan").hidden=!1,Q("importPhoto").open=!1;let s=n?.pos||i;Q("countyScan").hidden=!e||r.allowOakland===!1;async function o(l){let c=pn;Q("countyScan").disabled=!0,yt("Loading Orchard Ridge aerial imagery\u2026");let u=l&&Vo[er.id];try{let d=await fetch(u?"./crops/"+u.file:"./ortho.jpg");if(!d.ok)throw Error("Aerial crop unavailable.");let f=await d.blob();if(c!==pn)return;qe=er,Xo=!0,Q("countyScan").textContent=u?"Compare with 2022 scan":"Scan sharper 2025 photo",Q("countyScan").onclick=()=>o(!u),await mc(f,{bounds:u?.bounds,ring:qe.ring},(u?"Oakland County, Michigan \xB7 2025":"USDA NAIP / USGS \xB7 2022")+" \xB7 \xA9 OpenStreetMap contributors",!u)}catch(d){if(c!==pn)return;if(u)return o(!1);yt(d.message),Q("importPhoto").open=!0}}Is.showModal(),qt();let a=pn;try{if(e)await o(r.allowOakland!==!1);else{if(qe&&(bn(qe)||qe.covered))throw Error("Use an authorized floor plan for this parking structure.");yt("Checking aerial coverage and mapped rows\u2026"),Q("scanBusy").hidden=!1;let l=await sd(qe,s,r);if(a!==pn)return;l?await mc(l.blob,{bounds:l.bounds,ring:qe?.ring,allowEstimates:!0},l.attribution+(qe&&!qe.custom?" \xB7 \xA9 OpenStreetMap contributors":""),!!l.crop):qe?.ring?pc():(Q("scanBusy").hidden=!0,Q("importPhoto").open=!0,yt("Upload a licensed overhead photo or outline the parking area on the map."))}}catch(l){if(a!==pn)return;Q("scanBusy").hidden=!0,qe?.ring&&!bn(qe)&&!qe.covered?pc("Aerial unavailable \xB7 Showing mapped plan"):(yt(l.message),Q("importPhoto").open=!0)}}var Ds=n=>n.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim(),am="https://photon.komoot.io/api/",zi=new Map,pd=n=>n.searchCredit||(n.geocoder||n.photon?"Configured place search":"Photon \xB7 \xA9 OpenStreetMap contributors"),lm=n=>[...new Set(n.filter(Boolean))];function cm(n){let e=n.properties;if(!e)return!n.display_name||n.lon==null||n.lat==null?void 0:{name:n.name||n.display_name.split(",")[0],display_name:n.display_name,lon:Number(n.lon),lat:Number(n.lat)};if(n.geometry?.type!=="Point")return;let[t,r]=n.geometry.coordinates,i=[e.housenumber,e.street].filter(Boolean).join(" "),s=e.name||i||e.city||e.postcode||e.country;if(!s)return;let o=lm([s,i,e.city||e.locality||e.district,e.state,e.country]).join(", "),a={country:5,state:8,county:11}[e.type]||(e.osm_key==="amenity"&&e.osm_value==="university"?15.5:e.type==="house"?17:15.8);return{name:s,display_name:o,lon:t,lat:r,zoom:a}}function um(n){let e=Array.isArray(n)?n:n?.features;if(!Array.isArray(e))throw Error("Invalid place search response");return e.map(cm).filter(t=>t&&Number.isFinite(t.lon)&&Number.isFinite(t.lat)&&Math.abs(t.lon)<=180&&Math.abs(t.lat)<=85)}async function md(n,e,t){if(e.photon===!1&&!e.geocoder)return[];let r=new URL(e.geocoder||e.photon||am,location.href);r.searchParams.set("q",n),r.searchParams.set("limit","8"),e.geocoder?r.searchParams.set("format","jsonv2"):r.searchParams.set("lang","en");let i=r.href;if(zi.has(i))return zi.get(i);let s=await fetch(r,{credentials:"same-origin",referrerPolicy:"no-referrer",signal:t});if(!s.ok)throw Error("Place provider unavailable");let o=um(await s.json());return zi.size>=24&&zi.delete(zi.keys().next().value),zi.set(i,o),o}function gd(n,e,t){let r=Ds(n),i=[],s=o=>{let a=Ds(o.name);return a===r?3:r.startsWith(a+" ")&&Ds(o.display_name).includes(r.slice(a.length+1))?2:a.startsWith(r+" ")?1:0};for(let o of[...e,...t].sort((a,l)=>s(l)-s(a)))if(!i.some(a=>Ds(a.name)===Ds(o.name)&&Math.abs(a.lat-o.lat)<.006&&Math.abs(a.lon-o.lon)<.008)&&(i.push(o),i.length===10))break;return i}import{Map as K2,Marker as $l,LngLat as Pp,LngLatBounds as Ap,setWorkerCount as j2}from"maplibre-gl";/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var xd={xmlns:"http://www.w3.org/2000/svg",width:24,height:24,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":2,"stroke-linecap":"round","stroke-linejoin":"round"};/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var _d=([n,e,t])=>{let r=document.createElementNS("http://www.w3.org/2000/svg",n);return Object.keys(e).forEach(i=>{r.setAttribute(i,String(e[i]))}),t?.length&&t.forEach(i=>{let s=_d(i);r.appendChild(s)}),r},_c=(n,e={})=>{let r={...xd,...e};return _d(["svg",r,n])};/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var yc=[["path",{d:"m12 19-7-7 7-7"}],["path",{d:"M19 12H5"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var vc=[["path",{d:"M5 12h14"}],["path",{d:"m12 5 7 7-7 7"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Sc=[["path",{d:"m21 16-4 4-4-4"}],["path",{d:"M17 20V4"}],["path",{d:"m3 8 4-4 4 4"}],["path",{d:"M7 4v16"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Mc=[["path",{d:"M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"}],["path",{d:"m3.3 7 8.7 5 8.7-5"}],["path",{d:"M12 22V12"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var bc=[["path",{d:"m21 8-2 2-1.5-3.7A2 2 0 0 0 15.646 5H8.4a2 2 0 0 0-1.903 1.257L5 10 3 8"}],["path",{d:"M7 14h.01"}],["path",{d:"M17 14h.01"}],["rect",{width:"18",height:"8",x:"3",y:"10",rx:"2"}],["path",{d:"M5 18v2"}],["path",{d:"M19 18v2"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var wc=[["path",{d:"m9 18 6-6-6-6"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Ac=[["path",{d:"m18 15-6-6-6 6"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Tc=[["path",{d:"M12 15V3"}],["path",{d:"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"}],["path",{d:"m7 10 5 5 5-5"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Yo=[["path",{d:"M12 3v18"}],["path",{d:"M3 12h18"}],["rect",{x:"3",y:"3",width:"18",height:"18",rx:"2"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Zo=[["path",{d:"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"}],["path",{d:"M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Ec=[["circle",{cx:"12",cy:"12",r:"10"}],["path",{d:"M12 16v-4"}],["path",{d:"M12 8h.01"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Cc=[["line",{x1:"2",x2:"5",y1:"12",y2:"12"}],["line",{x1:"19",x2:"22",y1:"12",y2:"12"}],["line",{x1:"12",x2:"12",y1:"2",y2:"5"}],["line",{x1:"12",x2:"12",y1:"19",y2:"22"}],["circle",{cx:"12",cy:"12",r:"7"}],["circle",{cx:"12",cy:"12",r:"3"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Rc=[["circle",{cx:"12",cy:"16",r:"1"}],["rect",{x:"3",y:"10",width:"18",height:"12",rx:"2"}],["path",{d:"M7 10V7a5 5 0 0 1 10 0v3"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Pc=[["path",{d:"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"}],["circle",{cx:"12",cy:"10",r:"3"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Ic=[["path",{d:"M5 12h14"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Lc=[["path",{d:"M5 12h14"}],["path",{d:"M12 5v14"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Dc=[["path",{d:"m13.5 6.5-3.148-3.148a1.205 1.205 0 0 0-1.704 0L6.352 5.648a1.205 1.205 0 0 0 0 1.704L9.5 10.5"}],["path",{d:"M16.5 7.5 19 5"}],["path",{d:"m17.5 10.5 3.148 3.148a1.205 1.205 0 0 1 0 1.704l-2.296 2.296a1.205 1.205 0 0 1-1.704 0L13.5 14.5"}],["path",{d:"M9 21a6 6 0 0 0-6-6"}],["path",{d:"M9.352 10.648a1.205 1.205 0 0 0 0 1.704l2.296 2.296a1.205 1.205 0 0 0 1.704 0l4.296-4.296a1.205 1.205 0 0 0 0-1.704l-2.296-2.296a1.205 1.205 0 0 0-1.704 0z"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Uc=[["path",{d:"M3 7V5a2 2 0 0 1 2-2h2"}],["path",{d:"M17 3h2a2 2 0 0 1 2 2v2"}],["path",{d:"M21 17v2a2 2 0 0 1-2 2h-2"}],["path",{d:"M7 21H5a2 2 0 0 1-2-2v-2"}],["path",{d:"M7 12h10"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Fc=[["path",{d:"m21 21-4.34-4.34"}],["circle",{cx:"11",cy:"11",r:"8"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Nc=[["path",{d:"M18 6 6 18"}],["path",{d:"m6 6 12 12"}]];/**
 * @license lucide v1.92.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var Ar=(...n)=>["interpolate",["linear"],["zoom"],...n];function yd(n){let e=n.vector||"https://tiles.openfreemap.org/planet",t=[{id:"back",type:"background",paint:{"background-color":"#acc5a9"}}];function r(c,u,d,f,h,g={},x=0){t.push({id:c,type:u,source:"world","source-layer":d,paint:f,...h?{filter:h}:{},layout:g,minzoom:x})}let i=(...c)=>["in","class",...c];r("land","fill","landuse",{"fill-color":["match",["get","class"],"residential","#d9d8ca","commercial","#d8d0c5","industrial","#c3c8bf","retail","#e4d1c5","school","#dddbbc","college","#d4d2ad","#bbcdac"]}),r("wood","fill","landcover",{"fill-color":["match",["get","class"],"wood","#769e7e","ice","#eeeedd","#a2bd93"]}),r("parks","fill","park",{"fill-color":"#76ad7c","fill-opacity":.45}),r("ocean","fill","water",{"fill-color":"#68a6bb"}),r("rivers","line","waterway",{"line-color":"#68a6bb","line-width":2},void 0,{},9);for(let c=0;c<2;c++)r("road"+c,"line","transportation",{"line-color":c?"#f5f0df":"#adad9e","line-width":Ar(5,.2,12,c?1.4:2.6,16,c?6:8,20,c?85:92)},["!in","class","rail","path","transit","ferry"],{"line-cap":"round","line-join":"round"},5);r("trunk","line","transportation",{"line-color":"#fff1af","line-width":Ar(5,.35,12,2.4,16,10,20,150)},i("motorway","trunk","primary"),{},4),r("roof","fill","building",{"fill-color":"#c3b6a2"},void 0,{},13);let s=n.satellite||"https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual/default/2000-12-01/GoogleMapsCompatible_Level12/{z}/{y}/{x}.jpeg",o={world:{type:"vector",url:e},satellite:{type:"raster",tiles:[s],tileSize:256,maxzoom:n.satellite?n.satelliteMaxZoom||19:12},ortho:{type:"image",url:"./ortho.jpg",coordinates:[...Bf]},lots:{type:"geojson",data:Jt([]),maxzoom:20,tolerance:.1},bays:{type:"geojson",data:Jt([]),maxzoom:21,tolerance:.03},focus:{type:"geojson",data:Jt([])},roads:{type:"geojson",data:Jt([])}};n.parkingTiles!==!1&&(o.parkingGeometry={type:"vector",tiles:[n.parkingTiles||"https://vector.openstreetmap.org/shortbread_v1/{z}/{x}/{y}.mvt"],minzoom:13,maxzoom:14},t.push({id:"parking-outline",source:"parkingGeometry","source-layer":"sites",type:"line",minzoom:13.5,filter:["==","kind","parking"],paint:{"line-width":1,"line-color":"#18816c","line-opacity":.32}})),t.push({id:"sat",...n.satellite?{}:{maxzoom:13.7},type:"raster",source:"satellite",layout:{visibility:"none"},paint:{"raster-fade-duration":0}}),!n.satellite&&n.allowWorldCover!==!1&&(o.composite={type:"raster",tiles:[nd],tileSize:256,minzoom:8,maxzoom:14,bounds:[-180,-60,180,83]},t.push({id:"earth",type:"raster",source:"composite",minzoom:7,maxzoom:13.7,layout:{visibility:"none"},paint:{"raster-fade-duration":0}})),t.push({id:"photo",type:"raster",source:"ortho",paint:{"raster-saturation":-.18,"raster-contrast":.13,"raster-brightness-max":.78,"raster-fade-duration":0}}),t.push({id:"pavement",type:"line",source:"roads",layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#445159","line-opacity":.82,"line-width":Ar(12,.35,16,["*",1.02,["get","width"]],21,["*",34,["get","width"]])}}),t.push({id:"stripe",type:"line",source:"roads",filter:["==","centerline",!0],paint:{"line-color":"#fff4cb","line-opacity":.82,"line-width":Ar(14,.2,21,4),"line-dasharray":[10,6]}});let a=["case",["==",["get","access"],"private"],"#ffb953","#30f2b4"];t.push({id:"area",type:"fill",source:"lots",paint:{"fill-color":a,"fill-opacity":.34}},{id:"edge",type:"line",source:"lots",paint:{"line-color":a,"line-width":2.2}}),t.push({id:"spot",type:"fill",source:"bays",minzoom:15,paint:{"fill-color":["case",["in",["get","source"],["literal",["aisle estimate","photo row estimate"]]],"#5fd8ff","#82ffe1"],"fill-opacity":Ar(15,.03,18,.23)}},{id:"spotline",type:"line",source:"bays",minzoom:15,paint:{"line-color":["case",["in",["get","source"],["literal",["aisle estimate","photo row estimate"]]],"#b6edff","#ddfff6"],"line-width":Ar(15,.36,17,.76,20,1.5),"line-opacity":Ar(15,.25,16,.7,18,1)}}),t.push({id:"highlight",type:"line",source:"focus",paint:{"line-color":"#fff","line-width":3}}),r("extruded","fill-extrusion","building",{"fill-extrusion-color":"#d6c6b4","fill-extrusion-height":["coalesce",["get","render_height"],8],"fill-extrusion-base":["coalesce",["get","render_min_height"],0]},void 0,{},14);let l=["Noto Sans Regular"];return r("cities","symbol","place",{"text-color":"#172c38","text-halo-color":"#fafcf2","text-halo-width":2},void 0,{"text-field":["coalesce",["get","name:en"],["get","name"]],"text-font":l,"text-size":Ar(2,10,9,15,15,17),"symbol-sort-key":["get","rank"]}),r("street","symbol","transportation_name",{"text-color":"#384847","text-halo-color":"#fcfbef","text-halo-width":1.6},void 0,{"symbol-placement":"line","text-field":["get","name"],"text-size":12,"text-font":l},12),r("parking","circle","poi",{"circle-radius":3,"circle-color":"#008767","circle-opacity":.001},i("parking"),{},12),{version:8,sources:o,layers:t,glyphs:n.glyphs||"https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf"}}function vd(n){return Jt(n.filter(([e,,t,r])=>t.length>1&&!["path","footway","steps","cycleway","construction","track","pedestrian"].includes(e)&&r!=="parking_aisle"&&t.some(([i,s])=>i>-83.385&&i<-83.355&&s>42.485&&s<42.501)).map(([e,t,r])=>Sr("LineString",r,{width:e==="motorway"?14:e==="service"?5.6:8,centerline:!!t})))}/**
 * @license
 * Copyright 2010-2024 Three.js Authors
 * SPDX-License-Identifier: MIT
 */var Xd=0,vu=1,Yd=2;var Su=1,Zd=2,Gn=3,lr=0,Xt=1,Yt=2,hr=0,oi=1,Mu=2,bu=3,wu=4,Jd=5,Ur=100,$d=101,Kd=102,jd=103,Qd=104,eh=200,th=201,nh=202,rh=203,_a=204,ya=205,ih=206,sh=207,oh=208,ah=209,lh=210,ch=211,uh=212,fh=213,dh=214,$a=0,Ka=1,ja=2,ai=3,Qa=4,el=5,tl=6,nl=7,rl=0,hh=1,ph=2,pr=0,mh=1,gh=2,xh=3,_h=4,yh=5,vh=6,Sh=7;var Au=300,gi=301,xi=302,il=303,sl=304,xo=306,va=1e3,Dr=1001,Sa=1002,en=1003,Mh=1004;var _o=1005;var Rn=1006,ol=1007;var kr=1008;var Wn=1009,Tu=1010,Eu=1011,us=1012,al=1013,zr=1014,Ln=1015,fs=1016,ll=1017,cl=1018,_i=1020,Cu=35902,Ru=1021,Pu=1022,_n=1023,Iu=1024,Lu=1025,si=1026,li=1027,ul=1028,fl=1029,Du=1030,dl=1031;var hl=1033,yo=33776,vo=33777,So=33778,Mo=33779,pl=35840,ml=35841,gl=35842,xl=35843,_l=36196,yl=37492,vl=37496,Sl=37808,Ml=37809,bl=37810,wl=37811,Al=37812,Tl=37813,El=37814,Cl=37815,Rl=37816,Pl=37817,Il=37818,Ll=37819,Dl=37820,Ul=37821,bo=36492,Fl=36494,Nl=36495,Uu=36283,Bl=36284,Ol=36285,kl=36286;var Gs=2300,Ma=2301,xa=2302,cu=2400,uu=2401,fu=2402;var bh=3200,wh=3201;var Fu=0,Ah=1,mr="",ln="srgb",ci="srgb-linear",Ws="linear",ot="srgb";var ii=7680;var du=519,Th=512,Eh=513,Ch=514,Nu=515,Rh=516,Ph=517,Ih=518,Lh=519,hu=35044;var Bu="300 es",Hn=2e3,qs=2001,cr=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let r=this._listeners;r[e]===void 0&&(r[e]=[]),r[e].indexOf(t)===-1&&r[e].push(t)}hasEventListener(e,t){if(this._listeners===void 0)return!1;let r=this._listeners;return r[e]!==void 0&&r[e].indexOf(t)!==-1}removeEventListener(e,t){if(this._listeners===void 0)return;let i=this._listeners[e];if(i!==void 0){let s=i.indexOf(t);s!==-1&&i.splice(s,1)}}dispatchEvent(e){if(this._listeners===void 0)return;let r=this._listeners[e.type];if(r!==void 0){e.target=this;let i=r.slice(0);for(let s=0,o=i.length;s<o;s++)i[s].call(this,e);e.target=null}}},Bt=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"];var Bc=Math.PI/180,ba=180/Math.PI;function ds(){let n=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,r=Math.random()*4294967295|0;return(Bt[n&255]+Bt[n>>8&255]+Bt[n>>16&255]+Bt[n>>24&255]+"-"+Bt[e&255]+Bt[e>>8&255]+"-"+Bt[e>>16&15|64]+Bt[e>>24&255]+"-"+Bt[t&63|128]+Bt[t>>8&255]+"-"+Bt[t>>16&255]+Bt[t>>24&255]+Bt[r&255]+Bt[r>>8&255]+Bt[r>>16&255]+Bt[r>>24&255]).toLowerCase()}function Ze(n,e,t){return Math.max(e,Math.min(t,n))}function fm(n,e){return(n%e+e)%e}function Oc(n,e,t){return(1-t)*n+t*e}function Us(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return n/4294967295;case Uint16Array:return n/65535;case Uint8Array:return n/255;case Int32Array:return Math.max(n/2147483647,-1);case Int16Array:return Math.max(n/32767,-1);case Int8Array:return Math.max(n/127,-1);default:throw new Error("Invalid component type.")}}function jt(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return Math.round(n*4294967295);case Uint16Array:return Math.round(n*65535);case Uint8Array:return Math.round(n*255);case Int32Array:return Math.round(n*2147483647);case Int16Array:return Math.round(n*32767);case Int8Array:return Math.round(n*127);default:throw new Error("Invalid component type.")}}var de=class n{constructor(e=0,t=0){n.prototype.isVector2=!0,this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,r=this.y,i=e.elements;return this.x=i[0]*t+i[3]*r+i[6],this.y=i[1]*t+i[4]*r+i[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=Ze(this.x,e.x,t.x),this.y=Ze(this.y,e.y,t.y),this}clampScalar(e,t){return this.x=Ze(this.x,e,t),this.y=Ze(this.y,e,t),this}clampLength(e,t){let r=this.length();return this.divideScalar(r||1).multiplyScalar(Ze(r,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let r=this.dot(e)/t;return Math.acos(Ze(r,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,r=this.y-e.y;return t*t+r*r}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,r){return this.x=e.x+(t.x-e.x)*r,this.y=e.y+(t.y-e.y)*r,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let r=Math.cos(t),i=Math.sin(t),s=this.x-e.x,o=this.y-e.y;return this.x=s*r-o*i+e.x,this.y=s*i+o*r+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},Ge=class n{constructor(e,t,r,i,s,o,a,l,c){n.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,r,i,s,o,a,l,c)}set(e,t,r,i,s,o,a,l,c){let u=this.elements;return u[0]=e,u[1]=i,u[2]=a,u[3]=t,u[4]=s,u[5]=l,u[6]=r,u[7]=o,u[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,r=e.elements;return t[0]=r[0],t[1]=r[1],t[2]=r[2],t[3]=r[3],t[4]=r[4],t[5]=r[5],t[6]=r[6],t[7]=r[7],t[8]=r[8],this}extractBasis(e,t,r){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),r.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let r=e.elements,i=t.elements,s=this.elements,o=r[0],a=r[3],l=r[6],c=r[1],u=r[4],d=r[7],f=r[2],h=r[5],g=r[8],x=i[0],m=i[3],p=i[6],M=i[1],_=i[4],v=i[7],T=i[2],w=i[5],C=i[8];return s[0]=o*x+a*M+l*T,s[3]=o*m+a*_+l*w,s[6]=o*p+a*v+l*C,s[1]=c*x+u*M+d*T,s[4]=c*m+u*_+d*w,s[7]=c*p+u*v+d*C,s[2]=f*x+h*M+g*T,s[5]=f*m+h*_+g*w,s[8]=f*p+h*v+g*C,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],r=e[1],i=e[2],s=e[3],o=e[4],a=e[5],l=e[6],c=e[7],u=e[8];return t*o*u-t*a*c-r*s*u+r*a*l+i*s*c-i*o*l}invert(){let e=this.elements,t=e[0],r=e[1],i=e[2],s=e[3],o=e[4],a=e[5],l=e[6],c=e[7],u=e[8],d=u*o-a*c,f=a*l-u*s,h=c*s-o*l,g=t*d+r*f+i*h;if(g===0)return this.set(0,0,0,0,0,0,0,0,0);let x=1/g;return e[0]=d*x,e[1]=(i*c-u*r)*x,e[2]=(a*r-i*o)*x,e[3]=f*x,e[4]=(u*t-i*l)*x,e[5]=(i*s-a*t)*x,e[6]=h*x,e[7]=(r*l-c*t)*x,e[8]=(o*t-r*s)*x,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,r,i,s,o,a){let l=Math.cos(s),c=Math.sin(s);return this.set(r*l,r*c,-r*(l*o+c*a)+o+e,-i*c,i*l,-i*(-c*o+l*a)+a+t,0,0,1),this}scale(e,t){return this.premultiply(kc.makeScale(e,t)),this}rotate(e){return this.premultiply(kc.makeRotation(-e)),this}translate(e,t){return this.premultiply(kc.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),r=Math.sin(e);return this.set(t,-r,0,r,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,r=e.elements;for(let i=0;i<9;i++)if(t[i]!==r[i])return!1;return!0}fromArray(e,t=0){for(let r=0;r<9;r++)this.elements[r]=e[r+t];return this}toArray(e=[],t=0){let r=this.elements;return e[t]=r[0],e[t+1]=r[1],e[t+2]=r[2],e[t+3]=r[3],e[t+4]=r[4],e[t+5]=r[5],e[t+6]=r[6],e[t+7]=r[7],e[t+8]=r[8],e}clone(){return new this.constructor().fromArray(this.elements)}},kc=new Ge;function Ou(n){for(let e=n.length-1;e>=0;--e)if(n[e]>=65535)return!0;return!1}function Xs(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function Dh(){let n=Xs("canvas");return n.style.display="block",n}var Sd={};function yi(n){n in Sd||(Sd[n]=!0,console.warn(n))}function Uh(n,e,t){return new Promise(function(r,i){function s(){switch(n.clientWaitSync(e,n.SYNC_FLUSH_COMMANDS_BIT,0)){case n.WAIT_FAILED:i();break;case n.TIMEOUT_EXPIRED:setTimeout(s,t);break;default:r()}}setTimeout(s,t)})}function Fh(n){let e=n.elements;e[2]=.5*e[2]+.5*e[3],e[6]=.5*e[6]+.5*e[7],e[10]=.5*e[10]+.5*e[11],e[14]=.5*e[14]+.5*e[15]}function Nh(n){let e=n.elements;e[11]===-1?(e[10]=-e[10]-1,e[14]=-e[14]):(e[10]=-e[10],e[14]=-e[14]+1)}var Md=new Ge().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),bd=new Ge().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function dm(){let n={enabled:!0,workingColorSpace:ci,spaces:{},convert:function(i,s,o){return this.enabled===!1||s===o||!s||!o||(this.spaces[s].transfer===ot&&(i.r=ar(i.r),i.g=ar(i.g),i.b=ar(i.b)),this.spaces[s].primaries!==this.spaces[o].primaries&&(i.applyMatrix3(this.spaces[s].toXYZ),i.applyMatrix3(this.spaces[o].fromXYZ)),this.spaces[o].transfer===ot&&(i.r=ts(i.r),i.g=ts(i.g),i.b=ts(i.b))),i},fromWorkingColorSpace:function(i,s){return this.convert(i,this.workingColorSpace,s)},toWorkingColorSpace:function(i,s){return this.convert(i,s,this.workingColorSpace)},getPrimaries:function(i){return this.spaces[i].primaries},getTransfer:function(i){return i===mr?Ws:this.spaces[i].transfer},getLuminanceCoefficients:function(i,s=this.workingColorSpace){return i.fromArray(this.spaces[s].luminanceCoefficients)},define:function(i){Object.assign(this.spaces,i)},_getMatrix:function(i,s,o){return i.copy(this.spaces[s].toXYZ).multiply(this.spaces[o].fromXYZ)},_getDrawingBufferColorSpace:function(i){return this.spaces[i].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(i=this.workingColorSpace){return this.spaces[i].workingColorSpaceConfig.unpackColorSpace}},e=[.64,.33,.3,.6,.15,.06],t=[.2126,.7152,.0722],r=[.3127,.329];return n.define({[ci]:{primaries:e,whitePoint:r,transfer:Ws,toXYZ:Md,fromXYZ:bd,luminanceCoefficients:t,workingColorSpaceConfig:{unpackColorSpace:ln},outputColorSpaceConfig:{drawingBufferColorSpace:ln}},[ln]:{primaries:e,whitePoint:r,transfer:ot,toXYZ:Md,fromXYZ:bd,luminanceCoefficients:t,outputColorSpaceConfig:{drawingBufferColorSpace:ln}}}),n}var et=dm();function ar(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function ts(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var Hi,wa=class{static getDataURL(e){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let t;if(e instanceof HTMLCanvasElement)t=e;else{Hi===void 0&&(Hi=Xs("canvas")),Hi.width=e.width,Hi.height=e.height;let r=Hi.getContext("2d");e instanceof ImageData?r.putImageData(e,0,0):r.drawImage(e,0,0,e.width,e.height),t=Hi}return t.width>2048||t.height>2048?(console.warn("THREE.ImageUtils.getDataURL: Image converted to jpg for performance reasons",e),t.toDataURL("image/jpeg",.6)):t.toDataURL("image/png")}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=Xs("canvas");t.width=e.width,t.height=e.height;let r=t.getContext("2d");r.drawImage(e,0,0,e.width,e.height);let i=r.getImageData(0,0,e.width,e.height),s=i.data;for(let o=0;o<s.length;o++)s[o]=ar(s[o]/255)*255;return r.putImageData(i,0,0),t}else if(e.data){let t=e.data.slice(0);for(let r=0;r<t.length;r++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[r]=Math.floor(ar(t[r]/255)*255):t[r]=ar(t[r]);return{data:t,width:e.width,height:e.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},hm=0,Ys=class{constructor(e=null){this.isSource=!0,Object.defineProperty(this,"id",{value:hm++}),this.uuid=ds(),this.data=e,this.dataReady=!0,this.version=0}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let r={uuid:this.uuid,url:""},i=this.data;if(i!==null){let s;if(Array.isArray(i)){s=[];for(let o=0,a=i.length;o<a;o++)i[o].isDataTexture?s.push(zc(i[o].image)):s.push(zc(i[o]))}else s=zc(i);r.url=s}return t||(e.images[this.uuid]=r),r}};function zc(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?wa.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}var pm=0,tn=class n extends cr{constructor(e=n.DEFAULT_IMAGE,t=n.DEFAULT_MAPPING,r=Dr,i=Dr,s=Rn,o=kr,a=_n,l=Wn,c=n.DEFAULT_ANISOTROPY,u=mr){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:pm++}),this.uuid=ds(),this.name="",this.source=new Ys(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=r,this.wrapT=i,this.magFilter=s,this.minFilter=o,this.anisotropy=c,this.format=a,this.internalFormat=null,this.type=l,this.offset=new de(0,0),this.repeat=new de(1,1),this.center=new de(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new Ge,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=u,this.userData={},this.version=0,this.onUpdate=null,this.isRenderTargetTexture=!1,this.pmremVersion=0}get image(){return this.source.data}set image(e=null){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let r={metadata:{version:4.6,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(r.userData=this.userData),t||(e.textures[this.uuid]=r),r}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==Au)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case va:e.x=e.x-Math.floor(e.x);break;case Dr:e.x=e.x<0?0:1;break;case Sa:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case va:e.y=e.y-Math.floor(e.y);break;case Dr:e.y=e.y<0?0:1;break;case Sa:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(e){e===!0&&this.pmremVersion++}};tn.DEFAULT_IMAGE=null;tn.DEFAULT_MAPPING=Au;tn.DEFAULT_ANISOTROPY=1;var mt=class n{constructor(e=0,t=0,r=0,i=1){n.prototype.isVector4=!0,this.x=e,this.y=t,this.z=r,this.w=i}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,r,i){return this.x=e,this.y=t,this.z=r,this.w=i,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,r=this.y,i=this.z,s=this.w,o=e.elements;return this.x=o[0]*t+o[4]*r+o[8]*i+o[12]*s,this.y=o[1]*t+o[5]*r+o[9]*i+o[13]*s,this.z=o[2]*t+o[6]*r+o[10]*i+o[14]*s,this.w=o[3]*t+o[7]*r+o[11]*i+o[15]*s,this}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this.w/=e.w,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,r,i,s,l=e.elements,c=l[0],u=l[4],d=l[8],f=l[1],h=l[5],g=l[9],x=l[2],m=l[6],p=l[10];if(Math.abs(u-f)<.01&&Math.abs(d-x)<.01&&Math.abs(g-m)<.01){if(Math.abs(u+f)<.1&&Math.abs(d+x)<.1&&Math.abs(g+m)<.1&&Math.abs(c+h+p-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let _=(c+1)/2,v=(h+1)/2,T=(p+1)/2,w=(u+f)/4,C=(d+x)/4,P=(g+m)/4;return _>v&&_>T?_<.01?(r=0,i=.707106781,s=.707106781):(r=Math.sqrt(_),i=w/r,s=C/r):v>T?v<.01?(r=.707106781,i=0,s=.707106781):(i=Math.sqrt(v),r=w/i,s=P/i):T<.01?(r=.707106781,i=.707106781,s=0):(s=Math.sqrt(T),r=C/s,i=P/s),this.set(r,i,s,t),this}let M=Math.sqrt((m-g)*(m-g)+(d-x)*(d-x)+(f-u)*(f-u));return Math.abs(M)<.001&&(M=1),this.x=(m-g)/M,this.y=(d-x)/M,this.z=(f-u)/M,this.w=Math.acos((c+h+p-1)/2),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this.w=t[15],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=Ze(this.x,e.x,t.x),this.y=Ze(this.y,e.y,t.y),this.z=Ze(this.z,e.z,t.z),this.w=Ze(this.w,e.w,t.w),this}clampScalar(e,t){return this.x=Ze(this.x,e,t),this.y=Ze(this.y,e,t),this.z=Ze(this.z,e,t),this.w=Ze(this.w,e,t),this}clampLength(e,t){let r=this.length();return this.divideScalar(r||1).multiplyScalar(Ze(r,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,r){return this.x=e.x+(t.x-e.x)*r,this.y=e.y+(t.y-e.y)*r,this.z=e.z+(t.z-e.z)*r,this.w=e.w+(t.w-e.w)*r,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},Aa=class extends cr{constructor(e=1,t=1,r={}){super(),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=1,this.scissor=new mt(0,0,e,t),this.scissorTest=!1,this.viewport=new mt(0,0,e,t);let i={width:e,height:t,depth:1};r=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:Rn,depthBuffer:!0,stencilBuffer:!1,resolveDepthBuffer:!0,resolveStencilBuffer:!0,depthTexture:null,samples:0,count:1},r);let s=new tn(i,r.mapping,r.wrapS,r.wrapT,r.magFilter,r.minFilter,r.format,r.type,r.anisotropy,r.colorSpace);s.flipY=!1,s.generateMipmaps=r.generateMipmaps,s.internalFormat=r.internalFormat,this.textures=[];let o=r.count;for(let a=0;a<o;a++)this.textures[a]=s.clone(),this.textures[a].isRenderTargetTexture=!0;this.depthBuffer=r.depthBuffer,this.stencilBuffer=r.stencilBuffer,this.resolveDepthBuffer=r.resolveDepthBuffer,this.resolveStencilBuffer=r.resolveStencilBuffer,this.depthTexture=r.depthTexture,this.samples=r.samples}get texture(){return this.textures[0]}set texture(e){this.textures[0]=e}setSize(e,t,r=1){if(this.width!==e||this.height!==t||this.depth!==r){this.width=e,this.height=t,this.depth=r;for(let i=0,s=this.textures.length;i<s;i++)this.textures[i].image.width=e,this.textures[i].image.height=t,this.textures[i].image.depth=r;this.dispose()}this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.textures.length=0;for(let r=0,i=e.textures.length;r<i;r++)this.textures[r]=e.textures[r].clone(),this.textures[r].isRenderTargetTexture=!0;let t=Object.assign({},e.texture.image);return this.texture.source=new Ys(t),this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,this.resolveDepthBuffer=e.resolveDepthBuffer,this.resolveStencilBuffer=e.resolveStencilBuffer,e.depthTexture!==null&&(this.depthTexture=e.depthTexture.clone()),this.samples=e.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}},Vn=class extends Aa{constructor(e=1,t=1,r={}){super(e,t,r),this.isWebGLRenderTarget=!0}},Zs=class extends tn{constructor(e=null,t=1,r=1,i=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:r,depth:i},this.magFilter=en,this.minFilter=en,this.wrapR=Dr,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}addLayerUpdate(e){this.layerUpdates.add(e)}clearLayerUpdates(){this.layerUpdates.clear()}};var Ta=class extends tn{constructor(e=null,t=1,r=1,i=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:r,depth:i},this.magFilter=en,this.minFilter=en,this.wrapR=Dr,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var ur=class{constructor(e=0,t=0,r=0,i=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=r,this._w=i}static slerpFlat(e,t,r,i,s,o,a){let l=r[i+0],c=r[i+1],u=r[i+2],d=r[i+3],f=s[o+0],h=s[o+1],g=s[o+2],x=s[o+3];if(a===0){e[t+0]=l,e[t+1]=c,e[t+2]=u,e[t+3]=d;return}if(a===1){e[t+0]=f,e[t+1]=h,e[t+2]=g,e[t+3]=x;return}if(d!==x||l!==f||c!==h||u!==g){let m=1-a,p=l*f+c*h+u*g+d*x,M=p>=0?1:-1,_=1-p*p;if(_>Number.EPSILON){let T=Math.sqrt(_),w=Math.atan2(T,p*M);m=Math.sin(m*w)/T,a=Math.sin(a*w)/T}let v=a*M;if(l=l*m+f*v,c=c*m+h*v,u=u*m+g*v,d=d*m+x*v,m===1-a){let T=1/Math.sqrt(l*l+c*c+u*u+d*d);l*=T,c*=T,u*=T,d*=T}}e[t]=l,e[t+1]=c,e[t+2]=u,e[t+3]=d}static multiplyQuaternionsFlat(e,t,r,i,s,o){let a=r[i],l=r[i+1],c=r[i+2],u=r[i+3],d=s[o],f=s[o+1],h=s[o+2],g=s[o+3];return e[t]=a*g+u*d+l*h-c*f,e[t+1]=l*g+u*f+c*d-a*h,e[t+2]=c*g+u*h+a*f-l*d,e[t+3]=u*g-a*d-l*f-c*h,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,r,i){return this._x=e,this._y=t,this._z=r,this._w=i,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let r=e._x,i=e._y,s=e._z,o=e._order,a=Math.cos,l=Math.sin,c=a(r/2),u=a(i/2),d=a(s/2),f=l(r/2),h=l(i/2),g=l(s/2);switch(o){case"XYZ":this._x=f*u*d+c*h*g,this._y=c*h*d-f*u*g,this._z=c*u*g+f*h*d,this._w=c*u*d-f*h*g;break;case"YXZ":this._x=f*u*d+c*h*g,this._y=c*h*d-f*u*g,this._z=c*u*g-f*h*d,this._w=c*u*d+f*h*g;break;case"ZXY":this._x=f*u*d-c*h*g,this._y=c*h*d+f*u*g,this._z=c*u*g+f*h*d,this._w=c*u*d-f*h*g;break;case"ZYX":this._x=f*u*d-c*h*g,this._y=c*h*d+f*u*g,this._z=c*u*g-f*h*d,this._w=c*u*d+f*h*g;break;case"YZX":this._x=f*u*d+c*h*g,this._y=c*h*d+f*u*g,this._z=c*u*g-f*h*d,this._w=c*u*d-f*h*g;break;case"XZY":this._x=f*u*d-c*h*g,this._y=c*h*d-f*u*g,this._z=c*u*g+f*h*d,this._w=c*u*d+f*h*g;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let r=t/2,i=Math.sin(r);return this._x=e.x*i,this._y=e.y*i,this._z=e.z*i,this._w=Math.cos(r),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,r=t[0],i=t[4],s=t[8],o=t[1],a=t[5],l=t[9],c=t[2],u=t[6],d=t[10],f=r+a+d;if(f>0){let h=.5/Math.sqrt(f+1);this._w=.25/h,this._x=(u-l)*h,this._y=(s-c)*h,this._z=(o-i)*h}else if(r>a&&r>d){let h=2*Math.sqrt(1+r-a-d);this._w=(u-l)/h,this._x=.25*h,this._y=(i+o)/h,this._z=(s+c)/h}else if(a>d){let h=2*Math.sqrt(1+a-r-d);this._w=(s-c)/h,this._x=(i+o)/h,this._y=.25*h,this._z=(l+u)/h}else{let h=2*Math.sqrt(1+d-r-a);this._w=(o-i)/h,this._x=(s+c)/h,this._y=(l+u)/h,this._z=.25*h}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let r=e.dot(t)+1;return r<Number.EPSILON?(r=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=r):(this._x=0,this._y=-e.z,this._z=e.y,this._w=r)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=r),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(Ze(this.dot(e),-1,1)))}rotateTowards(e,t){let r=this.angleTo(e);if(r===0)return this;let i=Math.min(1,t/r);return this.slerp(e,i),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let r=e._x,i=e._y,s=e._z,o=e._w,a=t._x,l=t._y,c=t._z,u=t._w;return this._x=r*u+o*a+i*c-s*l,this._y=i*u+o*l+s*a-r*c,this._z=s*u+o*c+r*l-i*a,this._w=o*u-r*a-i*l-s*c,this._onChangeCallback(),this}slerp(e,t){if(t===0)return this;if(t===1)return this.copy(e);let r=this._x,i=this._y,s=this._z,o=this._w,a=o*e._w+r*e._x+i*e._y+s*e._z;if(a<0?(this._w=-e._w,this._x=-e._x,this._y=-e._y,this._z=-e._z,a=-a):this.copy(e),a>=1)return this._w=o,this._x=r,this._y=i,this._z=s,this;let l=1-a*a;if(l<=Number.EPSILON){let h=1-t;return this._w=h*o+t*this._w,this._x=h*r+t*this._x,this._y=h*i+t*this._y,this._z=h*s+t*this._z,this.normalize(),this}let c=Math.sqrt(l),u=Math.atan2(c,a),d=Math.sin((1-t)*u)/c,f=Math.sin(t*u)/c;return this._w=o*d+this._w*f,this._x=r*d+this._x*f,this._y=i*d+this._y*f,this._z=s*d+this._z*f,this._onChangeCallback(),this}slerpQuaternions(e,t,r){return this.copy(e).slerp(t,r)}random(){let e=2*Math.PI*Math.random(),t=2*Math.PI*Math.random(),r=Math.random(),i=Math.sqrt(1-r),s=Math.sqrt(r);return this.set(i*Math.sin(e),i*Math.cos(e),s*Math.sin(t),s*Math.cos(t))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},N=class n{constructor(e=0,t=0,r=0){n.prototype.isVector3=!0,this.x=e,this.y=t,this.z=r}set(e,t,r){return r===void 0&&(r=this.z),this.x=e,this.y=t,this.z=r,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(wd.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(wd.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,r=this.y,i=this.z,s=e.elements;return this.x=s[0]*t+s[3]*r+s[6]*i,this.y=s[1]*t+s[4]*r+s[7]*i,this.z=s[2]*t+s[5]*r+s[8]*i,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,r=this.y,i=this.z,s=e.elements,o=1/(s[3]*t+s[7]*r+s[11]*i+s[15]);return this.x=(s[0]*t+s[4]*r+s[8]*i+s[12])*o,this.y=(s[1]*t+s[5]*r+s[9]*i+s[13])*o,this.z=(s[2]*t+s[6]*r+s[10]*i+s[14])*o,this}applyQuaternion(e){let t=this.x,r=this.y,i=this.z,s=e.x,o=e.y,a=e.z,l=e.w,c=2*(o*i-a*r),u=2*(a*t-s*i),d=2*(s*r-o*t);return this.x=t+l*c+o*d-a*u,this.y=r+l*u+a*c-s*d,this.z=i+l*d+s*u-o*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,r=this.y,i=this.z,s=e.elements;return this.x=s[0]*t+s[4]*r+s[8]*i,this.y=s[1]*t+s[5]*r+s[9]*i,this.z=s[2]*t+s[6]*r+s[10]*i,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=Ze(this.x,e.x,t.x),this.y=Ze(this.y,e.y,t.y),this.z=Ze(this.z,e.z,t.z),this}clampScalar(e,t){return this.x=Ze(this.x,e,t),this.y=Ze(this.y,e,t),this.z=Ze(this.z,e,t),this}clampLength(e,t){let r=this.length();return this.divideScalar(r||1).multiplyScalar(Ze(r,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,r){return this.x=e.x+(t.x-e.x)*r,this.y=e.y+(t.y-e.y)*r,this.z=e.z+(t.z-e.z)*r,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let r=e.x,i=e.y,s=e.z,o=t.x,a=t.y,l=t.z;return this.x=i*l-s*a,this.y=s*o-r*l,this.z=r*a-i*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let r=e.dot(this)/t;return this.copy(e).multiplyScalar(r)}projectOnPlane(e){return Hc.copy(this).projectOnVector(e),this.sub(Hc)}reflect(e){return this.sub(Hc.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let r=this.dot(e)/t;return Math.acos(Ze(r,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,r=this.y-e.y,i=this.z-e.z;return t*t+r*r+i*i}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,r){let i=Math.sin(t)*e;return this.x=i*Math.sin(r),this.y=Math.cos(t)*e,this.z=i*Math.cos(r),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,r){return this.x=e*Math.sin(t),this.y=r,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),r=this.setFromMatrixColumn(e,1).length(),i=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=r,this.z=i,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=Math.random()*Math.PI*2,t=Math.random()*2-1,r=Math.sqrt(1-t*t);return this.x=r*Math.cos(e),this.y=t,this.z=r*Math.sin(e),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},Hc=new N,wd=new ur,gn=class{constructor(e=new N(1/0,1/0,1/0),t=new N(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,r=e.length;t<r;t+=3)this.expandByPoint(Tn.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,r=e.count;t<r;t++)this.expandByPoint(Tn.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,r=e.length;t<r;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let r=Tn.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(r),this.max.copy(e).add(r),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let r=e.geometry;if(r!==void 0){let s=r.getAttribute("position");if(t===!0&&s!==void 0&&e.isInstancedMesh!==!0)for(let o=0,a=s.count;o<a;o++)e.isMesh===!0?e.getVertexPosition(o,Tn):Tn.fromBufferAttribute(s,o),Tn.applyMatrix4(e.matrixWorld),this.expandByPoint(Tn);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),Jo.copy(e.boundingBox)):(r.boundingBox===null&&r.computeBoundingBox(),Jo.copy(r.boundingBox)),Jo.applyMatrix4(e.matrixWorld),this.union(Jo)}let i=e.children;for(let s=0,o=i.length;s<o;s++)this.expandByObject(i[s],t);return this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y&&e.z>=this.min.z&&e.z<=this.max.z}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y&&e.max.z>=this.min.z&&e.min.z<=this.max.z}intersectsSphere(e){return this.clampPoint(e.center,Tn),Tn.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,r;return e.normal.x>0?(t=e.normal.x*this.min.x,r=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,r=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,r+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,r+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,r+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,r+=e.normal.z*this.min.z),t<=-e.constant&&r>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(Fs),$o.subVectors(this.max,Fs),Vi.subVectors(e.a,Fs),Gi.subVectors(e.b,Fs),Wi.subVectors(e.c,Fs),Tr.subVectors(Gi,Vi),Er.subVectors(Wi,Gi),ei.subVectors(Vi,Wi);let t=[0,-Tr.z,Tr.y,0,-Er.z,Er.y,0,-ei.z,ei.y,Tr.z,0,-Tr.x,Er.z,0,-Er.x,ei.z,0,-ei.x,-Tr.y,Tr.x,0,-Er.y,Er.x,0,-ei.y,ei.x,0];return!Vc(t,Vi,Gi,Wi,$o)||(t=[1,0,0,0,1,0,0,0,1],!Vc(t,Vi,Gi,Wi,$o))?!1:(Ko.crossVectors(Tr,Er),t=[Ko.x,Ko.y,Ko.z],Vc(t,Vi,Gi,Wi,$o))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,Tn).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(Tn).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(nr[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),nr[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),nr[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),nr[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),nr[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),nr[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),nr[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),nr[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(nr),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}},nr=[new N,new N,new N,new N,new N,new N,new N,new N],Tn=new N,Jo=new gn,Vi=new N,Gi=new N,Wi=new N,Tr=new N,Er=new N,ei=new N,Fs=new N,$o=new N,Ko=new N,ti=new N;function Vc(n,e,t,r,i){for(let s=0,o=n.length-3;s<=o;s+=3){ti.fromArray(n,s);let a=i.x*Math.abs(ti.x)+i.y*Math.abs(ti.y)+i.z*Math.abs(ti.z),l=e.dot(ti),c=t.dot(ti),u=r.dot(ti);if(Math.max(-Math.max(l,c,u),Math.min(l,c,u))>a)return!1}return!0}var mm=new gn,Ns=new N,Gc=new N,Fr=class{constructor(e=new N,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let r=this.center;t!==void 0?r.copy(t):mm.setFromPoints(e).getCenter(r);let i=0;for(let s=0,o=e.length;s<o;s++)i=Math.max(i,r.distanceToSquared(e[s]));return this.radius=Math.sqrt(i),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let r=this.center.distanceToSquared(e);return t.copy(e),r>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;Ns.subVectors(e,this.center);let t=Ns.lengthSq();if(t>this.radius*this.radius){let r=Math.sqrt(t),i=(r-this.radius)*.5;this.center.addScaledVector(Ns,i/r),this.radius+=i}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(Gc.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(Ns.copy(e.center).add(Gc)),this.expandByPoint(Ns.copy(e.center).sub(Gc))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}},rr=new N,Wc=new N,jo=new N,Cr=new N,qc=new N,Qo=new N,Xc=new N,Ea=class{constructor(e=new N,t=new N(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,rr)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let r=t.dot(this.direction);return r<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,r)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=rr.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(rr.copy(this.origin).addScaledVector(this.direction,t),rr.distanceToSquared(e))}distanceSqToSegment(e,t,r,i){Wc.copy(e).add(t).multiplyScalar(.5),jo.copy(t).sub(e).normalize(),Cr.copy(this.origin).sub(Wc);let s=e.distanceTo(t)*.5,o=-this.direction.dot(jo),a=Cr.dot(this.direction),l=-Cr.dot(jo),c=Cr.lengthSq(),u=Math.abs(1-o*o),d,f,h,g;if(u>0)if(d=o*l-a,f=o*a-l,g=s*u,d>=0)if(f>=-g)if(f<=g){let x=1/u;d*=x,f*=x,h=d*(d+o*f+2*a)+f*(o*d+f+2*l)+c}else f=s,d=Math.max(0,-(o*f+a)),h=-d*d+f*(f+2*l)+c;else f=-s,d=Math.max(0,-(o*f+a)),h=-d*d+f*(f+2*l)+c;else f<=-g?(d=Math.max(0,-(-o*s+a)),f=d>0?-s:Math.min(Math.max(-s,-l),s),h=-d*d+f*(f+2*l)+c):f<=g?(d=0,f=Math.min(Math.max(-s,-l),s),h=f*(f+2*l)+c):(d=Math.max(0,-(o*s+a)),f=d>0?s:Math.min(Math.max(-s,-l),s),h=-d*d+f*(f+2*l)+c);else f=o>0?-s:s,d=Math.max(0,-(o*f+a)),h=-d*d+f*(f+2*l)+c;return r&&r.copy(this.origin).addScaledVector(this.direction,d),i&&i.copy(Wc).addScaledVector(jo,f),h}intersectSphere(e,t){rr.subVectors(e.center,this.origin);let r=rr.dot(this.direction),i=rr.dot(rr)-r*r,s=e.radius*e.radius;if(i>s)return null;let o=Math.sqrt(s-i),a=r-o,l=r+o;return l<0?null:a<0?this.at(l,t):this.at(a,t)}intersectsSphere(e){return this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let r=-(this.origin.dot(e.normal)+e.constant)/t;return r>=0?r:null}intersectPlane(e,t){let r=this.distanceToPlane(e);return r===null?null:this.at(r,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let r,i,s,o,a,l,c=1/this.direction.x,u=1/this.direction.y,d=1/this.direction.z,f=this.origin;return c>=0?(r=(e.min.x-f.x)*c,i=(e.max.x-f.x)*c):(r=(e.max.x-f.x)*c,i=(e.min.x-f.x)*c),u>=0?(s=(e.min.y-f.y)*u,o=(e.max.y-f.y)*u):(s=(e.max.y-f.y)*u,o=(e.min.y-f.y)*u),r>o||s>i||((s>r||isNaN(r))&&(r=s),(o<i||isNaN(i))&&(i=o),d>=0?(a=(e.min.z-f.z)*d,l=(e.max.z-f.z)*d):(a=(e.max.z-f.z)*d,l=(e.min.z-f.z)*d),r>l||a>i)||((a>r||r!==r)&&(r=a),(l<i||i!==i)&&(i=l),i<0)?null:this.at(r>=0?r:i,t)}intersectsBox(e){return this.intersectBox(e,rr)!==null}intersectTriangle(e,t,r,i,s){qc.subVectors(t,e),Qo.subVectors(r,e),Xc.crossVectors(qc,Qo);let o=this.direction.dot(Xc),a;if(o>0){if(i)return null;a=1}else if(o<0)a=-1,o=-o;else return null;Cr.subVectors(this.origin,e);let l=a*this.direction.dot(Qo.crossVectors(Cr,Qo));if(l<0)return null;let c=a*this.direction.dot(qc.cross(Cr));if(c<0||l+c>o)return null;let u=-a*Cr.dot(Xc);return u<0?null:this.at(u/o,s)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},at=class n{constructor(e,t,r,i,s,o,a,l,c,u,d,f,h,g,x,m){n.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,r,i,s,o,a,l,c,u,d,f,h,g,x,m)}set(e,t,r,i,s,o,a,l,c,u,d,f,h,g,x,m){let p=this.elements;return p[0]=e,p[4]=t,p[8]=r,p[12]=i,p[1]=s,p[5]=o,p[9]=a,p[13]=l,p[2]=c,p[6]=u,p[10]=d,p[14]=f,p[3]=h,p[7]=g,p[11]=x,p[15]=m,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new n().fromArray(this.elements)}copy(e){let t=this.elements,r=e.elements;return t[0]=r[0],t[1]=r[1],t[2]=r[2],t[3]=r[3],t[4]=r[4],t[5]=r[5],t[6]=r[6],t[7]=r[7],t[8]=r[8],t[9]=r[9],t[10]=r[10],t[11]=r[11],t[12]=r[12],t[13]=r[13],t[14]=r[14],t[15]=r[15],this}copyPosition(e){let t=this.elements,r=e.elements;return t[12]=r[12],t[13]=r[13],t[14]=r[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,r){return e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),r.setFromMatrixColumn(this,2),this}makeBasis(e,t,r){return this.set(e.x,t.x,r.x,0,e.y,t.y,r.y,0,e.z,t.z,r.z,0,0,0,0,1),this}extractRotation(e){let t=this.elements,r=e.elements,i=1/qi.setFromMatrixColumn(e,0).length(),s=1/qi.setFromMatrixColumn(e,1).length(),o=1/qi.setFromMatrixColumn(e,2).length();return t[0]=r[0]*i,t[1]=r[1]*i,t[2]=r[2]*i,t[3]=0,t[4]=r[4]*s,t[5]=r[5]*s,t[6]=r[6]*s,t[7]=0,t[8]=r[8]*o,t[9]=r[9]*o,t[10]=r[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,r=e.x,i=e.y,s=e.z,o=Math.cos(r),a=Math.sin(r),l=Math.cos(i),c=Math.sin(i),u=Math.cos(s),d=Math.sin(s);if(e.order==="XYZ"){let f=o*u,h=o*d,g=a*u,x=a*d;t[0]=l*u,t[4]=-l*d,t[8]=c,t[1]=h+g*c,t[5]=f-x*c,t[9]=-a*l,t[2]=x-f*c,t[6]=g+h*c,t[10]=o*l}else if(e.order==="YXZ"){let f=l*u,h=l*d,g=c*u,x=c*d;t[0]=f+x*a,t[4]=g*a-h,t[8]=o*c,t[1]=o*d,t[5]=o*u,t[9]=-a,t[2]=h*a-g,t[6]=x+f*a,t[10]=o*l}else if(e.order==="ZXY"){let f=l*u,h=l*d,g=c*u,x=c*d;t[0]=f-x*a,t[4]=-o*d,t[8]=g+h*a,t[1]=h+g*a,t[5]=o*u,t[9]=x-f*a,t[2]=-o*c,t[6]=a,t[10]=o*l}else if(e.order==="ZYX"){let f=o*u,h=o*d,g=a*u,x=a*d;t[0]=l*u,t[4]=g*c-h,t[8]=f*c+x,t[1]=l*d,t[5]=x*c+f,t[9]=h*c-g,t[2]=-c,t[6]=a*l,t[10]=o*l}else if(e.order==="YZX"){let f=o*l,h=o*c,g=a*l,x=a*c;t[0]=l*u,t[4]=x-f*d,t[8]=g*d+h,t[1]=d,t[5]=o*u,t[9]=-a*u,t[2]=-c*u,t[6]=h*d+g,t[10]=f-x*d}else if(e.order==="XZY"){let f=o*l,h=o*c,g=a*l,x=a*c;t[0]=l*u,t[4]=-d,t[8]=c*u,t[1]=f*d+x,t[5]=o*u,t[9]=h*d-g,t[2]=g*d-h,t[6]=a*u,t[10]=x*d+f}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(gm,e,xm)}lookAt(e,t,r){let i=this.elements;return on.subVectors(e,t),on.lengthSq()===0&&(on.z=1),on.normalize(),Rr.crossVectors(r,on),Rr.lengthSq()===0&&(Math.abs(r.z)===1?on.x+=1e-4:on.z+=1e-4,on.normalize(),Rr.crossVectors(r,on)),Rr.normalize(),ea.crossVectors(on,Rr),i[0]=Rr.x,i[4]=ea.x,i[8]=on.x,i[1]=Rr.y,i[5]=ea.y,i[9]=on.y,i[2]=Rr.z,i[6]=ea.z,i[10]=on.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let r=e.elements,i=t.elements,s=this.elements,o=r[0],a=r[4],l=r[8],c=r[12],u=r[1],d=r[5],f=r[9],h=r[13],g=r[2],x=r[6],m=r[10],p=r[14],M=r[3],_=r[7],v=r[11],T=r[15],w=i[0],C=i[4],P=i[8],y=i[12],S=i[1],E=i[5],D=i[9],L=i[13],U=i[2],O=i[6],k=i[10],q=i[14],H=i[3],ne=i[7],ue=i[11],fe=i[15];return s[0]=o*w+a*S+l*U+c*H,s[4]=o*C+a*E+l*O+c*ne,s[8]=o*P+a*D+l*k+c*ue,s[12]=o*y+a*L+l*q+c*fe,s[1]=u*w+d*S+f*U+h*H,s[5]=u*C+d*E+f*O+h*ne,s[9]=u*P+d*D+f*k+h*ue,s[13]=u*y+d*L+f*q+h*fe,s[2]=g*w+x*S+m*U+p*H,s[6]=g*C+x*E+m*O+p*ne,s[10]=g*P+x*D+m*k+p*ue,s[14]=g*y+x*L+m*q+p*fe,s[3]=M*w+_*S+v*U+T*H,s[7]=M*C+_*E+v*O+T*ne,s[11]=M*P+_*D+v*k+T*ue,s[15]=M*y+_*L+v*q+T*fe,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],r=e[4],i=e[8],s=e[12],o=e[1],a=e[5],l=e[9],c=e[13],u=e[2],d=e[6],f=e[10],h=e[14],g=e[3],x=e[7],m=e[11],p=e[15];return g*(+s*l*d-i*c*d-s*a*f+r*c*f+i*a*h-r*l*h)+x*(+t*l*h-t*c*f+s*o*f-i*o*h+i*c*u-s*l*u)+m*(+t*c*d-t*a*h-s*o*d+r*o*h+s*a*u-r*c*u)+p*(-i*a*u-t*l*d+t*a*f+i*o*d-r*o*f+r*l*u)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,r){let i=this.elements;return e.isVector3?(i[12]=e.x,i[13]=e.y,i[14]=e.z):(i[12]=e,i[13]=t,i[14]=r),this}invert(){let e=this.elements,t=e[0],r=e[1],i=e[2],s=e[3],o=e[4],a=e[5],l=e[6],c=e[7],u=e[8],d=e[9],f=e[10],h=e[11],g=e[12],x=e[13],m=e[14],p=e[15],M=d*m*c-x*f*c+x*l*h-a*m*h-d*l*p+a*f*p,_=g*f*c-u*m*c-g*l*h+o*m*h+u*l*p-o*f*p,v=u*x*c-g*d*c+g*a*h-o*x*h-u*a*p+o*d*p,T=g*d*l-u*x*l-g*a*f+o*x*f+u*a*m-o*d*m,w=t*M+r*_+i*v+s*T;if(w===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let C=1/w;return e[0]=M*C,e[1]=(x*f*s-d*m*s-x*i*h+r*m*h+d*i*p-r*f*p)*C,e[2]=(a*m*s-x*l*s+x*i*c-r*m*c-a*i*p+r*l*p)*C,e[3]=(d*l*s-a*f*s-d*i*c+r*f*c+a*i*h-r*l*h)*C,e[4]=_*C,e[5]=(u*m*s-g*f*s+g*i*h-t*m*h-u*i*p+t*f*p)*C,e[6]=(g*l*s-o*m*s-g*i*c+t*m*c+o*i*p-t*l*p)*C,e[7]=(o*f*s-u*l*s+u*i*c-t*f*c-o*i*h+t*l*h)*C,e[8]=v*C,e[9]=(g*d*s-u*x*s-g*r*h+t*x*h+u*r*p-t*d*p)*C,e[10]=(o*x*s-g*a*s+g*r*c-t*x*c-o*r*p+t*a*p)*C,e[11]=(u*a*s-o*d*s-u*r*c+t*d*c+o*r*h-t*a*h)*C,e[12]=T*C,e[13]=(u*x*i-g*d*i+g*r*f-t*x*f-u*r*m+t*d*m)*C,e[14]=(g*a*i-o*x*i-g*r*l+t*x*l+o*r*m-t*a*m)*C,e[15]=(o*d*i-u*a*i+u*r*l-t*d*l-o*r*f+t*a*f)*C,this}scale(e){let t=this.elements,r=e.x,i=e.y,s=e.z;return t[0]*=r,t[4]*=i,t[8]*=s,t[1]*=r,t[5]*=i,t[9]*=s,t[2]*=r,t[6]*=i,t[10]*=s,t[3]*=r,t[7]*=i,t[11]*=s,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],r=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],i=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,r,i))}makeTranslation(e,t,r){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,r,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),r=Math.sin(e);return this.set(1,0,0,0,0,t,-r,0,0,r,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),r=Math.sin(e);return this.set(t,0,r,0,0,1,0,0,-r,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),r=Math.sin(e);return this.set(t,-r,0,0,r,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let r=Math.cos(t),i=Math.sin(t),s=1-r,o=e.x,a=e.y,l=e.z,c=s*o,u=s*a;return this.set(c*o+r,c*a-i*l,c*l+i*a,0,c*a+i*l,u*a+r,u*l-i*o,0,c*l-i*a,u*l+i*o,s*l*l+r,0,0,0,0,1),this}makeScale(e,t,r){return this.set(e,0,0,0,0,t,0,0,0,0,r,0,0,0,0,1),this}makeShear(e,t,r,i,s,o){return this.set(1,r,s,0,e,1,o,0,t,i,1,0,0,0,0,1),this}compose(e,t,r){let i=this.elements,s=t._x,o=t._y,a=t._z,l=t._w,c=s+s,u=o+o,d=a+a,f=s*c,h=s*u,g=s*d,x=o*u,m=o*d,p=a*d,M=l*c,_=l*u,v=l*d,T=r.x,w=r.y,C=r.z;return i[0]=(1-(x+p))*T,i[1]=(h+v)*T,i[2]=(g-_)*T,i[3]=0,i[4]=(h-v)*w,i[5]=(1-(f+p))*w,i[6]=(m+M)*w,i[7]=0,i[8]=(g+_)*C,i[9]=(m-M)*C,i[10]=(1-(f+x))*C,i[11]=0,i[12]=e.x,i[13]=e.y,i[14]=e.z,i[15]=1,this}decompose(e,t,r){let i=this.elements,s=qi.set(i[0],i[1],i[2]).length(),o=qi.set(i[4],i[5],i[6]).length(),a=qi.set(i[8],i[9],i[10]).length();this.determinant()<0&&(s=-s),e.x=i[12],e.y=i[13],e.z=i[14],En.copy(this);let c=1/s,u=1/o,d=1/a;return En.elements[0]*=c,En.elements[1]*=c,En.elements[2]*=c,En.elements[4]*=u,En.elements[5]*=u,En.elements[6]*=u,En.elements[8]*=d,En.elements[9]*=d,En.elements[10]*=d,t.setFromRotationMatrix(En),r.x=s,r.y=o,r.z=a,this}makePerspective(e,t,r,i,s,o,a=Hn){let l=this.elements,c=2*s/(t-e),u=2*s/(r-i),d=(t+e)/(t-e),f=(r+i)/(r-i),h,g;if(a===Hn)h=-(o+s)/(o-s),g=-2*o*s/(o-s);else if(a===qs)h=-o/(o-s),g=-o*s/(o-s);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return l[0]=c,l[4]=0,l[8]=d,l[12]=0,l[1]=0,l[5]=u,l[9]=f,l[13]=0,l[2]=0,l[6]=0,l[10]=h,l[14]=g,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(e,t,r,i,s,o,a=Hn){let l=this.elements,c=1/(t-e),u=1/(r-i),d=1/(o-s),f=(t+e)*c,h=(r+i)*u,g,x;if(a===Hn)g=(o+s)*d,x=-2*d;else if(a===qs)g=s*d,x=-1*d;else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return l[0]=2*c,l[4]=0,l[8]=0,l[12]=-f,l[1]=0,l[5]=2*u,l[9]=0,l[13]=-h,l[2]=0,l[6]=0,l[10]=x,l[14]=-g,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(e){let t=this.elements,r=e.elements;for(let i=0;i<16;i++)if(t[i]!==r[i])return!1;return!0}fromArray(e,t=0){for(let r=0;r<16;r++)this.elements[r]=e[r+t];return this}toArray(e=[],t=0){let r=this.elements;return e[t]=r[0],e[t+1]=r[1],e[t+2]=r[2],e[t+3]=r[3],e[t+4]=r[4],e[t+5]=r[5],e[t+6]=r[6],e[t+7]=r[7],e[t+8]=r[8],e[t+9]=r[9],e[t+10]=r[10],e[t+11]=r[11],e[t+12]=r[12],e[t+13]=r[13],e[t+14]=r[14],e[t+15]=r[15],e}},qi=new N,En=new at,gm=new N(0,0,0),xm=new N(1,1,1),Rr=new N,ea=new N,on=new N,Ad=new at,Td=new ur,Pn=class n{constructor(e=0,t=0,r=0,i=n.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=r,this._order=i}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,r,i=this._order){return this._x=e,this._y=t,this._z=r,this._order=i,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,r=!0){let i=e.elements,s=i[0],o=i[4],a=i[8],l=i[1],c=i[5],u=i[9],d=i[2],f=i[6],h=i[10];switch(t){case"XYZ":this._y=Math.asin(Ze(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-u,h),this._z=Math.atan2(-o,s)):(this._x=Math.atan2(f,c),this._z=0);break;case"YXZ":this._x=Math.asin(-Ze(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(a,h),this._z=Math.atan2(l,c)):(this._y=Math.atan2(-d,s),this._z=0);break;case"ZXY":this._x=Math.asin(Ze(f,-1,1)),Math.abs(f)<.9999999?(this._y=Math.atan2(-d,h),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(l,s));break;case"ZYX":this._y=Math.asin(-Ze(d,-1,1)),Math.abs(d)<.9999999?(this._x=Math.atan2(f,h),this._z=Math.atan2(l,s)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(Ze(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-u,c),this._y=Math.atan2(-d,s)):(this._x=0,this._y=Math.atan2(a,h));break;case"XZY":this._z=Math.asin(-Ze(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(f,c),this._y=Math.atan2(a,s)):(this._x=Math.atan2(-u,h),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,r===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,r){return Ad.makeRotationFromQuaternion(e),this.setFromRotationMatrix(Ad,t,r)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return Td.setFromEuler(this),this.setFromQuaternion(Td,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};Pn.DEFAULT_ORDER="XYZ";var Js=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},_m=0,Ed=new N,Xi=new ur,ir=new at,ta=new N,Bs=new N,ym=new N,vm=new ur,Cd=new N(1,0,0),Rd=new N(0,1,0),Pd=new N(0,0,1),Id={type:"added"},Sm={type:"removed"},Yi={type:"childadded",child:null},Yc={type:"childremoved",child:null},Pt=class n extends cr{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:_m++}),this.uuid=ds(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let e=new N,t=new Pn,r=new ur,i=new N(1,1,1);function s(){r.setFromEuler(t,!1)}function o(){t.setFromQuaternion(r,void 0,!1)}t._onChange(s),r._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:r},scale:{configurable:!0,enumerable:!0,value:i},modelViewMatrix:{value:new at},normalMatrix:{value:new Ge}}),this.matrix=new at,this.matrixWorld=new at,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new Js,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return Xi.setFromAxisAngle(e,t),this.quaternion.multiply(Xi),this}rotateOnWorldAxis(e,t){return Xi.setFromAxisAngle(e,t),this.quaternion.premultiply(Xi),this}rotateX(e){return this.rotateOnAxis(Cd,e)}rotateY(e){return this.rotateOnAxis(Rd,e)}rotateZ(e){return this.rotateOnAxis(Pd,e)}translateOnAxis(e,t){return Ed.copy(e).applyQuaternion(this.quaternion),this.position.add(Ed.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(Cd,e)}translateY(e){return this.translateOnAxis(Rd,e)}translateZ(e){return this.translateOnAxis(Pd,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(ir.copy(this.matrixWorld).invert())}lookAt(e,t,r){e.isVector3?ta.copy(e):ta.set(e,t,r);let i=this.parent;this.updateWorldMatrix(!0,!1),Bs.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?ir.lookAt(Bs,ta,this.up):ir.lookAt(ta,Bs,this.up),this.quaternion.setFromRotationMatrix(ir),i&&(ir.extractRotation(i.matrixWorld),Xi.setFromRotationMatrix(ir),this.quaternion.premultiply(Xi.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.removeFromParent(),e.parent=this,this.children.push(e),e.dispatchEvent(Id),Yi.child=e,this.dispatchEvent(Yi),Yi.child=null):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let r=0;r<arguments.length;r++)this.remove(arguments[r]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(Sm),Yc.child=e,this.dispatchEvent(Yc),Yc.child=null),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),ir.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),ir.multiply(e.parent.matrixWorld)),e.applyMatrix4(ir),e.removeFromParent(),e.parent=this,this.children.push(e),e.updateWorldMatrix(!1,!0),e.dispatchEvent(Id),Yi.child=e,this.dispatchEvent(Yi),Yi.child=null,this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let r=0,i=this.children.length;r<i;r++){let o=this.children[r].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,r=[]){this[e]===t&&r.push(this);let i=this.children;for(let s=0,o=i.length;s<o;s++)i[s].getObjectsByProperty(e,t,r);return r}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Bs,e,ym),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Bs,vm,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}traverse(e){e(this);let t=this.children;for(let r=0,i=t.length;r<i;r++)t[r].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let r=0,i=t.length;r<i;r++)t[r].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let r=0,i=t.length;r<i;r++)t[r].updateMatrixWorld(e)}updateWorldMatrix(e,t){let r=this.parent;if(e===!0&&r!==null&&r.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),t===!0){let i=this.children;for(let s=0,o=i.length;s<o;s++)i[s].updateWorldMatrix(!1,!0)}}toJSON(e){let t=e===void 0||typeof e=="string",r={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},r.metadata={version:4.6,type:"Object",generator:"Object3D.toJSON"});let i={};i.uuid=this.uuid,i.type=this.type,this.name!==""&&(i.name=this.name),this.castShadow===!0&&(i.castShadow=!0),this.receiveShadow===!0&&(i.receiveShadow=!0),this.visible===!1&&(i.visible=!1),this.frustumCulled===!1&&(i.frustumCulled=!1),this.renderOrder!==0&&(i.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(i.userData=this.userData),i.layers=this.layers.mask,i.matrix=this.matrix.toArray(),i.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(i.matrixAutoUpdate=!1),this.isInstancedMesh&&(i.type="InstancedMesh",i.count=this.count,i.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(i.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(i.type="BatchedMesh",i.perObjectFrustumCulled=this.perObjectFrustumCulled,i.sortObjects=this.sortObjects,i.drawRanges=this._drawRanges,i.reservedRanges=this._reservedRanges,i.visibility=this._visibility,i.active=this._active,i.bounds=this._bounds.map(a=>({boxInitialized:a.boxInitialized,boxMin:a.box.min.toArray(),boxMax:a.box.max.toArray(),sphereInitialized:a.sphereInitialized,sphereRadius:a.sphere.radius,sphereCenter:a.sphere.center.toArray()})),i.maxInstanceCount=this._maxInstanceCount,i.maxVertexCount=this._maxVertexCount,i.maxIndexCount=this._maxIndexCount,i.geometryInitialized=this._geometryInitialized,i.geometryCount=this._geometryCount,i.matricesTexture=this._matricesTexture.toJSON(e),this._colorsTexture!==null&&(i.colorsTexture=this._colorsTexture.toJSON(e)),this.boundingSphere!==null&&(i.boundingSphere={center:i.boundingSphere.center.toArray(),radius:i.boundingSphere.radius}),this.boundingBox!==null&&(i.boundingBox={min:i.boundingBox.min.toArray(),max:i.boundingBox.max.toArray()}));function s(a,l){return a[l.uuid]===void 0&&(a[l.uuid]=l.toJSON(e)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?i.background=this.background.toJSON():this.background.isTexture&&(i.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(i.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){i.geometry=s(e.geometries,this.geometry);let a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){let l=a.shapes;if(Array.isArray(l))for(let c=0,u=l.length;c<u;c++){let d=l[c];s(e.shapes,d)}else s(e.shapes,l)}}if(this.isSkinnedMesh&&(i.bindMode=this.bindMode,i.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(s(e.skeletons,this.skeleton),i.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let a=[];for(let l=0,c=this.material.length;l<c;l++)a.push(s(e.materials,this.material[l]));i.material=a}else i.material=s(e.materials,this.material);if(this.children.length>0){i.children=[];for(let a=0;a<this.children.length;a++)i.children.push(this.children[a].toJSON(e).object)}if(this.animations.length>0){i.animations=[];for(let a=0;a<this.animations.length;a++){let l=this.animations[a];i.animations.push(s(e.animations,l))}}if(t){let a=o(e.geometries),l=o(e.materials),c=o(e.textures),u=o(e.images),d=o(e.shapes),f=o(e.skeletons),h=o(e.animations),g=o(e.nodes);a.length>0&&(r.geometries=a),l.length>0&&(r.materials=l),c.length>0&&(r.textures=c),u.length>0&&(r.images=u),d.length>0&&(r.shapes=d),f.length>0&&(r.skeletons=f),h.length>0&&(r.animations=h),g.length>0&&(r.nodes=g)}return r.object=i,r;function o(a){let l=[];for(let c in a){let u=a[c];delete u.metadata,l.push(u)}return l}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let r=0;r<e.children.length;r++){let i=e.children[r];this.add(i.clone())}return this}};Pt.DEFAULT_UP=new N(0,1,0);Pt.DEFAULT_MATRIX_AUTO_UPDATE=!0;Pt.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var Cn=new N,sr=new N,Zc=new N,or=new N,Zi=new N,Ji=new N,Ld=new N,Jc=new N,$c=new N,Kc=new N,jc=new mt,Qc=new mt,eu=new mt,Lr=class n{constructor(e=new N,t=new N,r=new N){this.a=e,this.b=t,this.c=r}static getNormal(e,t,r,i){i.subVectors(r,t),Cn.subVectors(e,t),i.cross(Cn);let s=i.lengthSq();return s>0?i.multiplyScalar(1/Math.sqrt(s)):i.set(0,0,0)}static getBarycoord(e,t,r,i,s){Cn.subVectors(i,t),sr.subVectors(r,t),Zc.subVectors(e,t);let o=Cn.dot(Cn),a=Cn.dot(sr),l=Cn.dot(Zc),c=sr.dot(sr),u=sr.dot(Zc),d=o*c-a*a;if(d===0)return s.set(0,0,0),null;let f=1/d,h=(c*l-a*u)*f,g=(o*u-a*l)*f;return s.set(1-h-g,g,h)}static containsPoint(e,t,r,i){return this.getBarycoord(e,t,r,i,or)===null?!1:or.x>=0&&or.y>=0&&or.x+or.y<=1}static getInterpolation(e,t,r,i,s,o,a,l){return this.getBarycoord(e,t,r,i,or)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(s,or.x),l.addScaledVector(o,or.y),l.addScaledVector(a,or.z),l)}static getInterpolatedAttribute(e,t,r,i,s,o){return jc.setScalar(0),Qc.setScalar(0),eu.setScalar(0),jc.fromBufferAttribute(e,t),Qc.fromBufferAttribute(e,r),eu.fromBufferAttribute(e,i),o.setScalar(0),o.addScaledVector(jc,s.x),o.addScaledVector(Qc,s.y),o.addScaledVector(eu,s.z),o}static isFrontFacing(e,t,r,i){return Cn.subVectors(r,t),sr.subVectors(e,t),Cn.cross(sr).dot(i)<0}set(e,t,r){return this.a.copy(e),this.b.copy(t),this.c.copy(r),this}setFromPointsAndIndices(e,t,r,i){return this.a.copy(e[t]),this.b.copy(e[r]),this.c.copy(e[i]),this}setFromAttributeAndIndices(e,t,r,i){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,r),this.c.fromBufferAttribute(e,i),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return Cn.subVectors(this.c,this.b),sr.subVectors(this.a,this.b),Cn.cross(sr).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return n.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return n.getBarycoord(e,this.a,this.b,this.c,t)}getInterpolation(e,t,r,i,s){return n.getInterpolation(e,this.a,this.b,this.c,t,r,i,s)}containsPoint(e){return n.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return n.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let r=this.a,i=this.b,s=this.c,o,a;Zi.subVectors(i,r),Ji.subVectors(s,r),Jc.subVectors(e,r);let l=Zi.dot(Jc),c=Ji.dot(Jc);if(l<=0&&c<=0)return t.copy(r);$c.subVectors(e,i);let u=Zi.dot($c),d=Ji.dot($c);if(u>=0&&d<=u)return t.copy(i);let f=l*d-u*c;if(f<=0&&l>=0&&u<=0)return o=l/(l-u),t.copy(r).addScaledVector(Zi,o);Kc.subVectors(e,s);let h=Zi.dot(Kc),g=Ji.dot(Kc);if(g>=0&&h<=g)return t.copy(s);let x=h*c-l*g;if(x<=0&&c>=0&&g<=0)return a=c/(c-g),t.copy(r).addScaledVector(Ji,a);let m=u*g-h*d;if(m<=0&&d-u>=0&&h-g>=0)return Ld.subVectors(s,i),a=(d-u)/(d-u+(h-g)),t.copy(i).addScaledVector(Ld,a);let p=1/(m+x+f);return o=x*p,a=f*p,t.copy(r).addScaledVector(Zi,o).addScaledVector(Ji,a)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},Bh={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},Pr={h:0,s:0,l:0},na={h:0,s:0,l:0};function tu(n,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?n+(e-n)*6*t:t<1/2?e:t<2/3?n+(e-n)*6*(2/3-t):n}var Je=class{constructor(e,t,r){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,r)}set(e,t,r){if(t===void 0&&r===void 0){let i=e;i&&i.isColor?this.copy(i):typeof i=="number"?this.setHex(i):typeof i=="string"&&this.setStyle(i)}else this.setRGB(e,t,r);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=ln){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,et.toWorkingColorSpace(this,t),this}setRGB(e,t,r,i=et.workingColorSpace){return this.r=e,this.g=t,this.b=r,et.toWorkingColorSpace(this,i),this}setHSL(e,t,r,i=et.workingColorSpace){if(e=fm(e,1),t=Ze(t,0,1),r=Ze(r,0,1),t===0)this.r=this.g=this.b=r;else{let s=r<=.5?r*(1+t):r+t-r*t,o=2*r-s;this.r=tu(o,s,e+1/3),this.g=tu(o,s,e),this.b=tu(o,s,e-1/3)}return et.toWorkingColorSpace(this,i),this}setStyle(e,t=ln){function r(s){s!==void 0&&parseFloat(s)<1&&console.warn("THREE.Color: Alpha component of "+e+" will be ignored.")}let i;if(i=/^(\w+)\(([^\)]*)\)/.exec(e)){let s,o=i[1],a=i[2];switch(o){case"rgb":case"rgba":if(s=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return r(s[4]),this.setRGB(Math.min(255,parseInt(s[1],10))/255,Math.min(255,parseInt(s[2],10))/255,Math.min(255,parseInt(s[3],10))/255,t);if(s=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return r(s[4]),this.setRGB(Math.min(100,parseInt(s[1],10))/100,Math.min(100,parseInt(s[2],10))/100,Math.min(100,parseInt(s[3],10))/100,t);break;case"hsl":case"hsla":if(s=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return r(s[4]),this.setHSL(parseFloat(s[1])/360,parseFloat(s[2])/100,parseFloat(s[3])/100,t);break;default:console.warn("THREE.Color: Unknown color model "+e)}}else if(i=/^\#([A-Fa-f\d]+)$/.exec(e)){let s=i[1],o=s.length;if(o===3)return this.setRGB(parseInt(s.charAt(0),16)/15,parseInt(s.charAt(1),16)/15,parseInt(s.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(s,16),t);console.warn("THREE.Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=ln){let r=Bh[e.toLowerCase()];return r!==void 0?this.setHex(r,t):console.warn("THREE.Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=ar(e.r),this.g=ar(e.g),this.b=ar(e.b),this}copyLinearToSRGB(e){return this.r=ts(e.r),this.g=ts(e.g),this.b=ts(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=ln){return et.fromWorkingColorSpace(Ot.copy(this),e),Math.round(Ze(Ot.r*255,0,255))*65536+Math.round(Ze(Ot.g*255,0,255))*256+Math.round(Ze(Ot.b*255,0,255))}getHexString(e=ln){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=et.workingColorSpace){et.fromWorkingColorSpace(Ot.copy(this),t);let r=Ot.r,i=Ot.g,s=Ot.b,o=Math.max(r,i,s),a=Math.min(r,i,s),l,c,u=(a+o)/2;if(a===o)l=0,c=0;else{let d=o-a;switch(c=u<=.5?d/(o+a):d/(2-o-a),o){case r:l=(i-s)/d+(i<s?6:0);break;case i:l=(s-r)/d+2;break;case s:l=(r-i)/d+4;break}l/=6}return e.h=l,e.s=c,e.l=u,e}getRGB(e,t=et.workingColorSpace){return et.fromWorkingColorSpace(Ot.copy(this),t),e.r=Ot.r,e.g=Ot.g,e.b=Ot.b,e}getStyle(e=ln){et.fromWorkingColorSpace(Ot.copy(this),e);let t=Ot.r,r=Ot.g,i=Ot.b;return e!==ln?`color(${e} ${t.toFixed(3)} ${r.toFixed(3)} ${i.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(r*255)},${Math.round(i*255)})`}offsetHSL(e,t,r){return this.getHSL(Pr),this.setHSL(Pr.h+e,Pr.s+t,Pr.l+r)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,r){return this.r=e.r+(t.r-e.r)*r,this.g=e.g+(t.g-e.g)*r,this.b=e.b+(t.b-e.b)*r,this}lerpHSL(e,t){this.getHSL(Pr),e.getHSL(na);let r=Oc(Pr.h,na.h,t),i=Oc(Pr.s,na.s,t),s=Oc(Pr.l,na.l,t);return this.setHSL(r,i,s),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,r=this.g,i=this.b,s=e.elements;return this.r=s[0]*t+s[3]*r+s[6]*i,this.g=s[1]*t+s[4]*r+s[7]*i,this.b=s[2]*t+s[5]*r+s[8]*i,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},Ot=new Je;Je.NAMES=Bh;var Mm=0,Nr=class extends cr{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:Mm++}),this.uuid=ds(),this.name="",this.type="Material",this.blending=oi,this.side=lr,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=_a,this.blendDst=ya,this.blendEquation=Ur,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new Je(0,0,0),this.blendAlpha=0,this.depthFunc=ai,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=du,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=ii,this.stencilZFail=ii,this.stencilZPass=ii,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let r=e[t];if(r===void 0){console.warn(`THREE.Material: parameter '${t}' has value of undefined.`);continue}let i=this[t];if(i===void 0){console.warn(`THREE.Material: '${t}' is not a property of THREE.${this.type}.`);continue}i&&i.isColor?i.set(r):i&&i.isVector3&&r&&r.isVector3?i.copy(r):this[t]=r}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let r={metadata:{version:4.6,type:"Material",generator:"Material.toJSON"}};r.uuid=this.uuid,r.type=this.type,this.name!==""&&(r.name=this.name),this.color&&this.color.isColor&&(r.color=this.color.getHex()),this.roughness!==void 0&&(r.roughness=this.roughness),this.metalness!==void 0&&(r.metalness=this.metalness),this.sheen!==void 0&&(r.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(r.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(r.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(r.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&this.emissiveIntensity!==1&&(r.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(r.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(r.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(r.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(r.shininess=this.shininess),this.clearcoat!==void 0&&(r.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(r.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(r.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(r.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(r.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,r.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.dispersion!==void 0&&(r.dispersion=this.dispersion),this.iridescence!==void 0&&(r.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(r.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(r.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(r.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(r.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(r.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(r.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(r.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(r.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(r.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(r.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(r.lightMap=this.lightMap.toJSON(e).uuid,r.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(r.aoMap=this.aoMap.toJSON(e).uuid,r.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(r.bumpMap=this.bumpMap.toJSON(e).uuid,r.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(r.normalMap=this.normalMap.toJSON(e).uuid,r.normalMapType=this.normalMapType,r.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(r.displacementMap=this.displacementMap.toJSON(e).uuid,r.displacementScale=this.displacementScale,r.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(r.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(r.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(r.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(r.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(r.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(r.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(r.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(r.combine=this.combine)),this.envMapRotation!==void 0&&(r.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(r.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(r.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(r.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(r.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(r.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(r.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(r.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(r.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(r.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(r.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(r.size=this.size),this.shadowSide!==null&&(r.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(r.sizeAttenuation=this.sizeAttenuation),this.blending!==oi&&(r.blending=this.blending),this.side!==lr&&(r.side=this.side),this.vertexColors===!0&&(r.vertexColors=!0),this.opacity<1&&(r.opacity=this.opacity),this.transparent===!0&&(r.transparent=!0),this.blendSrc!==_a&&(r.blendSrc=this.blendSrc),this.blendDst!==ya&&(r.blendDst=this.blendDst),this.blendEquation!==Ur&&(r.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(r.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(r.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(r.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(r.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(r.blendAlpha=this.blendAlpha),this.depthFunc!==ai&&(r.depthFunc=this.depthFunc),this.depthTest===!1&&(r.depthTest=this.depthTest),this.depthWrite===!1&&(r.depthWrite=this.depthWrite),this.colorWrite===!1&&(r.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(r.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==du&&(r.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(r.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(r.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==ii&&(r.stencilFail=this.stencilFail),this.stencilZFail!==ii&&(r.stencilZFail=this.stencilZFail),this.stencilZPass!==ii&&(r.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(r.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(r.rotation=this.rotation),this.polygonOffset===!0&&(r.polygonOffset=!0),this.polygonOffsetFactor!==0&&(r.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(r.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(r.linewidth=this.linewidth),this.dashSize!==void 0&&(r.dashSize=this.dashSize),this.gapSize!==void 0&&(r.gapSize=this.gapSize),this.scale!==void 0&&(r.scale=this.scale),this.dithering===!0&&(r.dithering=!0),this.alphaTest>0&&(r.alphaTest=this.alphaTest),this.alphaHash===!0&&(r.alphaHash=!0),this.alphaToCoverage===!0&&(r.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(r.premultipliedAlpha=!0),this.forceSinglePass===!0&&(r.forceSinglePass=!0),this.wireframe===!0&&(r.wireframe=!0),this.wireframeLinewidth>1&&(r.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(r.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(r.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(r.flatShading=!0),this.visible===!1&&(r.visible=!1),this.toneMapped===!1&&(r.toneMapped=!1),this.fog===!1&&(r.fog=!1),Object.keys(this.userData).length>0&&(r.userData=this.userData);function i(s){let o=[];for(let a in s){let l=s[a];delete l.metadata,o.push(l)}return o}if(t){let s=i(e.textures),o=i(e.images);s.length>0&&(r.textures=s),o.length>0&&(r.images=o)}return r}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,r=null;if(t!==null){let i=t.length;r=new Array(i);for(let s=0;s!==i;++s)r[s]=t[s].clone()}return this.clippingPlanes=r,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}onBuild(){console.warn("Material: onBuild() has been removed.")}},ui=class extends Nr{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new Je(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Pn,this.combine=rl,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}};var bt=new N,ra=new de,kt=class{constructor(e,t,r=!1){if(Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=r,this.usage=hu,this.updateRanges=[],this.gpuType=Ln,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,r){e*=this.itemSize,r*=t.itemSize;for(let i=0,s=this.itemSize;i<s;i++)this.array[e+i]=t.array[r+i];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,r=this.count;t<r;t++)ra.fromBufferAttribute(this,t),ra.applyMatrix3(e),this.setXY(t,ra.x,ra.y);else if(this.itemSize===3)for(let t=0,r=this.count;t<r;t++)bt.fromBufferAttribute(this,t),bt.applyMatrix3(e),this.setXYZ(t,bt.x,bt.y,bt.z);return this}applyMatrix4(e){for(let t=0,r=this.count;t<r;t++)bt.fromBufferAttribute(this,t),bt.applyMatrix4(e),this.setXYZ(t,bt.x,bt.y,bt.z);return this}applyNormalMatrix(e){for(let t=0,r=this.count;t<r;t++)bt.fromBufferAttribute(this,t),bt.applyNormalMatrix(e),this.setXYZ(t,bt.x,bt.y,bt.z);return this}transformDirection(e){for(let t=0,r=this.count;t<r;t++)bt.fromBufferAttribute(this,t),bt.transformDirection(e),this.setXYZ(t,bt.x,bt.y,bt.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let r=this.array[e*this.itemSize+t];return this.normalized&&(r=Us(r,this.array)),r}setComponent(e,t,r){return this.normalized&&(r=jt(r,this.array)),this.array[e*this.itemSize+t]=r,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=Us(t,this.array)),t}setX(e,t){return this.normalized&&(t=jt(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=Us(t,this.array)),t}setY(e,t){return this.normalized&&(t=jt(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=Us(t,this.array)),t}setZ(e,t){return this.normalized&&(t=jt(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=Us(t,this.array)),t}setW(e,t){return this.normalized&&(t=jt(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,r){return e*=this.itemSize,this.normalized&&(t=jt(t,this.array),r=jt(r,this.array)),this.array[e+0]=t,this.array[e+1]=r,this}setXYZ(e,t,r,i){return e*=this.itemSize,this.normalized&&(t=jt(t,this.array),r=jt(r,this.array),i=jt(i,this.array)),this.array[e+0]=t,this.array[e+1]=r,this.array[e+2]=i,this}setXYZW(e,t,r,i,s){return e*=this.itemSize,this.normalized&&(t=jt(t,this.array),r=jt(r,this.array),i=jt(i,this.array),s=jt(s,this.array)),this.array[e+0]=t,this.array[e+1]=r,this.array[e+2]=i,this.array[e+3]=s,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(e.name=this.name),this.usage!==hu&&(e.usage=this.usage),e}};var $s=class extends kt{constructor(e,t,r){super(new Uint16Array(e),t,r)}};var Ks=class extends kt{constructor(e,t,r){super(new Uint32Array(e),t,r)}};var _t=class extends kt{constructor(e,t,r){super(new Float32Array(e),t,r)}},bm=0,mn=new at,nu=new Pt,$i=new N,an=new gn,Os=new gn,Rt=new N,nn=class n extends cr{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:bm++}),this.uuid=ds(),this.name="",this.type="BufferGeometry",this.index=null,this.indirect=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(Ou(e)?Ks:$s)(e,1):this.index=e,this}setIndirect(e){return this.indirect=e,this}getIndirect(){return this.indirect}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,r=0){this.groups.push({start:e,count:t,materialIndex:r})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let r=this.attributes.normal;if(r!==void 0){let s=new Ge().getNormalMatrix(e);r.applyNormalMatrix(s),r.needsUpdate=!0}let i=this.attributes.tangent;return i!==void 0&&(i.transformDirection(e),i.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(e){return mn.makeRotationFromQuaternion(e),this.applyMatrix4(mn),this}rotateX(e){return mn.makeRotationX(e),this.applyMatrix4(mn),this}rotateY(e){return mn.makeRotationY(e),this.applyMatrix4(mn),this}rotateZ(e){return mn.makeRotationZ(e),this.applyMatrix4(mn),this}translate(e,t,r){return mn.makeTranslation(e,t,r),this.applyMatrix4(mn),this}scale(e,t,r){return mn.makeScale(e,t,r),this.applyMatrix4(mn),this}lookAt(e){return nu.lookAt(e),nu.updateMatrix(),this.applyMatrix4(nu.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter($i).negate(),this.translate($i.x,$i.y,$i.z),this}setFromPoints(e){let t=this.getAttribute("position");if(t===void 0){let r=[];for(let i=0,s=e.length;i<s;i++){let o=e[i];r.push(o.x,o.y,o.z||0)}this.setAttribute("position",new _t(r,3))}else{let r=Math.min(e.length,t.count);for(let i=0;i<r;i++){let s=e[i];t.setXYZ(i,s.x,s.y,s.z||0)}e.length>t.count&&console.warn("THREE.BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry."),t.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new gn);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error("THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new N(-1/0,-1/0,-1/0),new N(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let r=0,i=t.length;r<i;r++){let s=t[r];an.setFromBufferAttribute(s),this.morphTargetsRelative?(Rt.addVectors(this.boundingBox.min,an.min),this.boundingBox.expandByPoint(Rt),Rt.addVectors(this.boundingBox.max,an.max),this.boundingBox.expandByPoint(Rt)):(this.boundingBox.expandByPoint(an.min),this.boundingBox.expandByPoint(an.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Fr);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error("THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new N,1/0);return}if(e){let r=this.boundingSphere.center;if(an.setFromBufferAttribute(e),t)for(let s=0,o=t.length;s<o;s++){let a=t[s];Os.setFromBufferAttribute(a),this.morphTargetsRelative?(Rt.addVectors(an.min,Os.min),an.expandByPoint(Rt),Rt.addVectors(an.max,Os.max),an.expandByPoint(Rt)):(an.expandByPoint(Os.min),an.expandByPoint(Os.max))}an.getCenter(r);let i=0;for(let s=0,o=e.count;s<o;s++)Rt.fromBufferAttribute(e,s),i=Math.max(i,r.distanceToSquared(Rt));if(t)for(let s=0,o=t.length;s<o;s++){let a=t[s],l=this.morphTargetsRelative;for(let c=0,u=a.count;c<u;c++)Rt.fromBufferAttribute(a,c),l&&($i.fromBufferAttribute(e,c),Rt.add($i)),i=Math.max(i,r.distanceToSquared(Rt))}this.boundingSphere.radius=Math.sqrt(i),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let r=t.position,i=t.normal,s=t.uv;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new kt(new Float32Array(4*r.count),4));let o=this.getAttribute("tangent"),a=[],l=[];for(let P=0;P<r.count;P++)a[P]=new N,l[P]=new N;let c=new N,u=new N,d=new N,f=new de,h=new de,g=new de,x=new N,m=new N;function p(P,y,S){c.fromBufferAttribute(r,P),u.fromBufferAttribute(r,y),d.fromBufferAttribute(r,S),f.fromBufferAttribute(s,P),h.fromBufferAttribute(s,y),g.fromBufferAttribute(s,S),u.sub(c),d.sub(c),h.sub(f),g.sub(f);let E=1/(h.x*g.y-g.x*h.y);isFinite(E)&&(x.copy(u).multiplyScalar(g.y).addScaledVector(d,-h.y).multiplyScalar(E),m.copy(d).multiplyScalar(h.x).addScaledVector(u,-g.x).multiplyScalar(E),a[P].add(x),a[y].add(x),a[S].add(x),l[P].add(m),l[y].add(m),l[S].add(m))}let M=this.groups;M.length===0&&(M=[{start:0,count:e.count}]);for(let P=0,y=M.length;P<y;++P){let S=M[P],E=S.start,D=S.count;for(let L=E,U=E+D;L<U;L+=3)p(e.getX(L+0),e.getX(L+1),e.getX(L+2))}let _=new N,v=new N,T=new N,w=new N;function C(P){T.fromBufferAttribute(i,P),w.copy(T);let y=a[P];_.copy(y),_.sub(T.multiplyScalar(T.dot(y))).normalize(),v.crossVectors(w,y);let E=v.dot(l[P])<0?-1:1;o.setXYZW(P,_.x,_.y,_.z,E)}for(let P=0,y=M.length;P<y;++P){let S=M[P],E=S.start,D=S.count;for(let L=E,U=E+D;L<U;L+=3)C(e.getX(L+0)),C(e.getX(L+1)),C(e.getX(L+2))}}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let r=this.getAttribute("normal");if(r===void 0)r=new kt(new Float32Array(t.count*3),3),this.setAttribute("normal",r);else for(let f=0,h=r.count;f<h;f++)r.setXYZ(f,0,0,0);let i=new N,s=new N,o=new N,a=new N,l=new N,c=new N,u=new N,d=new N;if(e)for(let f=0,h=e.count;f<h;f+=3){let g=e.getX(f+0),x=e.getX(f+1),m=e.getX(f+2);i.fromBufferAttribute(t,g),s.fromBufferAttribute(t,x),o.fromBufferAttribute(t,m),u.subVectors(o,s),d.subVectors(i,s),u.cross(d),a.fromBufferAttribute(r,g),l.fromBufferAttribute(r,x),c.fromBufferAttribute(r,m),a.add(u),l.add(u),c.add(u),r.setXYZ(g,a.x,a.y,a.z),r.setXYZ(x,l.x,l.y,l.z),r.setXYZ(m,c.x,c.y,c.z)}else for(let f=0,h=t.count;f<h;f+=3)i.fromBufferAttribute(t,f+0),s.fromBufferAttribute(t,f+1),o.fromBufferAttribute(t,f+2),u.subVectors(o,s),d.subVectors(i,s),u.cross(d),r.setXYZ(f+0,u.x,u.y,u.z),r.setXYZ(f+1,u.x,u.y,u.z),r.setXYZ(f+2,u.x,u.y,u.z);this.normalizeNormals(),r.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,r=e.count;t<r;t++)Rt.fromBufferAttribute(e,t),Rt.normalize(),e.setXYZ(t,Rt.x,Rt.y,Rt.z)}toNonIndexed(){function e(a,l){let c=a.array,u=a.itemSize,d=a.normalized,f=new c.constructor(l.length*u),h=0,g=0;for(let x=0,m=l.length;x<m;x++){a.isInterleavedBufferAttribute?h=l[x]*a.data.stride+a.offset:h=l[x]*u;for(let p=0;p<u;p++)f[g++]=c[h++]}return new kt(f,u,d)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new n,r=this.index.array,i=this.attributes;for(let a in i){let l=i[a],c=e(l,r);t.setAttribute(a,c)}let s=this.morphAttributes;for(let a in s){let l=[],c=s[a];for(let u=0,d=c.length;u<d;u++){let f=c[u],h=e(f,r);l.push(h)}t.morphAttributes[a]=l}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let a=0,l=o.length;a<l;a++){let c=o[a];t.addGroup(c.start,c.count,c.materialIndex)}return t}toJSON(){let e={metadata:{version:4.6,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.type,this.name!==""&&(e.name=this.name),Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0){let l=this.parameters;for(let c in l)l[c]!==void 0&&(e[c]=l[c]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let r=this.attributes;for(let l in r){let c=r[l];e.data.attributes[l]=c.toJSON(e.data)}let i={},s=!1;for(let l in this.morphAttributes){let c=this.morphAttributes[l],u=[];for(let d=0,f=c.length;d<f;d++){let h=c[d];u.push(h.toJSON(e.data))}u.length>0&&(i[l]=u,s=!0)}s&&(e.data.morphAttributes=i,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let a=this.boundingSphere;return a!==null&&(e.data.boundingSphere={center:a.center.toArray(),radius:a.radius}),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let r=e.index;r!==null&&this.setIndex(r.clone(t));let i=e.attributes;for(let c in i){let u=i[c];this.setAttribute(c,u.clone(t))}let s=e.morphAttributes;for(let c in s){let u=[],d=s[c];for(let f=0,h=d.length;f<h;f++)u.push(d[f].clone(t));this.morphAttributes[c]=u}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let c=0,u=o.length;c<u;c++){let d=o[c];this.addGroup(d.start,d.count,d.materialIndex)}let a=e.boundingBox;a!==null&&(this.boundingBox=a.clone());let l=e.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}},Dd=new at,ni=new Ea,ia=new Fr,Ud=new N,sa=new N,oa=new N,aa=new N,ru=new N,la=new N,Fd=new N,ca=new N,zt=class extends Pt{constructor(e=new nn,t=new ui){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,r=Object.keys(t);if(r.length>0){let i=t[r[0]];if(i!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let s=0,o=i.length;s<o;s++){let a=i[s].name||String(s);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=s}}}}getVertexPosition(e,t){let r=this.geometry,i=r.attributes.position,s=r.morphAttributes.position,o=r.morphTargetsRelative;t.fromBufferAttribute(i,e);let a=this.morphTargetInfluences;if(s&&a){la.set(0,0,0);for(let l=0,c=s.length;l<c;l++){let u=a[l],d=s[l];u!==0&&(ru.fromBufferAttribute(d,e),o?la.addScaledVector(ru,u):la.addScaledVector(ru.sub(t),u))}t.add(la)}return t}raycast(e,t){let r=this.geometry,i=this.material,s=this.matrixWorld;i!==void 0&&(r.boundingSphere===null&&r.computeBoundingSphere(),ia.copy(r.boundingSphere),ia.applyMatrix4(s),ni.copy(e.ray).recast(e.near),!(ia.containsPoint(ni.origin)===!1&&(ni.intersectSphere(ia,Ud)===null||ni.origin.distanceToSquared(Ud)>(e.far-e.near)**2))&&(Dd.copy(s).invert(),ni.copy(e.ray).applyMatrix4(Dd),!(r.boundingBox!==null&&ni.intersectsBox(r.boundingBox)===!1)&&this._computeIntersections(e,t,ni)))}_computeIntersections(e,t,r){let i,s=this.geometry,o=this.material,a=s.index,l=s.attributes.position,c=s.attributes.uv,u=s.attributes.uv1,d=s.attributes.normal,f=s.groups,h=s.drawRange;if(a!==null)if(Array.isArray(o))for(let g=0,x=f.length;g<x;g++){let m=f[g],p=o[m.materialIndex],M=Math.max(m.start,h.start),_=Math.min(a.count,Math.min(m.start+m.count,h.start+h.count));for(let v=M,T=_;v<T;v+=3){let w=a.getX(v),C=a.getX(v+1),P=a.getX(v+2);i=ua(this,p,e,r,c,u,d,w,C,P),i&&(i.faceIndex=Math.floor(v/3),i.face.materialIndex=m.materialIndex,t.push(i))}}else{let g=Math.max(0,h.start),x=Math.min(a.count,h.start+h.count);for(let m=g,p=x;m<p;m+=3){let M=a.getX(m),_=a.getX(m+1),v=a.getX(m+2);i=ua(this,o,e,r,c,u,d,M,_,v),i&&(i.faceIndex=Math.floor(m/3),t.push(i))}}else if(l!==void 0)if(Array.isArray(o))for(let g=0,x=f.length;g<x;g++){let m=f[g],p=o[m.materialIndex],M=Math.max(m.start,h.start),_=Math.min(l.count,Math.min(m.start+m.count,h.start+h.count));for(let v=M,T=_;v<T;v+=3){let w=v,C=v+1,P=v+2;i=ua(this,p,e,r,c,u,d,w,C,P),i&&(i.faceIndex=Math.floor(v/3),i.face.materialIndex=m.materialIndex,t.push(i))}}else{let g=Math.max(0,h.start),x=Math.min(l.count,h.start+h.count);for(let m=g,p=x;m<p;m+=3){let M=m,_=m+1,v=m+2;i=ua(this,o,e,r,c,u,d,M,_,v),i&&(i.faceIndex=Math.floor(m/3),t.push(i))}}}};function wm(n,e,t,r,i,s,o,a){let l;if(e.side===Xt?l=r.intersectTriangle(o,s,i,!0,a):l=r.intersectTriangle(i,s,o,e.side===lr,a),l===null)return null;ca.copy(a),ca.applyMatrix4(n.matrixWorld);let c=t.ray.origin.distanceTo(ca);return c<t.near||c>t.far?null:{distance:c,point:ca.clone(),object:n}}function ua(n,e,t,r,i,s,o,a,l,c){n.getVertexPosition(a,sa),n.getVertexPosition(l,oa),n.getVertexPosition(c,aa);let u=wm(n,e,t,r,sa,oa,aa,Fd);if(u){let d=new N;Lr.getBarycoord(Fd,sa,oa,aa,d),i&&(u.uv=Lr.getInterpolatedAttribute(i,a,l,c,d,new de)),s&&(u.uv1=Lr.getInterpolatedAttribute(s,a,l,c,d,new de)),o&&(u.normal=Lr.getInterpolatedAttribute(o,a,l,c,d,new N),u.normal.dot(r.direction)>0&&u.normal.multiplyScalar(-1));let f={a,b:l,c,normal:new N,materialIndex:0};Lr.getNormal(sa,oa,aa,f.normal),u.face=f,u.barycoord=d}return u}var fr=class n extends nn{constructor(e=1,t=1,r=1,i=1,s=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:r,widthSegments:i,heightSegments:s,depthSegments:o};let a=this;i=Math.floor(i),s=Math.floor(s),o=Math.floor(o);let l=[],c=[],u=[],d=[],f=0,h=0;g("z","y","x",-1,-1,r,t,e,o,s,0),g("z","y","x",1,-1,r,t,-e,o,s,1),g("x","z","y",1,1,e,r,t,i,o,2),g("x","z","y",1,-1,e,r,-t,i,o,3),g("x","y","z",1,-1,e,t,r,i,s,4),g("x","y","z",-1,-1,e,t,-r,i,s,5),this.setIndex(l),this.setAttribute("position",new _t(c,3)),this.setAttribute("normal",new _t(u,3)),this.setAttribute("uv",new _t(d,2));function g(x,m,p,M,_,v,T,w,C,P,y){let S=v/C,E=T/P,D=v/2,L=T/2,U=w/2,O=C+1,k=P+1,q=0,H=0,ne=new N;for(let ue=0;ue<k;ue++){let fe=ue*E-L;for(let Te=0;Te<O;Te++){let De=Te*S-D;ne[x]=De*M,ne[m]=fe*_,ne[p]=U,c.push(ne.x,ne.y,ne.z),ne[x]=0,ne[m]=0,ne[p]=w>0?1:-1,u.push(ne.x,ne.y,ne.z),d.push(Te/C),d.push(1-ue/P),q+=1}}for(let ue=0;ue<P;ue++)for(let fe=0;fe<C;fe++){let Te=f+fe+O*ue,De=f+fe+O*(ue+1),X=f+(fe+1)+O*(ue+1),re=f+(fe+1)+O*ue;l.push(Te,De,re),l.push(De,X,re),H+=6}a.addGroup(h,H,y),h+=H,f+=q}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};function vi(n){let e={};for(let t in n){e[t]={};for(let r in n[t]){let i=n[t][r];i&&(i.isColor||i.isMatrix3||i.isMatrix4||i.isVector2||i.isVector3||i.isVector4||i.isTexture||i.isQuaternion)?i.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][r]=null):e[t][r]=i.clone():Array.isArray(i)?e[t][r]=i.slice():e[t][r]=i}}return e}function Ht(n){let e={};for(let t=0;t<n.length;t++){let r=vi(n[t]);for(let i in r)e[i]=r[i]}return e}function Am(n){let e=[];for(let t=0;t<n.length;t++)e.push(n[t].clone());return e}function ku(n){let e=n.getRenderTarget();return e===null?n.outputColorSpace:e.isXRRenderTarget===!0?e.texture.colorSpace:et.workingColorSpace}var Oh={clone:vi,merge:Ht},Tm=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,Em=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,In=class extends Nr{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=Tm,this.fragmentShader=Em,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=vi(e.uniforms),this.uniformsGroups=Am(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let i in this.uniforms){let o=this.uniforms[i].value;o&&o.isTexture?t.uniforms[i]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[i]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[i]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[i]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[i]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[i]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[i]={type:"m4",value:o.toArray()}:t.uniforms[i]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let r={};for(let i in this.extensions)this.extensions[i]===!0&&(r[i]=!0);return Object.keys(r).length>0&&(t.extensions=r),t}},fi=class extends Pt{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new at,this.projectionMatrix=new at,this.projectionMatrixInverse=new at,this.coordinateSystem=Hn}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(e,t){super.updateWorldMatrix(e,t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}},Ir=new N,Nd=new de,Bd=new de,Qt=class extends fi{constructor(e=50,t=1,r=.1,i=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=r,this.far=i,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=ba*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(Bc*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return ba*2*Math.atan(Math.tan(Bc*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(e,t,r){Ir.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),t.set(Ir.x,Ir.y).multiplyScalar(-e/Ir.z),Ir.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),r.set(Ir.x,Ir.y).multiplyScalar(-e/Ir.z)}getViewSize(e,t){return this.getViewBounds(e,Nd,Bd),t.subVectors(Bd,Nd)}setViewOffset(e,t,r,i,s,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=r,this.view.offsetY=i,this.view.width=s,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(Bc*.5*this.fov)/this.zoom,r=2*t,i=this.aspect*r,s=-.5*i,o=this.view;if(this.view!==null&&this.view.enabled){let l=o.fullWidth,c=o.fullHeight;s+=o.offsetX*i/l,t-=o.offsetY*r/c,i*=o.width/l,r*=o.height/c}let a=this.filmOffset;a!==0&&(s+=e*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(s,s+i,t,t-r,e,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},Ki=-90,ji=1,Ca=class extends Pt{constructor(e,t,r){super(),this.type="CubeCamera",this.renderTarget=r,this.coordinateSystem=null,this.activeMipmapLevel=0;let i=new Qt(Ki,ji,e,t);i.layers=this.layers,this.add(i);let s=new Qt(Ki,ji,e,t);s.layers=this.layers,this.add(s);let o=new Qt(Ki,ji,e,t);o.layers=this.layers,this.add(o);let a=new Qt(Ki,ji,e,t);a.layers=this.layers,this.add(a);let l=new Qt(Ki,ji,e,t);l.layers=this.layers,this.add(l);let c=new Qt(Ki,ji,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[r,i,s,o,a,l]=t;for(let c of t)this.remove(c);if(e===Hn)r.up.set(0,1,0),r.lookAt(1,0,0),i.up.set(0,1,0),i.lookAt(-1,0,0),s.up.set(0,0,-1),s.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(e===qs)r.up.set(0,-1,0),r.lookAt(-1,0,0),i.up.set(0,-1,0),i.lookAt(1,0,0),s.up.set(0,0,1),s.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let c of t)this.add(c),c.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:r,activeMipmapLevel:i}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[s,o,a,l,c,u]=this.children,d=e.getRenderTarget(),f=e.getActiveCubeFace(),h=e.getActiveMipmapLevel(),g=e.xr.enabled;e.xr.enabled=!1;let x=r.texture.generateMipmaps;r.texture.generateMipmaps=!1,e.setRenderTarget(r,0,i),e.render(t,s),e.setRenderTarget(r,1,i),e.render(t,o),e.setRenderTarget(r,2,i),e.render(t,a),e.setRenderTarget(r,3,i),e.render(t,l),e.setRenderTarget(r,4,i),e.render(t,c),r.texture.generateMipmaps=x,e.setRenderTarget(r,5,i),e.render(t,u),e.setRenderTarget(d,f,h),e.xr.enabled=g,r.texture.needsPMREMUpdate=!0}},js=class extends tn{constructor(e,t,r,i,s,o,a,l,c,u){e=e!==void 0?e:[],t=t!==void 0?t:gi,super(e,t,r,i,s,o,a,l,c,u),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}},Ra=class extends Vn{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let r={width:e,height:e,depth:1},i=[r,r,r,r,r,r];this.texture=new js(i,t.mapping,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.format,t.type,t.anisotropy,t.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.generateMipmaps=t.generateMipmaps!==void 0?t.generateMipmaps:!1,this.texture.minFilter=t.minFilter!==void 0?t.minFilter:Rn}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let r={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},i=new fr(5,5,5),s=new In({name:"CubemapFromEquirect",uniforms:vi(r.uniforms),vertexShader:r.vertexShader,fragmentShader:r.fragmentShader,side:Xt,blending:hr});s.uniforms.tEquirect.value=t;let o=new zt(i,s),a=t.minFilter;return t.minFilter===kr&&(t.minFilter=Rn),new Ca(1,10,this).update(e,o),t.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(e,t,r,i){let s=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,r,i);e.setRenderTarget(s)}};var rs=class extends Pt{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new Pn,this.environmentIntensity=1,this.environmentRotation=new Pn,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,this.backgroundRotation.copy(e.backgroundRotation),this.environmentIntensity=e.environmentIntensity,this.environmentRotation.copy(e.environmentRotation),e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(t.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(t.object.backgroundIntensity=this.backgroundIntensity),t.object.backgroundRotation=this.backgroundRotation.toArray(),this.environmentIntensity!==1&&(t.object.environmentIntensity=this.environmentIntensity),t.object.environmentRotation=this.environmentRotation.toArray(),t}};var Pa=class extends tn{constructor(e=null,t=1,r=1,i,s,o,a,l,c=en,u=en,d,f){super(null,o,a,l,c,u,i,s,d,f),this.isDataTexture=!0,this.image={data:e,width:t,height:r},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var is=class extends kt{constructor(e,t,r,i=1){super(e,t,r),this.isInstancedBufferAttribute=!0,this.meshPerAttribute=i}copy(e){return super.copy(e),this.meshPerAttribute=e.meshPerAttribute,this}toJSON(){let e=super.toJSON();return e.meshPerAttribute=this.meshPerAttribute,e.isInstancedBufferAttribute=!0,e}},Qi=new at,Od=new at,fa=[],kd=new gn,Cm=new at,ks=new zt,zs=new Fr,di=class extends zt{constructor(e,t,r){super(e,t),this.isInstancedMesh=!0,this.instanceMatrix=new is(new Float32Array(r*16),16),this.instanceColor=null,this.morphTexture=null,this.count=r,this.boundingBox=null,this.boundingSphere=null;for(let i=0;i<r;i++)this.setMatrixAt(i,Cm)}computeBoundingBox(){let e=this.geometry,t=this.count;this.boundingBox===null&&(this.boundingBox=new gn),e.boundingBox===null&&e.computeBoundingBox(),this.boundingBox.makeEmpty();for(let r=0;r<t;r++)this.getMatrixAt(r,Qi),kd.copy(e.boundingBox).applyMatrix4(Qi),this.boundingBox.union(kd)}computeBoundingSphere(){let e=this.geometry,t=this.count;this.boundingSphere===null&&(this.boundingSphere=new Fr),e.boundingSphere===null&&e.computeBoundingSphere(),this.boundingSphere.makeEmpty();for(let r=0;r<t;r++)this.getMatrixAt(r,Qi),zs.copy(e.boundingSphere).applyMatrix4(Qi),this.boundingSphere.union(zs)}copy(e,t){return super.copy(e,t),this.instanceMatrix.copy(e.instanceMatrix),e.morphTexture!==null&&(this.morphTexture=e.morphTexture.clone()),e.instanceColor!==null&&(this.instanceColor=e.instanceColor.clone()),this.count=e.count,e.boundingBox!==null&&(this.boundingBox=e.boundingBox.clone()),e.boundingSphere!==null&&(this.boundingSphere=e.boundingSphere.clone()),this}getColorAt(e,t){t.fromArray(this.instanceColor.array,e*3)}getMatrixAt(e,t){t.fromArray(this.instanceMatrix.array,e*16)}getMorphAt(e,t){let r=t.morphTargetInfluences,i=this.morphTexture.source.data.data,s=r.length+1,o=e*s+1;for(let a=0;a<r.length;a++)r[a]=i[o+a]}raycast(e,t){let r=this.matrixWorld,i=this.count;if(ks.geometry=this.geometry,ks.material=this.material,ks.material!==void 0&&(this.boundingSphere===null&&this.computeBoundingSphere(),zs.copy(this.boundingSphere),zs.applyMatrix4(r),e.ray.intersectsSphere(zs)!==!1))for(let s=0;s<i;s++){this.getMatrixAt(s,Qi),Od.multiplyMatrices(r,Qi),ks.matrixWorld=Od,ks.raycast(e,fa);for(let o=0,a=fa.length;o<a;o++){let l=fa[o];l.instanceId=s,l.object=this,t.push(l)}fa.length=0}}setColorAt(e,t){this.instanceColor===null&&(this.instanceColor=new is(new Float32Array(this.instanceMatrix.count*3).fill(1),3)),t.toArray(this.instanceColor.array,e*3)}setMatrixAt(e,t){t.toArray(this.instanceMatrix.array,e*16)}setMorphAt(e,t){let r=t.morphTargetInfluences,i=r.length+1;this.morphTexture===null&&(this.morphTexture=new Pa(new Float32Array(i*this.count),i,this.count,ul,Ln));let s=this.morphTexture.source.data.data,o=0;for(let c=0;c<r.length;c++)o+=r[c];let a=this.geometry.morphTargetsRelative?1:1-o,l=i*e;s[l]=a,s.set(r,l+1)}updateMorphTargets(){}dispose(){return this.dispatchEvent({type:"dispose"}),this.morphTexture!==null&&(this.morphTexture.dispose(),this.morphTexture=null),this}},iu=new N,Rm=new N,Pm=new Ge,zn=class{constructor(e=new N(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,r,i){return this.normal.set(e,t,r),this.constant=i,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,r){let i=iu.subVectors(r,t).cross(Rm.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(i,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t){let r=e.delta(iu),i=this.normal.dot(r);if(i===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let s=-(e.start.dot(this.normal)+this.constant)/i;return s<0||s>1?null:t.copy(e.start).addScaledVector(r,s)}intersectsLine(e){let t=this.distanceToPoint(e.start),r=this.distanceToPoint(e.end);return t<0&&r>0||r<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let r=t||Pm.getNormalMatrix(e),i=this.coplanarPoint(iu).applyMatrix4(e),s=this.normal.applyMatrix3(r).normalize();return this.constant=-i.dot(s),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}},ri=new Fr,da=new N,ss=class{constructor(e=new zn,t=new zn,r=new zn,i=new zn,s=new zn,o=new zn){this.planes=[e,t,r,i,s,o]}set(e,t,r,i,s,o){let a=this.planes;return a[0].copy(e),a[1].copy(t),a[2].copy(r),a[3].copy(i),a[4].copy(s),a[5].copy(o),this}copy(e){let t=this.planes;for(let r=0;r<6;r++)t[r].copy(e.planes[r]);return this}setFromProjectionMatrix(e,t=Hn){let r=this.planes,i=e.elements,s=i[0],o=i[1],a=i[2],l=i[3],c=i[4],u=i[5],d=i[6],f=i[7],h=i[8],g=i[9],x=i[10],m=i[11],p=i[12],M=i[13],_=i[14],v=i[15];if(r[0].setComponents(l-s,f-c,m-h,v-p).normalize(),r[1].setComponents(l+s,f+c,m+h,v+p).normalize(),r[2].setComponents(l+o,f+u,m+g,v+M).normalize(),r[3].setComponents(l-o,f-u,m-g,v-M).normalize(),r[4].setComponents(l-a,f-d,m-x,v-_).normalize(),t===Hn)r[5].setComponents(l+a,f+d,m+x,v+_).normalize();else if(t===qs)r[5].setComponents(a,d,x,_).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),ri.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),ri.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(ri)}intersectsSprite(e){return ri.center.set(0,0,0),ri.radius=.7071067811865476,ri.applyMatrix4(e.matrixWorld),this.intersectsSphere(ri)}intersectsSphere(e){let t=this.planes,r=e.center,i=-e.radius;for(let s=0;s<6;s++)if(t[s].distanceToPoint(r)<i)return!1;return!0}intersectsBox(e){let t=this.planes;for(let r=0;r<6;r++){let i=t[r];if(da.x=i.normal.x>0?e.max.x:e.min.x,da.y=i.normal.y>0?e.max.y:e.min.y,da.z=i.normal.z>0?e.max.z:e.min.z,i.distanceToPoint(da)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let r=0;r<6;r++)if(t[r].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}};var dr=class extends Pt{constructor(){super(),this.isGroup=!0,this.type="Group"}};var Qs=class extends tn{constructor(e,t,r,i,s,o,a,l,c,u=si){if(u!==si&&u!==li)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");r===void 0&&u===si&&(r=zr),r===void 0&&u===li&&(r=_i),super(null,i,s,o,a,l,u,r,c),this.isDepthTexture=!0,this.image={width:e,height:t},this.magFilter=a!==void 0?a:en,this.minFilter=l!==void 0?l:en,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return this.compareFunction!==null&&(t.compareFunction=this.compareFunction),t}},cn=class{constructor(){this.type="Curve",this.arcLengthDivisions=200}getPoint(){return console.warn("THREE.Curve: .getPoint() not implemented."),null}getPointAt(e,t){let r=this.getUtoTmapping(e);return this.getPoint(r,t)}getPoints(e=5){let t=[];for(let r=0;r<=e;r++)t.push(this.getPoint(r/e));return t}getSpacedPoints(e=5){let t=[];for(let r=0;r<=e;r++)t.push(this.getPointAt(r/e));return t}getLength(){let e=this.getLengths();return e[e.length-1]}getLengths(e=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===e+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let t=[],r,i=this.getPoint(0),s=0;t.push(0);for(let o=1;o<=e;o++)r=this.getPoint(o/e),s+=r.distanceTo(i),t.push(s),i=r;return this.cacheArcLengths=t,t}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(e,t){let r=this.getLengths(),i=0,s=r.length,o;t?o=t:o=e*r[s-1];let a=0,l=s-1,c;for(;a<=l;)if(i=Math.floor(a+(l-a)/2),c=r[i]-o,c<0)a=i+1;else if(c>0)l=i-1;else{l=i;break}if(i=l,r[i]===o)return i/(s-1);let u=r[i],f=r[i+1]-u,h=(o-u)/f;return(i+h)/(s-1)}getTangent(e,t){let i=e-1e-4,s=e+1e-4;i<0&&(i=0),s>1&&(s=1);let o=this.getPoint(i),a=this.getPoint(s),l=t||(o.isVector2?new de:new N);return l.copy(a).sub(o).normalize(),l}getTangentAt(e,t){let r=this.getUtoTmapping(e);return this.getTangent(r,t)}computeFrenetFrames(e,t){let r=new N,i=[],s=[],o=[],a=new N,l=new at;for(let h=0;h<=e;h++){let g=h/e;i[h]=this.getTangentAt(g,new N)}s[0]=new N,o[0]=new N;let c=Number.MAX_VALUE,u=Math.abs(i[0].x),d=Math.abs(i[0].y),f=Math.abs(i[0].z);u<=c&&(c=u,r.set(1,0,0)),d<=c&&(c=d,r.set(0,1,0)),f<=c&&r.set(0,0,1),a.crossVectors(i[0],r).normalize(),s[0].crossVectors(i[0],a),o[0].crossVectors(i[0],s[0]);for(let h=1;h<=e;h++){if(s[h]=s[h-1].clone(),o[h]=o[h-1].clone(),a.crossVectors(i[h-1],i[h]),a.length()>Number.EPSILON){a.normalize();let g=Math.acos(Ze(i[h-1].dot(i[h]),-1,1));s[h].applyMatrix4(l.makeRotationAxis(a,g))}o[h].crossVectors(i[h],s[h])}if(t===!0){let h=Math.acos(Ze(s[0].dot(s[e]),-1,1));h/=e,i[0].dot(a.crossVectors(s[0],s[e]))>0&&(h=-h);for(let g=1;g<=e;g++)s[g].applyMatrix4(l.makeRotationAxis(i[g],h*g)),o[g].crossVectors(i[g],s[g])}return{tangents:i,normals:s,binormals:o}}clone(){return new this.constructor().copy(this)}copy(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}toJSON(){let e={metadata:{version:4.6,type:"Curve",generator:"Curve.toJSON"}};return e.arcLengthDivisions=this.arcLengthDivisions,e.type=this.type,e}fromJSON(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}},os=class extends cn{constructor(e=0,t=0,r=1,i=1,s=0,o=Math.PI*2,a=!1,l=0){super(),this.isEllipseCurve=!0,this.type="EllipseCurve",this.aX=e,this.aY=t,this.xRadius=r,this.yRadius=i,this.aStartAngle=s,this.aEndAngle=o,this.aClockwise=a,this.aRotation=l}getPoint(e,t=new de){let r=t,i=Math.PI*2,s=this.aEndAngle-this.aStartAngle,o=Math.abs(s)<Number.EPSILON;for(;s<0;)s+=i;for(;s>i;)s-=i;s<Number.EPSILON&&(o?s=0:s=i),this.aClockwise===!0&&!o&&(s===i?s=-i:s=s-i);let a=this.aStartAngle+e*s,l=this.aX+this.xRadius*Math.cos(a),c=this.aY+this.yRadius*Math.sin(a);if(this.aRotation!==0){let u=Math.cos(this.aRotation),d=Math.sin(this.aRotation),f=l-this.aX,h=c-this.aY;l=f*u-h*d+this.aX,c=f*d+h*u+this.aY}return r.set(l,c)}copy(e){return super.copy(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}toJSON(){let e=super.toJSON();return e.aX=this.aX,e.aY=this.aY,e.xRadius=this.xRadius,e.yRadius=this.yRadius,e.aStartAngle=this.aStartAngle,e.aEndAngle=this.aEndAngle,e.aClockwise=this.aClockwise,e.aRotation=this.aRotation,e}fromJSON(e){return super.fromJSON(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}},Ia=class extends os{constructor(e,t,r,i,s,o){super(e,t,r,r,i,s,o),this.isArcCurve=!0,this.type="ArcCurve"}};function zu(){let n=0,e=0,t=0,r=0;function i(s,o,a,l){n=s,e=a,t=-3*s+3*o-2*a-l,r=2*s-2*o+a+l}return{initCatmullRom:function(s,o,a,l,c){i(o,a,c*(a-s),c*(l-o))},initNonuniformCatmullRom:function(s,o,a,l,c,u,d){let f=(o-s)/c-(a-s)/(c+u)+(a-o)/u,h=(a-o)/u-(l-o)/(u+d)+(l-a)/d;f*=u,h*=u,i(o,a,f,h)},calc:function(s){let o=s*s,a=o*s;return n+e*s+t*o+r*a}}}var ha=new N,su=new zu,ou=new zu,au=new zu,La=class extends cn{constructor(e=[],t=!1,r="centripetal",i=.5){super(),this.isCatmullRomCurve3=!0,this.type="CatmullRomCurve3",this.points=e,this.closed=t,this.curveType=r,this.tension=i}getPoint(e,t=new N){let r=t,i=this.points,s=i.length,o=(s-(this.closed?0:1))*e,a=Math.floor(o),l=o-a;this.closed?a+=a>0?0:(Math.floor(Math.abs(a)/s)+1)*s:l===0&&a===s-1&&(a=s-2,l=1);let c,u;this.closed||a>0?c=i[(a-1)%s]:(ha.subVectors(i[0],i[1]).add(i[0]),c=ha);let d=i[a%s],f=i[(a+1)%s];if(this.closed||a+2<s?u=i[(a+2)%s]:(ha.subVectors(i[s-1],i[s-2]).add(i[s-1]),u=ha),this.curveType==="centripetal"||this.curveType==="chordal"){let h=this.curveType==="chordal"?.5:.25,g=Math.pow(c.distanceToSquared(d),h),x=Math.pow(d.distanceToSquared(f),h),m=Math.pow(f.distanceToSquared(u),h);x<1e-4&&(x=1),g<1e-4&&(g=x),m<1e-4&&(m=x),su.initNonuniformCatmullRom(c.x,d.x,f.x,u.x,g,x,m),ou.initNonuniformCatmullRom(c.y,d.y,f.y,u.y,g,x,m),au.initNonuniformCatmullRom(c.z,d.z,f.z,u.z,g,x,m)}else this.curveType==="catmullrom"&&(su.initCatmullRom(c.x,d.x,f.x,u.x,this.tension),ou.initCatmullRom(c.y,d.y,f.y,u.y,this.tension),au.initCatmullRom(c.z,d.z,f.z,u.z,this.tension));return r.set(su.calc(l),ou.calc(l),au.calc(l)),r}copy(e){super.copy(e),this.points=[];for(let t=0,r=e.points.length;t<r;t++){let i=e.points[t];this.points.push(i.clone())}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,r=this.points.length;t<r;t++){let i=this.points[t];e.points.push(i.toArray())}return e.closed=this.closed,e.curveType=this.curveType,e.tension=this.tension,e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,r=e.points.length;t<r;t++){let i=e.points[t];this.points.push(new N().fromArray(i))}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}};function zd(n,e,t,r,i){let s=(r-e)*.5,o=(i-t)*.5,a=n*n,l=n*a;return(2*t-2*r+s+o)*l+(-3*t+3*r-2*s-o)*a+s*n+t}function Im(n,e){let t=1-n;return t*t*e}function Lm(n,e){return 2*(1-n)*n*e}function Dm(n,e){return n*n*e}function Hs(n,e,t,r){return Im(n,e)+Lm(n,t)+Dm(n,r)}function Um(n,e){let t=1-n;return t*t*t*e}function Fm(n,e){let t=1-n;return 3*t*t*n*e}function Nm(n,e){return 3*(1-n)*n*n*e}function Bm(n,e){return n*n*n*e}function Vs(n,e,t,r,i){return Um(n,e)+Fm(n,t)+Nm(n,r)+Bm(n,i)}var eo=class extends cn{constructor(e=new de,t=new de,r=new de,i=new de){super(),this.isCubicBezierCurve=!0,this.type="CubicBezierCurve",this.v0=e,this.v1=t,this.v2=r,this.v3=i}getPoint(e,t=new de){let r=t,i=this.v0,s=this.v1,o=this.v2,a=this.v3;return r.set(Vs(e,i.x,s.x,o.x,a.x),Vs(e,i.y,s.y,o.y,a.y)),r}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},Da=class extends cn{constructor(e=new N,t=new N,r=new N,i=new N){super(),this.isCubicBezierCurve3=!0,this.type="CubicBezierCurve3",this.v0=e,this.v1=t,this.v2=r,this.v3=i}getPoint(e,t=new N){let r=t,i=this.v0,s=this.v1,o=this.v2,a=this.v3;return r.set(Vs(e,i.x,s.x,o.x,a.x),Vs(e,i.y,s.y,o.y,a.y),Vs(e,i.z,s.z,o.z,a.z)),r}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},to=class extends cn{constructor(e=new de,t=new de){super(),this.isLineCurve=!0,this.type="LineCurve",this.v1=e,this.v2=t}getPoint(e,t=new de){let r=t;return e===1?r.copy(this.v2):(r.copy(this.v2).sub(this.v1),r.multiplyScalar(e).add(this.v1)),r}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new de){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Ua=class extends cn{constructor(e=new N,t=new N){super(),this.isLineCurve3=!0,this.type="LineCurve3",this.v1=e,this.v2=t}getPoint(e,t=new N){let r=t;return e===1?r.copy(this.v2):(r.copy(this.v2).sub(this.v1),r.multiplyScalar(e).add(this.v1)),r}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new N){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},no=class extends cn{constructor(e=new de,t=new de,r=new de){super(),this.isQuadraticBezierCurve=!0,this.type="QuadraticBezierCurve",this.v0=e,this.v1=t,this.v2=r}getPoint(e,t=new de){let r=t,i=this.v0,s=this.v1,o=this.v2;return r.set(Hs(e,i.x,s.x,o.x),Hs(e,i.y,s.y,o.y)),r}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Fa=class extends cn{constructor(e=new N,t=new N,r=new N){super(),this.isQuadraticBezierCurve3=!0,this.type="QuadraticBezierCurve3",this.v0=e,this.v1=t,this.v2=r}getPoint(e,t=new N){let r=t,i=this.v0,s=this.v1,o=this.v2;return r.set(Hs(e,i.x,s.x,o.x),Hs(e,i.y,s.y,o.y),Hs(e,i.z,s.z,o.z)),r}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},ro=class extends cn{constructor(e=[]){super(),this.isSplineCurve=!0,this.type="SplineCurve",this.points=e}getPoint(e,t=new de){let r=t,i=this.points,s=(i.length-1)*e,o=Math.floor(s),a=s-o,l=i[o===0?o:o-1],c=i[o],u=i[o>i.length-2?i.length-1:o+1],d=i[o>i.length-3?i.length-1:o+2];return r.set(zd(a,l.x,c.x,u.x,d.x),zd(a,l.y,c.y,u.y,d.y)),r}copy(e){super.copy(e),this.points=[];for(let t=0,r=e.points.length;t<r;t++){let i=e.points[t];this.points.push(i.clone())}return this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,r=this.points.length;t<r;t++){let i=this.points[t];e.points.push(i.toArray())}return e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,r=e.points.length;t<r;t++){let i=e.points[t];this.points.push(new de().fromArray(i))}return this}},pu=Object.freeze({__proto__:null,ArcCurve:Ia,CatmullRomCurve3:La,CubicBezierCurve:eo,CubicBezierCurve3:Da,EllipseCurve:os,LineCurve:to,LineCurve3:Ua,QuadraticBezierCurve:no,QuadraticBezierCurve3:Fa,SplineCurve:ro}),Na=class extends cn{constructor(){super(),this.type="CurvePath",this.curves=[],this.autoClose=!1}add(e){this.curves.push(e)}closePath(){let e=this.curves[0].getPoint(0),t=this.curves[this.curves.length-1].getPoint(1);if(!e.equals(t)){let r=e.isVector2===!0?"LineCurve":"LineCurve3";this.curves.push(new pu[r](t,e))}return this}getPoint(e,t){let r=e*this.getLength(),i=this.getCurveLengths(),s=0;for(;s<i.length;){if(i[s]>=r){let o=i[s]-r,a=this.curves[s],l=a.getLength(),c=l===0?0:1-o/l;return a.getPointAt(c,t)}s++}return null}getLength(){let e=this.getCurveLengths();return e[e.length-1]}updateArcLengths(){this.needsUpdate=!0,this.cacheLengths=null,this.getCurveLengths()}getCurveLengths(){if(this.cacheLengths&&this.cacheLengths.length===this.curves.length)return this.cacheLengths;let e=[],t=0;for(let r=0,i=this.curves.length;r<i;r++)t+=this.curves[r].getLength(),e.push(t);return this.cacheLengths=e,e}getSpacedPoints(e=40){let t=[];for(let r=0;r<=e;r++)t.push(this.getPoint(r/e));return this.autoClose&&t.push(t[0]),t}getPoints(e=12){let t=[],r;for(let i=0,s=this.curves;i<s.length;i++){let o=s[i],a=o.isEllipseCurve?e*2:o.isLineCurve||o.isLineCurve3?1:o.isSplineCurve?e*o.points.length:e,l=o.getPoints(a);for(let c=0;c<l.length;c++){let u=l[c];r&&r.equals(u)||(t.push(u),r=u)}}return this.autoClose&&t.length>1&&!t[t.length-1].equals(t[0])&&t.push(t[0]),t}copy(e){super.copy(e),this.curves=[];for(let t=0,r=e.curves.length;t<r;t++){let i=e.curves[t];this.curves.push(i.clone())}return this.autoClose=e.autoClose,this}toJSON(){let e=super.toJSON();e.autoClose=this.autoClose,e.curves=[];for(let t=0,r=this.curves.length;t<r;t++){let i=this.curves[t];e.curves.push(i.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.autoClose=e.autoClose,this.curves=[];for(let t=0,r=e.curves.length;t<r;t++){let i=e.curves[t];this.curves.push(new pu[i.type]().fromJSON(i))}return this}},io=class extends Na{constructor(e){super(),this.type="Path",this.currentPoint=new de,e&&this.setFromPoints(e)}setFromPoints(e){this.moveTo(e[0].x,e[0].y);for(let t=1,r=e.length;t<r;t++)this.lineTo(e[t].x,e[t].y);return this}moveTo(e,t){return this.currentPoint.set(e,t),this}lineTo(e,t){let r=new to(this.currentPoint.clone(),new de(e,t));return this.curves.push(r),this.currentPoint.set(e,t),this}quadraticCurveTo(e,t,r,i){let s=new no(this.currentPoint.clone(),new de(e,t),new de(r,i));return this.curves.push(s),this.currentPoint.set(r,i),this}bezierCurveTo(e,t,r,i,s,o){let a=new eo(this.currentPoint.clone(),new de(e,t),new de(r,i),new de(s,o));return this.curves.push(a),this.currentPoint.set(s,o),this}splineThru(e){let t=[this.currentPoint.clone()].concat(e),r=new ro(t);return this.curves.push(r),this.currentPoint.copy(e[e.length-1]),this}arc(e,t,r,i,s,o){let a=this.currentPoint.x,l=this.currentPoint.y;return this.absarc(e+a,t+l,r,i,s,o),this}absarc(e,t,r,i,s,o){return this.absellipse(e,t,r,r,i,s,o),this}ellipse(e,t,r,i,s,o,a,l){let c=this.currentPoint.x,u=this.currentPoint.y;return this.absellipse(e+c,t+u,r,i,s,o,a,l),this}absellipse(e,t,r,i,s,o,a,l){let c=new os(e,t,r,i,s,o,a,l);if(this.curves.length>0){let d=c.getPoint(0);d.equals(this.currentPoint)||this.lineTo(d.x,d.y)}this.curves.push(c);let u=c.getPoint(1);return this.currentPoint.copy(u),this}copy(e){return super.copy(e),this.currentPoint.copy(e.currentPoint),this}toJSON(){let e=super.toJSON();return e.currentPoint=this.currentPoint.toArray(),e}fromJSON(e){return super.fromJSON(e),this.currentPoint.fromArray(e.currentPoint),this}};var so=class n extends nn{constructor(e=1,t=32,r=0,i=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:e,segments:t,thetaStart:r,thetaLength:i},t=Math.max(3,t);let s=[],o=[],a=[],l=[],c=new N,u=new de;o.push(0,0,0),a.push(0,0,1),l.push(.5,.5);for(let d=0,f=3;d<=t;d++,f+=3){let h=r+d/t*i;c.x=e*Math.cos(h),c.y=e*Math.sin(h),o.push(c.x,c.y,c.z),a.push(0,0,1),u.x=(o[f]/e+1)/2,u.y=(o[f+1]/e+1)/2,l.push(u.x,u.y)}for(let d=1;d<=t;d++)s.push(d,d+1,0);this.setIndex(s),this.setAttribute("position",new _t(o,3)),this.setAttribute("normal",new _t(a,3)),this.setAttribute("uv",new _t(l,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.segments,e.thetaStart,e.thetaLength)}},as=class n extends nn{constructor(e=1,t=1,r=1,i=32,s=1,o=!1,a=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:r,radialSegments:i,heightSegments:s,openEnded:o,thetaStart:a,thetaLength:l};let c=this;i=Math.floor(i),s=Math.floor(s);let u=[],d=[],f=[],h=[],g=0,x=[],m=r/2,p=0;M(),o===!1&&(e>0&&_(!0),t>0&&_(!1)),this.setIndex(u),this.setAttribute("position",new _t(d,3)),this.setAttribute("normal",new _t(f,3)),this.setAttribute("uv",new _t(h,2));function M(){let v=new N,T=new N,w=0,C=(t-e)/r;for(let P=0;P<=s;P++){let y=[],S=P/s,E=S*(t-e)+e;for(let D=0;D<=i;D++){let L=D/i,U=L*l+a,O=Math.sin(U),k=Math.cos(U);T.x=E*O,T.y=-S*r+m,T.z=E*k,d.push(T.x,T.y,T.z),v.set(O,C,k).normalize(),f.push(v.x,v.y,v.z),h.push(L,1-S),y.push(g++)}x.push(y)}for(let P=0;P<i;P++)for(let y=0;y<s;y++){let S=x[y][P],E=x[y+1][P],D=x[y+1][P+1],L=x[y][P+1];(e>0||y!==0)&&(u.push(S,E,L),w+=3),(t>0||y!==s-1)&&(u.push(E,D,L),w+=3)}c.addGroup(p,w,0),p+=w}function _(v){let T=g,w=new de,C=new N,P=0,y=v===!0?e:t,S=v===!0?1:-1;for(let D=1;D<=i;D++)d.push(0,m*S,0),f.push(0,S,0),h.push(.5,.5),g++;let E=g;for(let D=0;D<=i;D++){let U=D/i*l+a,O=Math.cos(U),k=Math.sin(U);C.x=y*k,C.y=m*S,C.z=y*O,d.push(C.x,C.y,C.z),f.push(0,S,0),w.x=O*.5+.5,w.y=k*.5*S+.5,h.push(w.x,w.y),g++}for(let D=0;D<i;D++){let L=T+D,U=E+D;v===!0?u.push(U,U+1,L):u.push(U+1,U,L),P+=3}c.addGroup(p,P,v===!0?1:2),p+=P}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}};var Ba=class n extends nn{constructor(e=[],t=[],r=1,i=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:e,indices:t,radius:r,detail:i};let s=[],o=[];a(i),c(r),u(),this.setAttribute("position",new _t(s,3)),this.setAttribute("normal",new _t(s.slice(),3)),this.setAttribute("uv",new _t(o,2)),i===0?this.computeVertexNormals():this.normalizeNormals();function a(M){let _=new N,v=new N,T=new N;for(let w=0;w<t.length;w+=3)h(t[w+0],_),h(t[w+1],v),h(t[w+2],T),l(_,v,T,M)}function l(M,_,v,T){let w=T+1,C=[];for(let P=0;P<=w;P++){C[P]=[];let y=M.clone().lerp(v,P/w),S=_.clone().lerp(v,P/w),E=w-P;for(let D=0;D<=E;D++)D===0&&P===w?C[P][D]=y:C[P][D]=y.clone().lerp(S,D/E)}for(let P=0;P<w;P++)for(let y=0;y<2*(w-P)-1;y++){let S=Math.floor(y/2);y%2===0?(f(C[P][S+1]),f(C[P+1][S]),f(C[P][S])):(f(C[P][S+1]),f(C[P+1][S+1]),f(C[P+1][S]))}}function c(M){let _=new N;for(let v=0;v<s.length;v+=3)_.x=s[v+0],_.y=s[v+1],_.z=s[v+2],_.normalize().multiplyScalar(M),s[v+0]=_.x,s[v+1]=_.y,s[v+2]=_.z}function u(){let M=new N;for(let _=0;_<s.length;_+=3){M.x=s[_+0],M.y=s[_+1],M.z=s[_+2];let v=m(M)/2/Math.PI+.5,T=p(M)/Math.PI+.5;o.push(v,1-T)}g(),d()}function d(){for(let M=0;M<o.length;M+=6){let _=o[M+0],v=o[M+2],T=o[M+4],w=Math.max(_,v,T),C=Math.min(_,v,T);w>.9&&C<.1&&(_<.2&&(o[M+0]+=1),v<.2&&(o[M+2]+=1),T<.2&&(o[M+4]+=1))}}function f(M){s.push(M.x,M.y,M.z)}function h(M,_){let v=M*3;_.x=e[v+0],_.y=e[v+1],_.z=e[v+2]}function g(){let M=new N,_=new N,v=new N,T=new N,w=new de,C=new de,P=new de;for(let y=0,S=0;y<s.length;y+=9,S+=6){M.set(s[y+0],s[y+1],s[y+2]),_.set(s[y+3],s[y+4],s[y+5]),v.set(s[y+6],s[y+7],s[y+8]),w.set(o[S+0],o[S+1]),C.set(o[S+2],o[S+3]),P.set(o[S+4],o[S+5]),T.copy(M).add(_).add(v).divideScalar(3);let E=m(T);x(w,S+0,M,E),x(C,S+2,_,E),x(P,S+4,v,E)}}function x(M,_,v,T){T<0&&M.x===1&&(o[_]=M.x-1),v.x===0&&v.z===0&&(o[_]=T/2/Math.PI+.5)}function m(M){return Math.atan2(M.z,-M.x)}function p(M){return Math.atan2(-M.y,Math.sqrt(M.x*M.x+M.z*M.z))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.vertices,e.indices,e.radius,e.details)}};var ls=class extends io{constructor(e){super(e),this.uuid=ds(),this.type="Shape",this.holes=[]}getPointsHoles(e){let t=[];for(let r=0,i=this.holes.length;r<i;r++)t[r]=this.holes[r].getPoints(e);return t}extractPoints(e){return{shape:this.getPoints(e),holes:this.getPointsHoles(e)}}copy(e){super.copy(e),this.holes=[];for(let t=0,r=e.holes.length;t<r;t++){let i=e.holes[t];this.holes.push(i.clone())}return this}toJSON(){let e=super.toJSON();e.uuid=this.uuid,e.holes=[];for(let t=0,r=this.holes.length;t<r;t++){let i=this.holes[t];e.holes.push(i.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.uuid=e.uuid,this.holes=[];for(let t=0,r=e.holes.length;t<r;t++){let i=e.holes[t];this.holes.push(new io().fromJSON(i))}return this}},Om={triangulate:function(n,e,t=2){let r=e&&e.length,i=r?e[0]*t:n.length,s=kh(n,0,i,t,!0),o=[];if(!s||s.next===s.prev)return o;let a,l,c,u,d,f,h;if(r&&(s=Gm(n,e,s,t)),n.length>80*t){a=c=n[0],l=u=n[1];for(let g=t;g<i;g+=t)d=n[g],f=n[g+1],d<a&&(a=d),f<l&&(l=f),d>c&&(c=d),f>u&&(u=f);h=Math.max(c-a,u-l),h=h!==0?32767/h:0}return oo(s,o,t,a,l,h,0),o}};function kh(n,e,t,r,i){let s,o;if(i===e0(n,e,t,r)>0)for(s=e;s<t;s+=r)o=Hd(s,n[s],n[s+1],o);else for(s=t-r;s>=e;s-=r)o=Hd(s,n[s],n[s+1],o);return o&&zl(o,o.next)&&(lo(o),o=o.next),o}function hi(n,e){if(!n)return n;e||(e=n);let t=n,r;do if(r=!1,!t.steiner&&(zl(t,t.next)||pt(t.prev,t,t.next)===0)){if(lo(t),t=e=t.prev,t===t.next)break;r=!0}else t=t.next;while(r||t!==e);return e}function oo(n,e,t,r,i,s,o){if(!n)return;!o&&s&&Zm(n,r,i,s);let a=n,l,c;for(;n.prev!==n.next;){if(l=n.prev,c=n.next,s?zm(n,r,i,s):km(n)){e.push(l.i/t|0),e.push(n.i/t|0),e.push(c.i/t|0),lo(n),n=c.next,a=c.next;continue}if(n=c,n===a){o?o===1?(n=Hm(hi(n),e,t),oo(n,e,t,r,i,s,2)):o===2&&Vm(n,e,t,r,i,s):oo(hi(n),e,t,r,i,s,1);break}}}function km(n){let e=n.prev,t=n,r=n.next;if(pt(e,t,r)>=0)return!1;let i=e.x,s=t.x,o=r.x,a=e.y,l=t.y,c=r.y,u=i<s?i<o?i:o:s<o?s:o,d=a<l?a<c?a:c:l<c?l:c,f=i>s?i>o?i:o:s>o?s:o,h=a>l?a>c?a:c:l>c?l:c,g=r.next;for(;g!==e;){if(g.x>=u&&g.x<=f&&g.y>=d&&g.y<=h&&es(i,a,s,l,o,c,g.x,g.y)&&pt(g.prev,g,g.next)>=0)return!1;g=g.next}return!0}function zm(n,e,t,r){let i=n.prev,s=n,o=n.next;if(pt(i,s,o)>=0)return!1;let a=i.x,l=s.x,c=o.x,u=i.y,d=s.y,f=o.y,h=a<l?a<c?a:c:l<c?l:c,g=u<d?u<f?u:f:d<f?d:f,x=a>l?a>c?a:c:l>c?l:c,m=u>d?u>f?u:f:d>f?d:f,p=mu(h,g,e,t,r),M=mu(x,m,e,t,r),_=n.prevZ,v=n.nextZ;for(;_&&_.z>=p&&v&&v.z<=M;){if(_.x>=h&&_.x<=x&&_.y>=g&&_.y<=m&&_!==i&&_!==o&&es(a,u,l,d,c,f,_.x,_.y)&&pt(_.prev,_,_.next)>=0||(_=_.prevZ,v.x>=h&&v.x<=x&&v.y>=g&&v.y<=m&&v!==i&&v!==o&&es(a,u,l,d,c,f,v.x,v.y)&&pt(v.prev,v,v.next)>=0))return!1;v=v.nextZ}for(;_&&_.z>=p;){if(_.x>=h&&_.x<=x&&_.y>=g&&_.y<=m&&_!==i&&_!==o&&es(a,u,l,d,c,f,_.x,_.y)&&pt(_.prev,_,_.next)>=0)return!1;_=_.prevZ}for(;v&&v.z<=M;){if(v.x>=h&&v.x<=x&&v.y>=g&&v.y<=m&&v!==i&&v!==o&&es(a,u,l,d,c,f,v.x,v.y)&&pt(v.prev,v,v.next)>=0)return!1;v=v.nextZ}return!0}function Hm(n,e,t){let r=n;do{let i=r.prev,s=r.next.next;!zl(i,s)&&zh(i,r,r.next,s)&&ao(i,s)&&ao(s,i)&&(e.push(i.i/t|0),e.push(r.i/t|0),e.push(s.i/t|0),lo(r),lo(r.next),r=n=s),r=r.next}while(r!==n);return hi(r)}function Vm(n,e,t,r,i,s){let o=n;do{let a=o.next.next;for(;a!==o.prev;){if(o.i!==a.i&&Km(o,a)){let l=Hh(o,a);o=hi(o,o.next),l=hi(l,l.next),oo(o,e,t,r,i,s,0),oo(l,e,t,r,i,s,0);return}a=a.next}o=o.next}while(o!==n)}function Gm(n,e,t,r){let i=[],s,o,a,l,c;for(s=0,o=e.length;s<o;s++)a=e[s]*r,l=s<o-1?e[s+1]*r:n.length,c=kh(n,a,l,r,!1),c===c.next&&(c.steiner=!0),i.push($m(c));for(i.sort(Wm),s=0;s<i.length;s++)t=qm(i[s],t);return t}function Wm(n,e){return n.x-e.x}function qm(n,e){let t=Xm(n,e);if(!t)return e;let r=Hh(t,n);return hi(r,r.next),hi(t,t.next)}function Xm(n,e){let t=e,r=-1/0,i,s=n.x,o=n.y;do{if(o<=t.y&&o>=t.next.y&&t.next.y!==t.y){let f=t.x+(o-t.y)*(t.next.x-t.x)/(t.next.y-t.y);if(f<=s&&f>r&&(r=f,i=t.x<t.next.x?t:t.next,f===s))return i}t=t.next}while(t!==e);if(!i)return null;let a=i,l=i.x,c=i.y,u=1/0,d;t=i;do s>=t.x&&t.x>=l&&s!==t.x&&es(o<c?s:r,o,l,c,o<c?r:s,o,t.x,t.y)&&(d=Math.abs(o-t.y)/(s-t.x),ao(t,n)&&(d<u||d===u&&(t.x>i.x||t.x===i.x&&Ym(i,t)))&&(i=t,u=d)),t=t.next;while(t!==a);return i}function Ym(n,e){return pt(n.prev,n,e.prev)<0&&pt(e.next,n,n.next)<0}function Zm(n,e,t,r){let i=n;do i.z===0&&(i.z=mu(i.x,i.y,e,t,r)),i.prevZ=i.prev,i.nextZ=i.next,i=i.next;while(i!==n);i.prevZ.nextZ=null,i.prevZ=null,Jm(i)}function Jm(n){let e,t,r,i,s,o,a,l,c=1;do{for(t=n,n=null,s=null,o=0;t;){for(o++,r=t,a=0,e=0;e<c&&(a++,r=r.nextZ,!!r);e++);for(l=c;a>0||l>0&&r;)a!==0&&(l===0||!r||t.z<=r.z)?(i=t,t=t.nextZ,a--):(i=r,r=r.nextZ,l--),s?s.nextZ=i:n=i,i.prevZ=s,s=i;t=r}s.nextZ=null,c*=2}while(o>1);return n}function mu(n,e,t,r,i){return n=(n-t)*i|0,e=(e-r)*i|0,n=(n|n<<8)&16711935,n=(n|n<<4)&252645135,n=(n|n<<2)&858993459,n=(n|n<<1)&1431655765,e=(e|e<<8)&16711935,e=(e|e<<4)&252645135,e=(e|e<<2)&858993459,e=(e|e<<1)&1431655765,n|e<<1}function $m(n){let e=n,t=n;do(e.x<t.x||e.x===t.x&&e.y<t.y)&&(t=e),e=e.next;while(e!==n);return t}function es(n,e,t,r,i,s,o,a){return(i-o)*(e-a)>=(n-o)*(s-a)&&(n-o)*(r-a)>=(t-o)*(e-a)&&(t-o)*(s-a)>=(i-o)*(r-a)}function Km(n,e){return n.next.i!==e.i&&n.prev.i!==e.i&&!jm(n,e)&&(ao(n,e)&&ao(e,n)&&Qm(n,e)&&(pt(n.prev,n,e.prev)||pt(n,e.prev,e))||zl(n,e)&&pt(n.prev,n,n.next)>0&&pt(e.prev,e,e.next)>0)}function pt(n,e,t){return(e.y-n.y)*(t.x-e.x)-(e.x-n.x)*(t.y-e.y)}function zl(n,e){return n.x===e.x&&n.y===e.y}function zh(n,e,t,r){let i=ma(pt(n,e,t)),s=ma(pt(n,e,r)),o=ma(pt(t,r,n)),a=ma(pt(t,r,e));return!!(i!==s&&o!==a||i===0&&pa(n,t,e)||s===0&&pa(n,r,e)||o===0&&pa(t,n,r)||a===0&&pa(t,e,r))}function pa(n,e,t){return e.x<=Math.max(n.x,t.x)&&e.x>=Math.min(n.x,t.x)&&e.y<=Math.max(n.y,t.y)&&e.y>=Math.min(n.y,t.y)}function ma(n){return n>0?1:n<0?-1:0}function jm(n,e){let t=n;do{if(t.i!==n.i&&t.next.i!==n.i&&t.i!==e.i&&t.next.i!==e.i&&zh(t,t.next,n,e))return!0;t=t.next}while(t!==n);return!1}function ao(n,e){return pt(n.prev,n,n.next)<0?pt(n,e,n.next)>=0&&pt(n,n.prev,e)>=0:pt(n,e,n.prev)<0||pt(n,n.next,e)<0}function Qm(n,e){let t=n,r=!1,i=(n.x+e.x)/2,s=(n.y+e.y)/2;do t.y>s!=t.next.y>s&&t.next.y!==t.y&&i<(t.next.x-t.x)*(s-t.y)/(t.next.y-t.y)+t.x&&(r=!r),t=t.next;while(t!==n);return r}function Hh(n,e){let t=new gu(n.i,n.x,n.y),r=new gu(e.i,e.x,e.y),i=n.next,s=e.prev;return n.next=e,e.prev=n,t.next=i,i.prev=t,r.next=t,t.prev=r,s.next=r,r.prev=s,r}function Hd(n,e,t,r){let i=new gu(n,e,t);return r?(i.next=r.next,i.prev=r,r.next.prev=i,r.next=i):(i.prev=i,i.next=i),i}function lo(n){n.next.prev=n.prev,n.prev.next=n.next,n.prevZ&&(n.prevZ.nextZ=n.nextZ),n.nextZ&&(n.nextZ.prevZ=n.prevZ)}function gu(n,e,t){this.i=n,this.x=e,this.y=t,this.prev=null,this.next=null,this.z=0,this.prevZ=null,this.nextZ=null,this.steiner=!1}function e0(n,e,t,r){let i=0;for(let s=e,o=t-r;s<t;s+=r)i+=(n[o]-n[s])*(n[s+1]+n[o+1]),o=s;return i}var ns=class n{static area(e){let t=e.length,r=0;for(let i=t-1,s=0;s<t;i=s++)r+=e[i].x*e[s].y-e[s].x*e[i].y;return r*.5}static isClockWise(e){return n.area(e)<0}static triangulateShape(e,t){let r=[],i=[],s=[];Vd(e),Gd(r,e);let o=e.length;t.forEach(Vd);for(let l=0;l<t.length;l++)i.push(o),o+=t[l].length,Gd(r,t[l]);let a=Om.triangulate(r,i);for(let l=0;l<a.length;l+=3)s.push(a.slice(l,l+3));return s}};function Vd(n){let e=n.length;e>2&&n[e-1].equals(n[0])&&n.pop()}function Gd(n,e){for(let t=0;t<e.length;t++)n.push(e[t].x),n.push(e[t].y)}var cs=class n extends nn{constructor(e=new ls([new de(.5,.5),new de(-.5,.5),new de(-.5,-.5),new de(.5,-.5)]),t={}){super(),this.type="ExtrudeGeometry",this.parameters={shapes:e,options:t},e=Array.isArray(e)?e:[e];let r=this,i=[],s=[];for(let a=0,l=e.length;a<l;a++){let c=e[a];o(c)}this.setAttribute("position",new _t(i,3)),this.setAttribute("uv",new _t(s,2)),this.computeVertexNormals();function o(a){let l=[],c=t.curveSegments!==void 0?t.curveSegments:12,u=t.steps!==void 0?t.steps:1,d=t.depth!==void 0?t.depth:1,f=t.bevelEnabled!==void 0?t.bevelEnabled:!0,h=t.bevelThickness!==void 0?t.bevelThickness:.2,g=t.bevelSize!==void 0?t.bevelSize:h-.1,x=t.bevelOffset!==void 0?t.bevelOffset:0,m=t.bevelSegments!==void 0?t.bevelSegments:3,p=t.extrudePath,M=t.UVGenerator!==void 0?t.UVGenerator:t0,_,v=!1,T,w,C,P;p&&(_=p.getSpacedPoints(u),v=!0,f=!1,T=p.computeFrenetFrames(u,!1),w=new N,C=new N,P=new N),f||(m=0,h=0,g=0,x=0);let y=a.extractPoints(c),S=y.shape,E=y.holes;if(!ns.isClockWise(S)){S=S.reverse();for(let Z=0,ie=E.length;Z<ie;Z++){let I=E[Z];ns.isClockWise(I)&&(E[Z]=I.reverse())}}let L=ns.triangulateShape(S,E),U=S;for(let Z=0,ie=E.length;Z<ie;Z++){let I=E[Z];S=S.concat(I)}function O(Z,ie,I){return ie||console.error("THREE.ExtrudeGeometry: vec does not exist"),Z.clone().addScaledVector(ie,I)}let k=S.length,q=L.length;function H(Z,ie,I){let ye,ee,be,ce=Z.x-ie.x,Fe=Z.y-ie.y,pe=I.x-Z.x,R=I.y-Z.y,b=ce*ce+Fe*Fe,V=ce*R-Fe*pe;if(Math.abs(V)>Number.EPSILON){let J=Math.sqrt(b),te=Math.sqrt(pe*pe+R*R),$=ie.x-Fe/J,Le=ie.y+ce/J,me=I.x-R/te,we=I.y+pe/te,$e=((me-$)*R-(we-Le)*pe)/(ce*R-Fe*pe);ye=$+ce*$e-Z.x,ee=Le+Fe*$e-Z.y;let ae=ye*ye+ee*ee;if(ae<=2)return new de(ye,ee);be=Math.sqrt(ae/2)}else{let J=!1;ce>Number.EPSILON?pe>Number.EPSILON&&(J=!0):ce<-Number.EPSILON?pe<-Number.EPSILON&&(J=!0):Math.sign(Fe)===Math.sign(R)&&(J=!0),J?(ye=-Fe,ee=ce,be=Math.sqrt(b)):(ye=ce,ee=Fe,be=Math.sqrt(b/2))}return new de(ye/be,ee/be)}let ne=[];for(let Z=0,ie=U.length,I=ie-1,ye=Z+1;Z<ie;Z++,I++,ye++)I===ie&&(I=0),ye===ie&&(ye=0),ne[Z]=H(U[Z],U[I],U[ye]);let ue=[],fe,Te=ne.concat();for(let Z=0,ie=E.length;Z<ie;Z++){let I=E[Z];fe=[];for(let ye=0,ee=I.length,be=ee-1,ce=ye+1;ye<ee;ye++,be++,ce++)be===ee&&(be=0),ce===ee&&(ce=0),fe[ye]=H(I[ye],I[be],I[ce]);ue.push(fe),Te=Te.concat(fe)}for(let Z=0;Z<m;Z++){let ie=Z/m,I=h*Math.cos(ie*Math.PI/2),ye=g*Math.sin(ie*Math.PI/2)+x;for(let ee=0,be=U.length;ee<be;ee++){let ce=O(U[ee],ne[ee],ye);oe(ce.x,ce.y,-I)}for(let ee=0,be=E.length;ee<be;ee++){let ce=E[ee];fe=ue[ee];for(let Fe=0,pe=ce.length;Fe<pe;Fe++){let R=O(ce[Fe],fe[Fe],ye);oe(R.x,R.y,-I)}}}let De=g+x;for(let Z=0;Z<k;Z++){let ie=f?O(S[Z],Te[Z],De):S[Z];v?(C.copy(T.normals[0]).multiplyScalar(ie.x),w.copy(T.binormals[0]).multiplyScalar(ie.y),P.copy(_[0]).add(C).add(w),oe(P.x,P.y,P.z)):oe(ie.x,ie.y,0)}for(let Z=1;Z<=u;Z++)for(let ie=0;ie<k;ie++){let I=f?O(S[ie],Te[ie],De):S[ie];v?(C.copy(T.normals[Z]).multiplyScalar(I.x),w.copy(T.binormals[Z]).multiplyScalar(I.y),P.copy(_[Z]).add(C).add(w),oe(P.x,P.y,P.z)):oe(I.x,I.y,d/u*Z)}for(let Z=m-1;Z>=0;Z--){let ie=Z/m,I=h*Math.cos(ie*Math.PI/2),ye=g*Math.sin(ie*Math.PI/2)+x;for(let ee=0,be=U.length;ee<be;ee++){let ce=O(U[ee],ne[ee],ye);oe(ce.x,ce.y,d+I)}for(let ee=0,be=E.length;ee<be;ee++){let ce=E[ee];fe=ue[ee];for(let Fe=0,pe=ce.length;Fe<pe;Fe++){let R=O(ce[Fe],fe[Fe],ye);v?oe(R.x,R.y+_[u-1].y,_[u-1].x+I):oe(R.x,R.y,d+I)}}}X(),re();function X(){let Z=i.length/3;if(f){let ie=0,I=k*ie;for(let ye=0;ye<q;ye++){let ee=L[ye];Pe(ee[2]+I,ee[1]+I,ee[0]+I)}ie=u+m*2,I=k*ie;for(let ye=0;ye<q;ye++){let ee=L[ye];Pe(ee[0]+I,ee[1]+I,ee[2]+I)}}else{for(let ie=0;ie<q;ie++){let I=L[ie];Pe(I[2],I[1],I[0])}for(let ie=0;ie<q;ie++){let I=L[ie];Pe(I[0]+k*u,I[1]+k*u,I[2]+k*u)}}r.addGroup(Z,i.length/3-Z,0)}function re(){let Z=i.length/3,ie=0;Se(U,ie),ie+=U.length;for(let I=0,ye=E.length;I<ye;I++){let ee=E[I];Se(ee,ie),ie+=ee.length}r.addGroup(Z,i.length/3-Z,1)}function Se(Z,ie){let I=Z.length;for(;--I>=0;){let ye=I,ee=I-1;ee<0&&(ee=Z.length-1);for(let be=0,ce=u+m*2;be<ce;be++){let Fe=k*be,pe=k*(be+1),R=ie+ye+Fe,b=ie+ee+Fe,V=ie+ee+pe,J=ie+ye+pe;Ie(R,b,V,J)}}}function oe(Z,ie,I){l.push(Z),l.push(ie),l.push(I)}function Pe(Z,ie,I){Me(Z),Me(ie),Me(I);let ye=i.length/3,ee=M.generateTopUV(r,i,ye-3,ye-2,ye-1);Oe(ee[0]),Oe(ee[1]),Oe(ee[2])}function Ie(Z,ie,I,ye){Me(Z),Me(ie),Me(ye),Me(ie),Me(I),Me(ye);let ee=i.length/3,be=M.generateSideWallUV(r,i,ee-6,ee-3,ee-2,ee-1);Oe(be[0]),Oe(be[1]),Oe(be[3]),Oe(be[1]),Oe(be[2]),Oe(be[3])}function Me(Z){i.push(l[Z*3+0]),i.push(l[Z*3+1]),i.push(l[Z*3+2])}function Oe(Z){s.push(Z.x),s.push(Z.y)}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes,r=this.parameters.options;return n0(t,r,e)}static fromJSON(e,t){let r=[];for(let s=0,o=e.shapes.length;s<o;s++){let a=t[e.shapes[s]];r.push(a)}let i=e.options.extrudePath;return i!==void 0&&(e.options.extrudePath=new pu[i.type]().fromJSON(i)),new n(r,e.options)}},t0={generateTopUV:function(n,e,t,r,i){let s=e[t*3],o=e[t*3+1],a=e[r*3],l=e[r*3+1],c=e[i*3],u=e[i*3+1];return[new de(s,o),new de(a,l),new de(c,u)]},generateSideWallUV:function(n,e,t,r,i,s){let o=e[t*3],a=e[t*3+1],l=e[t*3+2],c=e[r*3],u=e[r*3+1],d=e[r*3+2],f=e[i*3],h=e[i*3+1],g=e[i*3+2],x=e[s*3],m=e[s*3+1],p=e[s*3+2];return Math.abs(a-u)<Math.abs(o-c)?[new de(o,1-l),new de(c,1-d),new de(f,1-g),new de(x,1-p)]:[new de(a,1-l),new de(u,1-d),new de(h,1-g),new de(m,1-p)]}};function n0(n,e,t){if(t.shapes=[],Array.isArray(n))for(let r=0,i=n.length;r<i;r++){let s=n[r];t.shapes.push(s.uuid)}else t.shapes.push(n.uuid);return t.options=Object.assign({},e),e.extrudePath!==void 0&&(t.options.extrudePath=e.extrudePath.toJSON()),t}var co=class n extends Ba{constructor(e=1,t=0){let r=(1+Math.sqrt(5))/2,i=[-1,r,0,1,r,0,-1,-r,0,1,-r,0,0,-1,r,0,1,r,0,-1,-r,0,1,-r,r,0,-1,r,0,1,-r,0,-1,-r,0,1],s=[0,11,5,0,5,1,0,1,7,0,7,10,0,10,11,1,5,9,5,11,4,11,10,2,10,7,6,7,1,8,3,9,4,3,4,2,3,2,6,3,6,8,3,8,9,4,9,5,2,4,11,6,2,10,8,6,7,9,8,1];super(i,s,e,t),this.type="IcosahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new n(e.radius,e.detail)}};var uo=class n extends nn{constructor(e=1,t=1,r=1,i=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:r,heightSegments:i};let s=e/2,o=t/2,a=Math.floor(r),l=Math.floor(i),c=a+1,u=l+1,d=e/a,f=t/l,h=[],g=[],x=[],m=[];for(let p=0;p<u;p++){let M=p*f-o;for(let _=0;_<c;_++){let v=_*d-s;g.push(v,-M,0),x.push(0,0,1),m.push(_/a),m.push(1-p/l)}}for(let p=0;p<l;p++)for(let M=0;M<a;M++){let _=M+c*p,v=M+c*(p+1),T=M+1+c*(p+1),w=M+1+c*p;h.push(_,v,w),h.push(v,T,w)}this.setIndex(h),this.setAttribute("position",new _t(g,3)),this.setAttribute("normal",new _t(x,3)),this.setAttribute("uv",new _t(m,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.widthSegments,e.heightSegments)}};var pi=class extends Nr{constructor(e){super(),this.isMeshLambertMaterial=!0,this.type="MeshLambertMaterial",this.color=new Je(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new Je(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=Fu,this.normalScale=new de(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Pn,this.combine=rl,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}},Oa=class extends Nr{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=bh,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},ka=class extends Nr{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}};function ga(n,e,t){return!n||!t&&n.constructor===e?n:typeof e.BYTES_PER_ELEMENT=="number"?new e(n):Array.prototype.slice.call(n)}function r0(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}var mi=class{constructor(e,t,r,i){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=i!==void 0?i:new t.constructor(r),this.sampleValues=t,this.valueSize=r,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,r=this._cachedIndex,i=t[r],s=t[r-1];n:{e:{let o;t:{r:if(!(e<i)){for(let a=r+2;;){if(i===void 0){if(e<s)break r;return r=t.length,this._cachedIndex=r,this.copySampleValue_(r-1)}if(r===a)break;if(s=i,i=t[++r],e<i)break e}o=t.length;break t}if(!(e>=s)){let a=t[1];e<a&&(r=2,s=a);for(let l=r-2;;){if(s===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(r===l)break;if(i=s,s=t[--r-1],e>=s)break e}o=r,r=0;break t}break n}for(;r<o;){let a=r+o>>>1;e<t[a]?o=a:r=a+1}if(i=t[r],s=t[r-1],s===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===void 0)return r=t.length,this._cachedIndex=r,this.copySampleValue_(r-1)}this._cachedIndex=r,this.intervalChanged_(r,s,i)}return this.interpolate_(r,s,e,i)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,r=this.sampleValues,i=this.valueSize,s=e*i;for(let o=0;o!==i;++o)t[o]=r[s+o];return t}interpolate_(){throw new Error("call to abstract method")}intervalChanged_(){}},za=class extends mi{constructor(e,t,r,i){super(e,t,r,i),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:cu,endingEnd:cu}}intervalChanged_(e,t,r){let i=this.parameterPositions,s=e-2,o=e+1,a=i[s],l=i[o];if(a===void 0)switch(this.getSettings_().endingStart){case uu:s=e,a=2*t-r;break;case fu:s=i.length-2,a=t+i[s]-i[s+1];break;default:s=e,a=r}if(l===void 0)switch(this.getSettings_().endingEnd){case uu:o=e,l=2*r-t;break;case fu:o=1,l=r+i[1]-i[0];break;default:o=e-1,l=t}let c=(r-t)*.5,u=this.valueSize;this._weightPrev=c/(t-a),this._weightNext=c/(l-r),this._offsetPrev=s*u,this._offsetNext=o*u}interpolate_(e,t,r,i){let s=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,u=this._offsetPrev,d=this._offsetNext,f=this._weightPrev,h=this._weightNext,g=(r-t)/(i-t),x=g*g,m=x*g,p=-f*m+2*f*x-f*g,M=(1+f)*m+(-1.5-2*f)*x+(-.5+f)*g+1,_=(-1-h)*m+(1.5+h)*x+.5*g,v=h*m-h*x;for(let T=0;T!==a;++T)s[T]=p*o[u+T]+M*o[c+T]+_*o[l+T]+v*o[d+T];return s}},Ha=class extends mi{constructor(e,t,r,i){super(e,t,r,i)}interpolate_(e,t,r,i){let s=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,u=(r-t)/(i-t),d=1-u;for(let f=0;f!==a;++f)s[f]=o[c+f]*d+o[l+f]*u;return s}},Va=class extends mi{constructor(e,t,r,i){super(e,t,r,i)}interpolate_(e){return this.copySampleValue_(e-1)}},xn=class{constructor(e,t,r,i){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=ga(t,this.TimeBufferType),this.values=ga(r,this.ValueBufferType),this.setInterpolation(i||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,r;if(t.toJSON!==this.toJSON)r=t.toJSON(e);else{r={name:e.name,times:ga(e.times,Array),values:ga(e.values,Array)};let i=e.getInterpolation();i!==e.DefaultInterpolation&&(r.interpolation=i)}return r.type=e.ValueTypeName,r}InterpolantFactoryMethodDiscrete(e){return new Va(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new Ha(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new za(this.times,this.values,this.getValueSize(),e)}setInterpolation(e){let t;switch(e){case Gs:t=this.InterpolantFactoryMethodDiscrete;break;case Ma:t=this.InterpolantFactoryMethodLinear;break;case xa:t=this.InterpolantFactoryMethodSmooth;break}if(t===void 0){let r="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(r);return console.warn("THREE.KeyframeTrack:",r),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return Gs;case this.InterpolantFactoryMethodLinear:return Ma;case this.InterpolantFactoryMethodSmooth:return xa}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let r=0,i=t.length;r!==i;++r)t[r]+=e}return this}scale(e){if(e!==1){let t=this.times;for(let r=0,i=t.length;r!==i;++r)t[r]*=e}return this}trim(e,t){let r=this.times,i=r.length,s=0,o=i-1;for(;s!==i&&r[s]<e;)++s;for(;o!==-1&&r[o]>t;)--o;if(++o,s!==0||o!==i){s>=o&&(o=Math.max(o,1),s=o-1);let a=this.getValueSize();this.times=r.slice(s,o),this.values=this.values.slice(s*a,o*a)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(console.error("THREE.KeyframeTrack: Invalid value size in track.",this),e=!1);let r=this.times,i=this.values,s=r.length;s===0&&(console.error("THREE.KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let a=0;a!==s;a++){let l=r[a];if(typeof l=="number"&&isNaN(l)){console.error("THREE.KeyframeTrack: Time is not a valid number.",this,a,l),e=!1;break}if(o!==null&&o>l){console.error("THREE.KeyframeTrack: Out of order keys.",this,a,l,o),e=!1;break}o=l}if(i!==void 0&&r0(i))for(let a=0,l=i.length;a!==l;++a){let c=i[a];if(isNaN(c)){console.error("THREE.KeyframeTrack: Value is not a valid number.",this,a,c),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),r=this.getValueSize(),i=this.getInterpolation()===xa,s=e.length-1,o=1;for(let a=1;a<s;++a){let l=!1,c=e[a],u=e[a+1];if(c!==u&&(a!==1||c!==e[0]))if(i)l=!0;else{let d=a*r,f=d-r,h=d+r;for(let g=0;g!==r;++g){let x=t[d+g];if(x!==t[f+g]||x!==t[h+g]){l=!0;break}}}if(l){if(a!==o){e[o]=e[a];let d=a*r,f=o*r;for(let h=0;h!==r;++h)t[f+h]=t[d+h]}++o}}if(s>0){e[o]=e[s];for(let a=s*r,l=o*r,c=0;c!==r;++c)t[l+c]=t[a+c];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*r)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),r=this.constructor,i=new r(this.name,e,t);return i.createInterpolant=this.createInterpolant,i}};xn.prototype.TimeBufferType=Float32Array;xn.prototype.ValueBufferType=Float32Array;xn.prototype.DefaultInterpolation=Ma;var Br=class extends xn{constructor(e,t,r){super(e,t,r)}};Br.prototype.ValueTypeName="bool";Br.prototype.ValueBufferType=Array;Br.prototype.DefaultInterpolation=Gs;Br.prototype.InterpolantFactoryMethodLinear=void 0;Br.prototype.InterpolantFactoryMethodSmooth=void 0;var Ga=class extends xn{};Ga.prototype.ValueTypeName="color";var Wa=class extends xn{};Wa.prototype.ValueTypeName="number";var qa=class extends mi{constructor(e,t,r,i){super(e,t,r,i)}interpolate_(e,t,r,i){let s=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=(r-t)/(i-t),c=e*a;for(let u=c+a;c!==u;c+=4)ur.slerpFlat(s,0,o,c-a,o,c,l);return s}},fo=class extends xn{InterpolantFactoryMethodLinear(e){return new qa(this.times,this.values,this.getValueSize(),e)}};fo.prototype.ValueTypeName="quaternion";fo.prototype.InterpolantFactoryMethodSmooth=void 0;var Or=class extends xn{constructor(e,t,r){super(e,t,r)}};Or.prototype.ValueTypeName="string";Or.prototype.ValueBufferType=Array;Or.prototype.DefaultInterpolation=Gs;Or.prototype.InterpolantFactoryMethodLinear=void 0;Or.prototype.InterpolantFactoryMethodSmooth=void 0;var Xa=class extends xn{};Xa.prototype.ValueTypeName="vector";var Ya=class{constructor(e,t,r){let i=this,s=!1,o=0,a=0,l,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=r,this.itemStart=function(u){a++,s===!1&&i.onStart!==void 0&&i.onStart(u,o,a),s=!0},this.itemEnd=function(u){o++,i.onProgress!==void 0&&i.onProgress(u,o,a),o===a&&(s=!1,i.onLoad!==void 0&&i.onLoad())},this.itemError=function(u){i.onError!==void 0&&i.onError(u)},this.resolveURL=function(u){return l?l(u):u},this.setURLModifier=function(u){return l=u,this},this.addHandler=function(u,d){return c.push(u,d),this},this.removeHandler=function(u){let d=c.indexOf(u);return d!==-1&&c.splice(d,2),this},this.getHandler=function(u){for(let d=0,f=c.length;d<f;d+=2){let h=c[d],g=c[d+1];if(h.global&&(h.lastIndex=0),h.test(u))return g}return null}}},Vh=new Ya,Za=class{constructor(e){this.manager=e!==void 0?e:Vh,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={}}load(){}loadAsync(e,t){let r=this;return new Promise(function(i,s){r.load(e,i,t,s)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}};Za.DEFAULT_MATERIAL_NAME="__DEFAULT";var ho=class extends Pt{constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new Je(e),this.intensity=t}dispose(){}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,this.groundColor!==void 0&&(t.object.groundColor=this.groundColor.getHex()),this.distance!==void 0&&(t.object.distance=this.distance),this.angle!==void 0&&(t.object.angle=this.angle),this.decay!==void 0&&(t.object.decay=this.decay),this.penumbra!==void 0&&(t.object.penumbra=this.penumbra),this.shadow!==void 0&&(t.object.shadow=this.shadow.toJSON()),this.target!==void 0&&(t.object.target=this.target.uuid),t}},po=class extends ho{constructor(e,t,r){super(e,r),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(Pt.DEFAULT_UP),this.updateMatrix(),this.groundColor=new Je(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}},lu=new at,Wd=new N,qd=new N,xu=class{constructor(e){this.camera=e,this.intensity=1,this.bias=0,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new de(512,512),this.map=null,this.mapPass=null,this.matrix=new at,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new ss,this._frameExtents=new de(1,1),this._viewportCount=1,this._viewports=[new mt(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera,r=this.matrix;Wd.setFromMatrixPosition(e.matrixWorld),t.position.copy(Wd),qd.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(qd),t.updateMatrixWorld(),lu.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this._frustum.setFromProjectionMatrix(lu),r.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),r.multiply(lu)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.intensity=e.intensity,this.bias=e.bias,this.radius=e.radius,this.mapSize.copy(e.mapSize),this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return this.intensity!==1&&(e.intensity=this.intensity),this.bias!==0&&(e.bias=this.bias),this.normalBias!==0&&(e.normalBias=this.normalBias),this.radius!==1&&(e.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(e.mapSize=this.mapSize.toArray()),e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}};var mo=class extends fi{constructor(e=-1,t=1,r=1,i=-1,s=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=r,this.bottom=i,this.near=s,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,r,i,s,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=r,this.view.offsetY=i,this.view.width=s,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),r=(this.right+this.left)/2,i=(this.top+this.bottom)/2,s=r-e,o=r+e,a=i+t,l=i-t;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,u=(this.top-this.bottom)/this.view.fullHeight/this.zoom;s+=c*this.view.offsetX,o=s+c*this.view.width,a-=u*this.view.offsetY,l=a-u*this.view.height}this.projectionMatrix.makeOrthographic(s,o,a,l,this.near,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},_u=class extends xu{constructor(){super(new mo(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},go=class extends ho{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(Pt.DEFAULT_UP),this.updateMatrix(),this.target=new Pt,this.shadow=new _u}dispose(){this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}};var Ja=class extends Qt{constructor(e=[]){super(),this.isArrayCamera=!0,this.cameras=e}};var Hu="\\[\\]\\.:\\/",i0=new RegExp("["+Hu+"]","g"),Vu="[^"+Hu+"]",s0="[^"+Hu.replace("\\.","")+"]",o0=/((?:WC+[\/:])*)/.source.replace("WC",Vu),a0=/(WCOD+)?/.source.replace("WCOD",s0),l0=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",Vu),c0=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",Vu),u0=new RegExp("^"+o0+a0+l0+c0+"$"),f0=["material","materials","bones","map"],yu=class{constructor(e,t,r){let i=r||ut.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,i)}getValue(e,t){this.bind();let r=this._targetGroup.nCachedObjects_,i=this._bindings[r];i!==void 0&&i.getValue(e,t)}setValue(e,t){let r=this._bindings;for(let i=this._targetGroup.nCachedObjects_,s=r.length;i!==s;++i)r[i].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,r=e.length;t!==r;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,r=e.length;t!==r;++t)e[t].unbind()}},ut=class n{constructor(e,t,r){this.path=t,this.parsedPath=r||n.parseTrackName(t),this.node=n.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,r){return e&&e.isAnimationObjectGroup?new n.Composite(e,t,r):new n(e,t,r)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(i0,"")}static parseTrackName(e){let t=u0.exec(e);if(t===null)throw new Error("PropertyBinding: Cannot parse trackName: "+e);let r={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},i=r.nodeName&&r.nodeName.lastIndexOf(".");if(i!==void 0&&i!==-1){let s=r.nodeName.substring(i+1);f0.indexOf(s)!==-1&&(r.nodeName=r.nodeName.substring(0,i),r.objectName=s)}if(r.propertyName===null||r.propertyName.length===0)throw new Error("PropertyBinding: can not parse propertyName from trackName: "+e);return r}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let r=e.skeleton.getBoneByName(t);if(r!==void 0)return r}if(e.children){let r=function(s){for(let o=0;o<s.length;o++){let a=s[o];if(a.name===t||a.uuid===t)return a;let l=r(a.children);if(l)return l}return null},i=r(e.children);if(i)return i}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let r=this.resolvedProperty;for(let i=0,s=r.length;i!==s;++i)e[t++]=r[i]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let r=this.resolvedProperty;for(let i=0,s=r.length;i!==s;++i)r[i]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let r=this.resolvedProperty;for(let i=0,s=r.length;i!==s;++i)r[i]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let r=this.resolvedProperty;for(let i=0,s=r.length;i!==s;++i)r[i]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,r=t.objectName,i=t.propertyName,s=t.propertyIndex;if(e||(e=n.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){console.warn("THREE.PropertyBinding: No target node found for track: "+this.path+".");return}if(r){let c=t.objectIndex;switch(r){case"materials":if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){console.error("THREE.PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){console.error("THREE.PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let u=0;u<e.length;u++)if(e[u].name===c){c=u;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){console.error("THREE.PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[r]===void 0){console.error("THREE.PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[r]}if(c!==void 0){if(e[c]===void 0){console.error("THREE.PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[c]}}let o=e[i];if(o===void 0){let c=t.nodeName;console.error("THREE.PropertyBinding: Trying to update property for track: "+c+"."+i+" but it wasn't found.",e);return}let a=this.Versioning.None;this.targetObject=e,e.needsUpdate!==void 0?a=this.Versioning.NeedsUpdate:e.matrixWorldNeedsUpdate!==void 0&&(a=this.Versioning.MatrixWorldNeedsUpdate);let l=this.BindingType.Direct;if(s!==void 0){if(i==="morphTargetInfluences"){if(!e.geometry){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[s]!==void 0&&(s=e.morphTargetDictionary[s])}l=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=s}else o.fromArray!==void 0&&o.toArray!==void 0?(l=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(l=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=i;this.getValue=this.GetterByBindingType[l],this.setValue=this.SetterByBindingTypeAndVersioning[l][a]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};ut.Composite=yu;ut.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};ut.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};ut.prototype.GetterByBindingType=[ut.prototype._getValue_direct,ut.prototype._getValue_array,ut.prototype._getValue_arrayElement,ut.prototype._getValue_toArray];ut.prototype.SetterByBindingTypeAndVersioning=[[ut.prototype._setValue_direct,ut.prototype._setValue_direct_setNeedsUpdate,ut.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[ut.prototype._setValue_array,ut.prototype._setValue_array_setNeedsUpdate,ut.prototype._setValue_array_setMatrixWorldNeedsUpdate],[ut.prototype._setValue_arrayElement,ut.prototype._setValue_arrayElement_setNeedsUpdate,ut.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[ut.prototype._setValue_fromArray,ut.prototype._setValue_fromArray_setNeedsUpdate,ut.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var z4=new Float32Array(1);function Gu(n,e,t,r){let i=d0(r);switch(t){case Ru:return n*e;case Iu:return n*e;case Lu:return n*e*2;case ul:return n*e/i.components*i.byteLength;case fl:return n*e/i.components*i.byteLength;case Du:return n*e*2/i.components*i.byteLength;case dl:return n*e*2/i.components*i.byteLength;case Pu:return n*e*3/i.components*i.byteLength;case _n:return n*e*4/i.components*i.byteLength;case hl:return n*e*4/i.components*i.byteLength;case yo:case vo:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*8;case So:case Mo:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case ml:case xl:return Math.max(n,16)*Math.max(e,8)/4;case pl:case gl:return Math.max(n,8)*Math.max(e,8)/2;case _l:case yl:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*8;case vl:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case Sl:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case Ml:return Math.floor((n+4)/5)*Math.floor((e+3)/4)*16;case bl:return Math.floor((n+4)/5)*Math.floor((e+4)/5)*16;case wl:return Math.floor((n+5)/6)*Math.floor((e+4)/5)*16;case Al:return Math.floor((n+5)/6)*Math.floor((e+5)/6)*16;case Tl:return Math.floor((n+7)/8)*Math.floor((e+4)/5)*16;case El:return Math.floor((n+7)/8)*Math.floor((e+5)/6)*16;case Cl:return Math.floor((n+7)/8)*Math.floor((e+7)/8)*16;case Rl:return Math.floor((n+9)/10)*Math.floor((e+4)/5)*16;case Pl:return Math.floor((n+9)/10)*Math.floor((e+5)/6)*16;case Il:return Math.floor((n+9)/10)*Math.floor((e+7)/8)*16;case Ll:return Math.floor((n+9)/10)*Math.floor((e+9)/10)*16;case Dl:return Math.floor((n+11)/12)*Math.floor((e+9)/10)*16;case Ul:return Math.floor((n+11)/12)*Math.floor((e+11)/12)*16;case bo:case Fl:case Nl:return Math.ceil(n/4)*Math.ceil(e/4)*16;case Uu:case Bl:return Math.ceil(n/4)*Math.ceil(e/4)*8;case Ol:case kl:return Math.ceil(n/4)*Math.ceil(e/4)*16}throw new Error(`Unable to determine texture byte length for ${t} format.`)}function d0(n){switch(n){case Wn:case Tu:return{byteLength:1,components:1};case us:case Eu:case fs:return{byteLength:2,components:1};case ll:case cl:return{byteLength:2,components:4};case zr:case al:case Ln:return{byteLength:4,components:1};case Cu:return{byteLength:4,components:3}}throw new Error(`Unknown texture type ${n}.`)}typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:"171"}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__="171");/**
 * @license
 * Copyright 2010-2024 Three.js Authors
 * SPDX-License-Identifier: MIT
 */function dp(){let n=null,e=!1,t=null,r=null;function i(s,o){t(s,o),r=n.requestAnimationFrame(i)}return{start:function(){e!==!0&&t!==null&&(r=n.requestAnimationFrame(i),e=!0)},stop:function(){n.cancelAnimationFrame(r),e=!1},setAnimationLoop:function(s){t=s},setContext:function(s){n=s}}}function y0(n){let e=new WeakMap;function t(a,l){let c=a.array,u=a.usage,d=c.byteLength,f=n.createBuffer();n.bindBuffer(l,f),n.bufferData(l,c,u),a.onUploadCallback();let h;if(c instanceof Float32Array)h=n.FLOAT;else if(c instanceof Uint16Array)a.isFloat16BufferAttribute?h=n.HALF_FLOAT:h=n.UNSIGNED_SHORT;else if(c instanceof Int16Array)h=n.SHORT;else if(c instanceof Uint32Array)h=n.UNSIGNED_INT;else if(c instanceof Int32Array)h=n.INT;else if(c instanceof Int8Array)h=n.BYTE;else if(c instanceof Uint8Array)h=n.UNSIGNED_BYTE;else if(c instanceof Uint8ClampedArray)h=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+c);return{buffer:f,type:h,bytesPerElement:c.BYTES_PER_ELEMENT,version:a.version,size:d}}function r(a,l,c){let u=l.array,d=l.updateRanges;if(n.bindBuffer(c,a),d.length===0)n.bufferSubData(c,0,u);else{d.sort((h,g)=>h.start-g.start);let f=0;for(let h=1;h<d.length;h++){let g=d[f],x=d[h];x.start<=g.start+g.count+1?g.count=Math.max(g.count,x.start+x.count-g.start):(++f,d[f]=x)}d.length=f+1;for(let h=0,g=d.length;h<g;h++){let x=d[h];n.bufferSubData(c,x.start*u.BYTES_PER_ELEMENT,u,x.start,x.count)}l.clearUpdateRanges()}l.onUploadCallback()}function i(a){return a.isInterleavedBufferAttribute&&(a=a.data),e.get(a)}function s(a){a.isInterleavedBufferAttribute&&(a=a.data);let l=e.get(a);l&&(n.deleteBuffer(l.buffer),e.delete(a))}function o(a,l){if(a.isInterleavedBufferAttribute&&(a=a.data),a.isGLBufferAttribute){let u=e.get(a);(!u||u.version<a.version)&&e.set(a,{buffer:a.buffer,type:a.type,bytesPerElement:a.elementSize,version:a.version});return}let c=e.get(a);if(c===void 0)e.set(a,t(a,l));else if(c.version<a.version){if(c.size!==a.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");r(c.buffer,a,l),c.version=a.version}}return{get:i,remove:s,update:o}}var v0=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,S0=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,M0=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,b0=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,w0=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,A0=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,T0=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,E0=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,C0=`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec3 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 ).rgb;
	}
#endif`,R0=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,P0=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,I0=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,L0=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,D0=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,U0=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,F0=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,N0=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,B0=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,O0=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,k0=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,z0=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,H0=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec3 vColor;
#endif`,V0=`#if defined( USE_COLOR_ALPHA )
	vColor = vec4( 1.0 );
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec3( 1.0 );
#endif
#ifdef USE_COLOR
	vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.xyz *= instanceColor.xyz;
#endif
#ifdef USE_BATCHING_COLOR
	vec3 batchingColor = getBatchingColor( getIndirectIndex( gl_DrawID ) );
	vColor.xyz *= batchingColor.xyz;
#endif`,G0=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
vec3 inverseTransformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( vec4( dir, 0.0 ) * matrix ).xyz );
}
mat3 transposeMat3( const in mat3 m ) {
	mat3 tmp;
	tmp[ 0 ] = vec3( m[ 0 ].x, m[ 1 ].x, m[ 2 ].x );
	tmp[ 1 ] = vec3( m[ 0 ].y, m[ 1 ].y, m[ 2 ].y );
	tmp[ 2 ] = vec3( m[ 0 ].z, m[ 1 ].z, m[ 2 ].z );
	return tmp;
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,W0=`#ifdef ENVMAP_TYPE_CUBE_UV
	#define cubeUV_minMipLevel 4.0
	#define cubeUV_minTileSize 16.0
	float getFace( vec3 direction ) {
		vec3 absDirection = abs( direction );
		float face = - 1.0;
		if ( absDirection.x > absDirection.z ) {
			if ( absDirection.x > absDirection.y )
				face = direction.x > 0.0 ? 0.0 : 3.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		} else {
			if ( absDirection.z > absDirection.y )
				face = direction.z > 0.0 ? 2.0 : 5.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		}
		return face;
	}
	vec2 getUV( vec3 direction, float face ) {
		vec2 uv;
		if ( face == 0.0 ) {
			uv = vec2( direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 1.0 ) {
			uv = vec2( - direction.x, - direction.z ) / abs( direction.y );
		} else if ( face == 2.0 ) {
			uv = vec2( - direction.x, direction.y ) / abs( direction.z );
		} else if ( face == 3.0 ) {
			uv = vec2( - direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 4.0 ) {
			uv = vec2( - direction.x, direction.z ) / abs( direction.y );
		} else {
			uv = vec2( direction.x, direction.y ) / abs( direction.z );
		}
		return 0.5 * ( uv + 1.0 );
	}
	vec3 bilinearCubeUV( sampler2D envMap, vec3 direction, float mipInt ) {
		float face = getFace( direction );
		float filterInt = max( cubeUV_minMipLevel - mipInt, 0.0 );
		mipInt = max( mipInt, cubeUV_minMipLevel );
		float faceSize = exp2( mipInt );
		highp vec2 uv = getUV( direction, face ) * ( faceSize - 2.0 ) + 1.0;
		if ( face > 2.0 ) {
			uv.y += faceSize;
			face -= 3.0;
		}
		uv.x += face * faceSize;
		uv.x += filterInt * 3.0 * cubeUV_minTileSize;
		uv.y += 4.0 * ( exp2( CUBEUV_MAX_MIP ) - faceSize );
		uv.x *= CUBEUV_TEXEL_WIDTH;
		uv.y *= CUBEUV_TEXEL_HEIGHT;
		#ifdef texture2DGradEXT
			return texture2DGradEXT( envMap, uv, vec2( 0.0 ), vec2( 0.0 ) ).rgb;
		#else
			return texture2D( envMap, uv ).rgb;
		#endif
	}
	#define cubeUV_r0 1.0
	#define cubeUV_m0 - 2.0
	#define cubeUV_r1 0.8
	#define cubeUV_m1 - 1.0
	#define cubeUV_r4 0.4
	#define cubeUV_m4 2.0
	#define cubeUV_r5 0.305
	#define cubeUV_m5 3.0
	#define cubeUV_r6 0.21
	#define cubeUV_m6 4.0
	float roughnessToMip( float roughness ) {
		float mip = 0.0;
		if ( roughness >= cubeUV_r1 ) {
			mip = ( cubeUV_r0 - roughness ) * ( cubeUV_m1 - cubeUV_m0 ) / ( cubeUV_r0 - cubeUV_r1 ) + cubeUV_m0;
		} else if ( roughness >= cubeUV_r4 ) {
			mip = ( cubeUV_r1 - roughness ) * ( cubeUV_m4 - cubeUV_m1 ) / ( cubeUV_r1 - cubeUV_r4 ) + cubeUV_m1;
		} else if ( roughness >= cubeUV_r5 ) {
			mip = ( cubeUV_r4 - roughness ) * ( cubeUV_m5 - cubeUV_m4 ) / ( cubeUV_r4 - cubeUV_r5 ) + cubeUV_m4;
		} else if ( roughness >= cubeUV_r6 ) {
			mip = ( cubeUV_r5 - roughness ) * ( cubeUV_m6 - cubeUV_m5 ) / ( cubeUV_r5 - cubeUV_r6 ) + cubeUV_m5;
		} else {
			mip = - 2.0 * log2( 1.16 * roughness );		}
		return mip;
	}
	vec4 textureCubeUV( sampler2D envMap, vec3 sampleDir, float roughness ) {
		float mip = clamp( roughnessToMip( roughness ), cubeUV_m0, CUBEUV_MAX_MIP );
		float mipF = fract( mip );
		float mipInt = floor( mip );
		vec3 color0 = bilinearCubeUV( envMap, sampleDir, mipInt );
		if ( mipF == 0.0 ) {
			return vec4( color0, 1.0 );
		} else {
			vec3 color1 = bilinearCubeUV( envMap, sampleDir, mipInt + 1.0 );
			return vec4( mix( color0, color1, mipF ), 1.0 );
		}
	}
#endif`,q0=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
	#ifdef FLIP_SIDED
		transformedTangent = - transformedTangent;
	#endif
#endif`,X0=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,Y0=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,Z0=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,J0=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,$0="gl_FragColor = linearToOutputTexel( gl_FragColor );",K0=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,j0=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * vec3( flipEnvMap * reflectVec.x, reflectVec.yz ) );
	#else
		vec4 envColor = vec4( 0.0 );
	#endif
	#ifdef ENVMAP_BLENDING_MULTIPLY
		outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
	#elif defined( ENVMAP_BLENDING_MIX )
		outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
	#elif defined( ENVMAP_BLENDING_ADD )
		outgoingLight += envColor.xyz * specularStrength * reflectivity;
	#endif
#endif`,Q0=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	uniform mat3 envMapRotation;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,e1=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,t1=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,n1=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,r1=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,i1=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,s1=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,o1=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,a1=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,l1=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,c1=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,u1=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,f1=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif`,d1=`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, roughness * roughness) );
			reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
#endif`,h1=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,p1=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,m1=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,g1=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,x1=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb * ( 1.0 - metalnessFactor );
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.0525 );material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = mix( min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.0525 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.07, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,_1=`struct PhysicalMaterial {
	vec3 diffuseColor;
	float roughness;
	vec3 specularColor;
	float specularF90;
	float dispersion;
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		float v = 0.5 / ( gv + gl );
		return saturate(v);
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = material.clearcoatRoughness;
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColor;
	float f90 = material.specularF90;
	float roughness = material.roughness;
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float V = V_GGX_SmithCorrelated_Anisotropic( material.alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( material.alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transposeMat3( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float a = roughness < 0.25 ? -339.2 * r2 + 161.4 * roughness - 25.9 : -8.48 * r2 + 14.3 * roughness - 9.95;
	float b = roughness < 0.25 ? 44.0 * r2 - 23.7 * roughness + 3.26 : 1.97 * r2 - 3.27 * roughness + 0.72;
	float DG = exp( a * dotNV + b ) + ( roughness < 0.25 ? 0.0 : 0.1 * ( roughness - 0.25 ) );
	return saturate( DG * RECIPROCAL_PI );
}
vec2 DFGApprox( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	const vec4 c0 = vec4( - 1, - 0.0275, - 0.572, 0.022 );
	const vec4 c1 = vec4( 1, 0.0425, 1.04, - 0.04 );
	vec4 r = roughness * c0 + c1;
	float a004 = min( r.x * r.x, exp2( - 9.28 * dotNV ) ) * r.x + r.y;
	vec2 fab = vec2( - 1.04, 1.04 ) * a004 + r.zw;
	return fab;
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	vec2 fab = DFGApprox( normal, viewDir, roughness );
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	vec2 fab = DFGApprox( normal, viewDir, roughness );
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColor * t2.x + ( vec3( 1.0 ) - material.specularColor ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseColor * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
	#endif
	reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
	#endif
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.iridescence, material.iridescenceFresnel, material.roughness, singleScattering, multiScattering );
	#else
		computeMultiscattering( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.roughness, singleScattering, multiScattering );
	#endif
	vec3 totalScattering = singleScattering + multiScattering;
	vec3 diffuse = material.diffuseColor * ( 1.0 - max( max( totalScattering.r, totalScattering.g ), totalScattering.b ) );
	reflectedLight.indirectSpecular += radiance * singleScattering;
	reflectedLight.indirectSpecular += multiScattering * cosineWeightedIrradiance;
	reflectedLight.indirectDiffuse += diffuse * cosineWeightedIrradiance;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,y1=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		material.iridescenceFresnel = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		material.iridescenceF0 = Schlick_to_F0( material.iridescenceFresnel, 1.0, dotNVi );
	}
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,v1=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )
		iblIrradiance += getIBLIrradiance( geometryNormal );
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		radiance += getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,S1=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,M1=`#if defined( USE_LOGDEPTHBUF )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,b1=`#if defined( USE_LOGDEPTHBUF )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,w1=`#ifdef USE_LOGDEPTHBUF
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,A1=`#ifdef USE_LOGDEPTHBUF
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,T1=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,E1=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,C1=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,R1=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,P1=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,I1=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,L1=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,D1=`#if defined( USE_MORPHCOLORS )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,U1=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,F1=`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,N1=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,B1=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,O1=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,k1=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,z1=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,H1=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,V1=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,G1=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,W1=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,q1=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,X1=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,Y1=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,Z1=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	return depth * ( near - far ) - near;
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	return ( near * far ) / ( ( far - near ) * depth - far );
}`,J1=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,$1=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,K1=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,j1=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,Q1=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,eg=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,tg=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform sampler2D pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	float texture2DCompare( sampler2D depths, vec2 uv, float compare ) {
		return step( compare, unpackRGBAToDepth( texture2D( depths, uv ) ) );
	}
	vec2 texture2DDistribution( sampler2D shadow, vec2 uv ) {
		return unpackRGBATo2Half( texture2D( shadow, uv ) );
	}
	float VSMShadow (sampler2D shadow, vec2 uv, float compare ){
		float occlusion = 1.0;
		vec2 distribution = texture2DDistribution( shadow, uv );
		float hard_shadow = step( compare , distribution.x );
		if (hard_shadow != 1.0 ) {
			float distance = compare - distribution.x ;
			float variance = max( 0.00000, distribution.y * distribution.y );
			float softness_probability = variance / (variance + distance * distance );			softness_probability = clamp( ( softness_probability - 0.3 ) / ( 0.95 - 0.3 ), 0.0, 1.0 );			occlusion = clamp( max( hard_shadow, softness_probability ), 0.0, 1.0 );
		}
		return occlusion;
	}
	float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		float shadow = 1.0;
		shadowCoord.xyz /= shadowCoord.w;
		shadowCoord.z += shadowBias;
		bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
		bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
		if ( frustumTest ) {
		#if defined( SHADOWMAP_TYPE_PCF )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			float dx0 = - texelSize.x * shadowRadius;
			float dy0 = - texelSize.y * shadowRadius;
			float dx1 = + texelSize.x * shadowRadius;
			float dy1 = + texelSize.y * shadowRadius;
			float dx2 = dx0 / 2.0;
			float dy2 = dy0 / 2.0;
			float dx3 = dx1 / 2.0;
			float dy3 = dy1 / 2.0;
			shadow = (
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, dy1 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy1 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, dy1 ), shadowCoord.z )
			) * ( 1.0 / 17.0 );
		#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			float dx = texelSize.x;
			float dy = texelSize.y;
			vec2 uv = shadowCoord.xy;
			vec2 f = fract( uv * shadowMapSize + 0.5 );
			uv -= f * texelSize;
			shadow = (
				texture2DCompare( shadowMap, uv, shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + vec2( dx, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + vec2( 0.0, dy ), shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + texelSize, shadowCoord.z ) +
				mix( texture2DCompare( shadowMap, uv + vec2( -dx, 0.0 ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 0.0 ), shadowCoord.z ),
					 f.x ) +
				mix( texture2DCompare( shadowMap, uv + vec2( -dx, dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, dy ), shadowCoord.z ),
					 f.x ) +
				mix( texture2DCompare( shadowMap, uv + vec2( 0.0, -dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 0.0, 2.0 * dy ), shadowCoord.z ),
					 f.y ) +
				mix( texture2DCompare( shadowMap, uv + vec2( dx, -dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( dx, 2.0 * dy ), shadowCoord.z ),
					 f.y ) +
				mix( mix( texture2DCompare( shadowMap, uv + vec2( -dx, -dy ), shadowCoord.z ),
						  texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, -dy ), shadowCoord.z ),
						  f.x ),
					 mix( texture2DCompare( shadowMap, uv + vec2( -dx, 2.0 * dy ), shadowCoord.z ),
						  texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 2.0 * dy ), shadowCoord.z ),
						  f.x ),
					 f.y )
			) * ( 1.0 / 9.0 );
		#elif defined( SHADOWMAP_TYPE_VSM )
			shadow = VSMShadow( shadowMap, shadowCoord.xy, shadowCoord.z );
		#else
			shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );
		#endif
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	vec2 cubeToUV( vec3 v, float texelSizeY ) {
		vec3 absV = abs( v );
		float scaleToCube = 1.0 / max( absV.x, max( absV.y, absV.z ) );
		absV *= scaleToCube;
		v *= scaleToCube * ( 1.0 - 2.0 * texelSizeY );
		vec2 planar = v.xy;
		float almostATexel = 1.5 * texelSizeY;
		float almostOne = 1.0 - almostATexel;
		if ( absV.z >= almostOne ) {
			if ( v.z > 0.0 )
				planar.x = 4.0 - v.x;
		} else if ( absV.x >= almostOne ) {
			float signX = sign( v.x );
			planar.x = v.z * signX + 2.0 * signX;
		} else if ( absV.y >= almostOne ) {
			float signY = sign( v.y );
			planar.x = v.x + 2.0 * signY + 2.0;
			planar.y = v.z * signY - 2.0;
		}
		return vec2( 0.125, 0.25 ) * planar + vec2( 0.375, 0.75 );
	}
	float getPointShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		
		float lightToPositionLength = length( lightToPosition );
		if ( lightToPositionLength - shadowCameraFar <= 0.0 && lightToPositionLength - shadowCameraNear >= 0.0 ) {
			float dp = ( lightToPositionLength - shadowCameraNear ) / ( shadowCameraFar - shadowCameraNear );			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			vec2 texelSize = vec2( 1.0 ) / ( shadowMapSize * vec2( 4.0, 2.0 ) );
			#if defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_PCF_SOFT ) || defined( SHADOWMAP_TYPE_VSM )
				vec2 offset = vec2( - 1, 1 ) * shadowRadius * texelSize.y;
				shadow = (
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xyy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yyy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xyx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yyx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xxy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yxy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xxx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yxx, texelSize.y ), dp )
				) * ( 1.0 / 9.0 );
			#else
				shadow = texture2DCompare( shadowMap, cubeToUV( bd3D, texelSize.y ), dp );
			#endif
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
#endif`,ng=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,rg=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	vec3 shadowWorldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,ig=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,sg=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,og=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,ag=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,lg=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,cg=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,ug=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,fg=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,dg=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,hg=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = inverseTransformDirection( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseColor, material.specularColor, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,pg=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
		
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
		
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		
		#else
		
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,mg=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,gg=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,xg=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,_g=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,yg=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,vg=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Sg=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Mg=`#ifdef ENVMAP_TYPE_CUBE
	uniform samplerCube envMap;
#elif defined( ENVMAP_TYPE_CUBE_UV )
	uniform sampler2D envMap;
#endif
uniform float flipEnvMap;
uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <cube_uv_reflection_fragment>
void main() {
	#ifdef ENVMAP_TYPE_CUBE
		vec4 texColor = textureCube( envMap, backgroundRotation * vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) );
	#elif defined( ENVMAP_TYPE_CUBE_UV )
		vec4 texColor = textureCubeUV( envMap, backgroundRotation * vWorldDirection, backgroundBlurriness );
	#else
		vec4 texColor = vec4( 0.0, 0.0, 0.0, 1.0 );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,bg=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,wg=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Ag=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,Tg=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	float fragCoordZ = 0.5 * vHighPrecisionZW[0] / vHighPrecisionZW[1] + 0.5;
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,Eg=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,Cg=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main () {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = packDepthToRGBA( dist );
}`,Rg=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,Pg=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Ig=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,Lg=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,Dg=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,Ug=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Fg=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Ng=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Bg=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,Og=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,kg=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,zg=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <packing>
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( packNormalToRGB( normal ), diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,Hg=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Vg=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Gg=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,Wg=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
		float sheenEnergyComp = 1.0 - 0.157 * max3( material.sheenColor );
		outgoingLight = outgoingLight * sheenEnergyComp + sheenSpecularDirect + sheenSpecularIndirect;
	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,qg=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Xg=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Yg=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,Zg=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,Jg=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,$g=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,Kg=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,jg=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,Ye={alphahash_fragment:v0,alphahash_pars_fragment:S0,alphamap_fragment:M0,alphamap_pars_fragment:b0,alphatest_fragment:w0,alphatest_pars_fragment:A0,aomap_fragment:T0,aomap_pars_fragment:E0,batching_pars_vertex:C0,batching_vertex:R0,begin_vertex:P0,beginnormal_vertex:I0,bsdfs:L0,iridescence_fragment:D0,bumpmap_pars_fragment:U0,clipping_planes_fragment:F0,clipping_planes_pars_fragment:N0,clipping_planes_pars_vertex:B0,clipping_planes_vertex:O0,color_fragment:k0,color_pars_fragment:z0,color_pars_vertex:H0,color_vertex:V0,common:G0,cube_uv_reflection_fragment:W0,defaultnormal_vertex:q0,displacementmap_pars_vertex:X0,displacementmap_vertex:Y0,emissivemap_fragment:Z0,emissivemap_pars_fragment:J0,colorspace_fragment:$0,colorspace_pars_fragment:K0,envmap_fragment:j0,envmap_common_pars_fragment:Q0,envmap_pars_fragment:e1,envmap_pars_vertex:t1,envmap_physical_pars_fragment:d1,envmap_vertex:n1,fog_vertex:r1,fog_pars_vertex:i1,fog_fragment:s1,fog_pars_fragment:o1,gradientmap_pars_fragment:a1,lightmap_pars_fragment:l1,lights_lambert_fragment:c1,lights_lambert_pars_fragment:u1,lights_pars_begin:f1,lights_toon_fragment:h1,lights_toon_pars_fragment:p1,lights_phong_fragment:m1,lights_phong_pars_fragment:g1,lights_physical_fragment:x1,lights_physical_pars_fragment:_1,lights_fragment_begin:y1,lights_fragment_maps:v1,lights_fragment_end:S1,logdepthbuf_fragment:M1,logdepthbuf_pars_fragment:b1,logdepthbuf_pars_vertex:w1,logdepthbuf_vertex:A1,map_fragment:T1,map_pars_fragment:E1,map_particle_fragment:C1,map_particle_pars_fragment:R1,metalnessmap_fragment:P1,metalnessmap_pars_fragment:I1,morphinstance_vertex:L1,morphcolor_vertex:D1,morphnormal_vertex:U1,morphtarget_pars_vertex:F1,morphtarget_vertex:N1,normal_fragment_begin:B1,normal_fragment_maps:O1,normal_pars_fragment:k1,normal_pars_vertex:z1,normal_vertex:H1,normalmap_pars_fragment:V1,clearcoat_normal_fragment_begin:G1,clearcoat_normal_fragment_maps:W1,clearcoat_pars_fragment:q1,iridescence_pars_fragment:X1,opaque_fragment:Y1,packing:Z1,premultiplied_alpha_fragment:J1,project_vertex:$1,dithering_fragment:K1,dithering_pars_fragment:j1,roughnessmap_fragment:Q1,roughnessmap_pars_fragment:eg,shadowmap_pars_fragment:tg,shadowmap_pars_vertex:ng,shadowmap_vertex:rg,shadowmask_pars_fragment:ig,skinbase_vertex:sg,skinning_pars_vertex:og,skinning_vertex:ag,skinnormal_vertex:lg,specularmap_fragment:cg,specularmap_pars_fragment:ug,tonemapping_fragment:fg,tonemapping_pars_fragment:dg,transmission_fragment:hg,transmission_pars_fragment:pg,uv_pars_fragment:mg,uv_pars_vertex:gg,uv_vertex:xg,worldpos_vertex:_g,background_vert:yg,background_frag:vg,backgroundCube_vert:Sg,backgroundCube_frag:Mg,cube_vert:bg,cube_frag:wg,depth_vert:Ag,depth_frag:Tg,distanceRGBA_vert:Eg,distanceRGBA_frag:Cg,equirect_vert:Rg,equirect_frag:Pg,linedashed_vert:Ig,linedashed_frag:Lg,meshbasic_vert:Dg,meshbasic_frag:Ug,meshlambert_vert:Fg,meshlambert_frag:Ng,meshmatcap_vert:Bg,meshmatcap_frag:Og,meshnormal_vert:kg,meshnormal_frag:zg,meshphong_vert:Hg,meshphong_frag:Vg,meshphysical_vert:Gg,meshphysical_frag:Wg,meshtoon_vert:qg,meshtoon_frag:Xg,points_vert:Yg,points_frag:Zg,shadow_vert:Jg,shadow_frag:$g,sprite_vert:Kg,sprite_frag:jg},he={common:{diffuse:{value:new Je(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new Ge},alphaMap:{value:null},alphaMapTransform:{value:new Ge},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new Ge}},envmap:{envMap:{value:null},envMapRotation:{value:new Ge},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new Ge}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new Ge}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new Ge},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new Ge},normalScale:{value:new de(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new Ge},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new Ge}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new Ge}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new Ge}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new Je(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new Je(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new Ge},alphaTest:{value:0},uvTransform:{value:new Ge}},sprite:{diffuse:{value:new Je(16777215)},opacity:{value:1},center:{value:new de(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new Ge},alphaMap:{value:null},alphaMapTransform:{value:new Ge},alphaTest:{value:0}}},qn={basic:{uniforms:Ht([he.common,he.specularmap,he.envmap,he.aomap,he.lightmap,he.fog]),vertexShader:Ye.meshbasic_vert,fragmentShader:Ye.meshbasic_frag},lambert:{uniforms:Ht([he.common,he.specularmap,he.envmap,he.aomap,he.lightmap,he.emissivemap,he.bumpmap,he.normalmap,he.displacementmap,he.fog,he.lights,{emissive:{value:new Je(0)}}]),vertexShader:Ye.meshlambert_vert,fragmentShader:Ye.meshlambert_frag},phong:{uniforms:Ht([he.common,he.specularmap,he.envmap,he.aomap,he.lightmap,he.emissivemap,he.bumpmap,he.normalmap,he.displacementmap,he.fog,he.lights,{emissive:{value:new Je(0)},specular:{value:new Je(1118481)},shininess:{value:30}}]),vertexShader:Ye.meshphong_vert,fragmentShader:Ye.meshphong_frag},standard:{uniforms:Ht([he.common,he.envmap,he.aomap,he.lightmap,he.emissivemap,he.bumpmap,he.normalmap,he.displacementmap,he.roughnessmap,he.metalnessmap,he.fog,he.lights,{emissive:{value:new Je(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:Ye.meshphysical_vert,fragmentShader:Ye.meshphysical_frag},toon:{uniforms:Ht([he.common,he.aomap,he.lightmap,he.emissivemap,he.bumpmap,he.normalmap,he.displacementmap,he.gradientmap,he.fog,he.lights,{emissive:{value:new Je(0)}}]),vertexShader:Ye.meshtoon_vert,fragmentShader:Ye.meshtoon_frag},matcap:{uniforms:Ht([he.common,he.bumpmap,he.normalmap,he.displacementmap,he.fog,{matcap:{value:null}}]),vertexShader:Ye.meshmatcap_vert,fragmentShader:Ye.meshmatcap_frag},points:{uniforms:Ht([he.points,he.fog]),vertexShader:Ye.points_vert,fragmentShader:Ye.points_frag},dashed:{uniforms:Ht([he.common,he.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:Ye.linedashed_vert,fragmentShader:Ye.linedashed_frag},depth:{uniforms:Ht([he.common,he.displacementmap]),vertexShader:Ye.depth_vert,fragmentShader:Ye.depth_frag},normal:{uniforms:Ht([he.common,he.bumpmap,he.normalmap,he.displacementmap,{opacity:{value:1}}]),vertexShader:Ye.meshnormal_vert,fragmentShader:Ye.meshnormal_frag},sprite:{uniforms:Ht([he.sprite,he.fog]),vertexShader:Ye.sprite_vert,fragmentShader:Ye.sprite_frag},background:{uniforms:{uvTransform:{value:new Ge},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:Ye.background_vert,fragmentShader:Ye.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new Ge}},vertexShader:Ye.backgroundCube_vert,fragmentShader:Ye.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:Ye.cube_vert,fragmentShader:Ye.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:Ye.equirect_vert,fragmentShader:Ye.equirect_frag},distanceRGBA:{uniforms:Ht([he.common,he.displacementmap,{referencePosition:{value:new N},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:Ye.distanceRGBA_vert,fragmentShader:Ye.distanceRGBA_frag},shadow:{uniforms:Ht([he.lights,he.fog,{color:{value:new Je(0)},opacity:{value:1}}]),vertexShader:Ye.shadow_vert,fragmentShader:Ye.shadow_frag}};qn.physical={uniforms:Ht([qn.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new Ge},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new Ge},clearcoatNormalScale:{value:new de(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new Ge},dispersion:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new Ge},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new Ge},sheen:{value:0},sheenColor:{value:new Je(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new Ge},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new Ge},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new Ge},transmissionSamplerSize:{value:new de},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new Ge},attenuationDistance:{value:0},attenuationColor:{value:new Je(0)},specularColor:{value:new Je(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new Ge},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new Ge},anisotropyVector:{value:new de},anisotropyMap:{value:null},anisotropyMapTransform:{value:new Ge}}]),vertexShader:Ye.meshphysical_vert,fragmentShader:Ye.meshphysical_frag};var Hl={r:0,b:0,g:0},Si=new Pn,Qg=new at;function ex(n,e,t,r,i,s,o){let a=new Je(0),l=s===!0?0:1,c,u,d=null,f=0,h=null;function g(_){let v=_.isScene===!0?_.background:null;return v&&v.isTexture&&(v=(_.backgroundBlurriness>0?t:e).get(v)),v}function x(_){let v=!1,T=g(_);T===null?p(a,l):T&&T.isColor&&(p(T,1),v=!0);let w=n.xr.getEnvironmentBlendMode();w==="additive"?r.buffers.color.setClear(0,0,0,1,o):w==="alpha-blend"&&r.buffers.color.setClear(0,0,0,0,o),(n.autoClear||v)&&(r.buffers.depth.setTest(!0),r.buffers.depth.setMask(!0),r.buffers.color.setMask(!0),n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil))}function m(_,v){let T=g(v);T&&(T.isCubeTexture||T.mapping===xo)?(u===void 0&&(u=new zt(new fr(1,1,1),new In({name:"BackgroundCubeMaterial",uniforms:vi(qn.backgroundCube.uniforms),vertexShader:qn.backgroundCube.vertexShader,fragmentShader:qn.backgroundCube.fragmentShader,side:Xt,depthTest:!1,depthWrite:!1,fog:!1})),u.geometry.deleteAttribute("normal"),u.geometry.deleteAttribute("uv"),u.onBeforeRender=function(w,C,P){this.matrixWorld.copyPosition(P.matrixWorld)},Object.defineProperty(u.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),i.update(u)),Si.copy(v.backgroundRotation),Si.x*=-1,Si.y*=-1,Si.z*=-1,T.isCubeTexture&&T.isRenderTargetTexture===!1&&(Si.y*=-1,Si.z*=-1),u.material.uniforms.envMap.value=T,u.material.uniforms.flipEnvMap.value=T.isCubeTexture&&T.isRenderTargetTexture===!1?-1:1,u.material.uniforms.backgroundBlurriness.value=v.backgroundBlurriness,u.material.uniforms.backgroundIntensity.value=v.backgroundIntensity,u.material.uniforms.backgroundRotation.value.setFromMatrix4(Qg.makeRotationFromEuler(Si)),u.material.toneMapped=et.getTransfer(T.colorSpace)!==ot,(d!==T||f!==T.version||h!==n.toneMapping)&&(u.material.needsUpdate=!0,d=T,f=T.version,h=n.toneMapping),u.layers.enableAll(),_.unshift(u,u.geometry,u.material,0,0,null)):T&&T.isTexture&&(c===void 0&&(c=new zt(new uo(2,2),new In({name:"BackgroundMaterial",uniforms:vi(qn.background.uniforms),vertexShader:qn.background.vertexShader,fragmentShader:qn.background.fragmentShader,side:lr,depthTest:!1,depthWrite:!1,fog:!1})),c.geometry.deleteAttribute("normal"),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),i.update(c)),c.material.uniforms.t2D.value=T,c.material.uniforms.backgroundIntensity.value=v.backgroundIntensity,c.material.toneMapped=et.getTransfer(T.colorSpace)!==ot,T.matrixAutoUpdate===!0&&T.updateMatrix(),c.material.uniforms.uvTransform.value.copy(T.matrix),(d!==T||f!==T.version||h!==n.toneMapping)&&(c.material.needsUpdate=!0,d=T,f=T.version,h=n.toneMapping),c.layers.enableAll(),_.unshift(c,c.geometry,c.material,0,0,null))}function p(_,v){_.getRGB(Hl,ku(n)),r.buffers.color.setClear(Hl.r,Hl.g,Hl.b,v,o)}function M(){u!==void 0&&(u.geometry.dispose(),u.material.dispose()),c!==void 0&&(c.geometry.dispose(),c.material.dispose())}return{getClearColor:function(){return a},setClearColor:function(_,v=1){a.set(_),l=v,p(a,l)},getClearAlpha:function(){return l},setClearAlpha:function(_){l=_,p(a,l)},render:x,addToRenderList:m,dispose:M}}function tx(n,e){let t=n.getParameter(n.MAX_VERTEX_ATTRIBS),r={},i=f(null),s=i,o=!1;function a(S,E,D,L,U){let O=!1,k=d(L,D,E);s!==k&&(s=k,c(s.object)),O=h(S,L,D,U),O&&g(S,L,D,U),U!==null&&e.update(U,n.ELEMENT_ARRAY_BUFFER),(O||o)&&(o=!1,v(S,E,D,L),U!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,e.get(U).buffer))}function l(){return n.createVertexArray()}function c(S){return n.bindVertexArray(S)}function u(S){return n.deleteVertexArray(S)}function d(S,E,D){let L=D.wireframe===!0,U=r[S.id];U===void 0&&(U={},r[S.id]=U);let O=U[E.id];O===void 0&&(O={},U[E.id]=O);let k=O[L];return k===void 0&&(k=f(l()),O[L]=k),k}function f(S){let E=[],D=[],L=[];for(let U=0;U<t;U++)E[U]=0,D[U]=0,L[U]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:E,enabledAttributes:D,attributeDivisors:L,object:S,attributes:{},index:null}}function h(S,E,D,L){let U=s.attributes,O=E.attributes,k=0,q=D.getAttributes();for(let H in q)if(q[H].location>=0){let ue=U[H],fe=O[H];if(fe===void 0&&(H==="instanceMatrix"&&S.instanceMatrix&&(fe=S.instanceMatrix),H==="instanceColor"&&S.instanceColor&&(fe=S.instanceColor)),ue===void 0||ue.attribute!==fe||fe&&ue.data!==fe.data)return!0;k++}return s.attributesNum!==k||s.index!==L}function g(S,E,D,L){let U={},O=E.attributes,k=0,q=D.getAttributes();for(let H in q)if(q[H].location>=0){let ue=O[H];ue===void 0&&(H==="instanceMatrix"&&S.instanceMatrix&&(ue=S.instanceMatrix),H==="instanceColor"&&S.instanceColor&&(ue=S.instanceColor));let fe={};fe.attribute=ue,ue&&ue.data&&(fe.data=ue.data),U[H]=fe,k++}s.attributes=U,s.attributesNum=k,s.index=L}function x(){let S=s.newAttributes;for(let E=0,D=S.length;E<D;E++)S[E]=0}function m(S){p(S,0)}function p(S,E){let D=s.newAttributes,L=s.enabledAttributes,U=s.attributeDivisors;D[S]=1,L[S]===0&&(n.enableVertexAttribArray(S),L[S]=1),U[S]!==E&&(n.vertexAttribDivisor(S,E),U[S]=E)}function M(){let S=s.newAttributes,E=s.enabledAttributes;for(let D=0,L=E.length;D<L;D++)E[D]!==S[D]&&(n.disableVertexAttribArray(D),E[D]=0)}function _(S,E,D,L,U,O,k){k===!0?n.vertexAttribIPointer(S,E,D,U,O):n.vertexAttribPointer(S,E,D,L,U,O)}function v(S,E,D,L){x();let U=L.attributes,O=D.getAttributes(),k=E.defaultAttributeValues;for(let q in O){let H=O[q];if(H.location>=0){let ne=U[q];if(ne===void 0&&(q==="instanceMatrix"&&S.instanceMatrix&&(ne=S.instanceMatrix),q==="instanceColor"&&S.instanceColor&&(ne=S.instanceColor)),ne!==void 0){let ue=ne.normalized,fe=ne.itemSize,Te=e.get(ne);if(Te===void 0)continue;let De=Te.buffer,X=Te.type,re=Te.bytesPerElement,Se=X===n.INT||X===n.UNSIGNED_INT||ne.gpuType===al;if(ne.isInterleavedBufferAttribute){let oe=ne.data,Pe=oe.stride,Ie=ne.offset;if(oe.isInstancedInterleavedBuffer){for(let Me=0;Me<H.locationSize;Me++)p(H.location+Me,oe.meshPerAttribute);S.isInstancedMesh!==!0&&L._maxInstanceCount===void 0&&(L._maxInstanceCount=oe.meshPerAttribute*oe.count)}else for(let Me=0;Me<H.locationSize;Me++)m(H.location+Me);n.bindBuffer(n.ARRAY_BUFFER,De);for(let Me=0;Me<H.locationSize;Me++)_(H.location+Me,fe/H.locationSize,X,ue,Pe*re,(Ie+fe/H.locationSize*Me)*re,Se)}else{if(ne.isInstancedBufferAttribute){for(let oe=0;oe<H.locationSize;oe++)p(H.location+oe,ne.meshPerAttribute);S.isInstancedMesh!==!0&&L._maxInstanceCount===void 0&&(L._maxInstanceCount=ne.meshPerAttribute*ne.count)}else for(let oe=0;oe<H.locationSize;oe++)m(H.location+oe);n.bindBuffer(n.ARRAY_BUFFER,De);for(let oe=0;oe<H.locationSize;oe++)_(H.location+oe,fe/H.locationSize,X,ue,fe*re,fe/H.locationSize*oe*re,Se)}}else if(k!==void 0){let ue=k[q];if(ue!==void 0)switch(ue.length){case 2:n.vertexAttrib2fv(H.location,ue);break;case 3:n.vertexAttrib3fv(H.location,ue);break;case 4:n.vertexAttrib4fv(H.location,ue);break;default:n.vertexAttrib1fv(H.location,ue)}}}}M()}function T(){P();for(let S in r){let E=r[S];for(let D in E){let L=E[D];for(let U in L)u(L[U].object),delete L[U];delete E[D]}delete r[S]}}function w(S){if(r[S.id]===void 0)return;let E=r[S.id];for(let D in E){let L=E[D];for(let U in L)u(L[U].object),delete L[U];delete E[D]}delete r[S.id]}function C(S){for(let E in r){let D=r[E];if(D[S.id]===void 0)continue;let L=D[S.id];for(let U in L)u(L[U].object),delete L[U];delete D[S.id]}}function P(){y(),o=!0,s!==i&&(s=i,c(s.object))}function y(){i.geometry=null,i.program=null,i.wireframe=!1}return{setup:a,reset:P,resetDefaultState:y,dispose:T,releaseStatesOfGeometry:w,releaseStatesOfProgram:C,initAttributes:x,enableAttribute:m,disableUnusedAttributes:M}}function nx(n,e,t){let r;function i(c){r=c}function s(c,u){n.drawArrays(r,c,u),t.update(u,r,1)}function o(c,u,d){d!==0&&(n.drawArraysInstanced(r,c,u,d),t.update(u,r,d))}function a(c,u,d){if(d===0)return;e.get("WEBGL_multi_draw").multiDrawArraysWEBGL(r,c,0,u,0,d);let h=0;for(let g=0;g<d;g++)h+=u[g];t.update(h,r,1)}function l(c,u,d,f){if(d===0)return;let h=e.get("WEBGL_multi_draw");if(h===null)for(let g=0;g<c.length;g++)o(c[g],u[g],f[g]);else{h.multiDrawArraysInstancedWEBGL(r,c,0,u,0,f,0,d);let g=0;for(let x=0;x<d;x++)g+=u[x]*f[x];t.update(g,r,1)}}this.setMode=i,this.render=s,this.renderInstances=o,this.renderMultiDraw=a,this.renderMultiDrawInstances=l}function rx(n,e,t,r){let i;function s(){if(i!==void 0)return i;if(e.has("EXT_texture_filter_anisotropic")===!0){let C=e.get("EXT_texture_filter_anisotropic");i=n.getParameter(C.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else i=0;return i}function o(C){return!(C!==_n&&r.convert(C)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_FORMAT))}function a(C){let P=C===fs&&(e.has("EXT_color_buffer_half_float")||e.has("EXT_color_buffer_float"));return!(C!==Wn&&r.convert(C)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_TYPE)&&C!==Ln&&!P)}function l(C){if(C==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";C="mediump"}return C==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let c=t.precision!==void 0?t.precision:"highp",u=l(c);u!==c&&(console.warn("THREE.WebGLRenderer:",c,"not supported, using",u,"instead."),c=u);let d=t.logarithmicDepthBuffer===!0,f=t.reverseDepthBuffer===!0&&e.has("EXT_clip_control"),h=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),g=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),x=n.getParameter(n.MAX_TEXTURE_SIZE),m=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),p=n.getParameter(n.MAX_VERTEX_ATTRIBS),M=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),_=n.getParameter(n.MAX_VARYING_VECTORS),v=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),T=g>0,w=n.getParameter(n.MAX_SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:s,getMaxPrecision:l,textureFormatReadable:o,textureTypeReadable:a,precision:c,logarithmicDepthBuffer:d,reverseDepthBuffer:f,maxTextures:h,maxVertexTextures:g,maxTextureSize:x,maxCubemapSize:m,maxAttributes:p,maxVertexUniforms:M,maxVaryings:_,maxFragmentUniforms:v,vertexTextures:T,maxSamples:w}}function ix(n){let e=this,t=null,r=0,i=!1,s=!1,o=new zn,a=new Ge,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(d,f){let h=d.length!==0||f||r!==0||i;return i=f,r=d.length,h},this.beginShadows=function(){s=!0,u(null)},this.endShadows=function(){s=!1},this.setGlobalState=function(d,f){t=u(d,f,0)},this.setState=function(d,f,h){let g=d.clippingPlanes,x=d.clipIntersection,m=d.clipShadows,p=n.get(d);if(!i||g===null||g.length===0||s&&!m)s?u(null):c();else{let M=s?0:r,_=M*4,v=p.clippingState||null;l.value=v,v=u(g,f,_,h);for(let T=0;T!==_;++T)v[T]=t[T];p.clippingState=v,this.numIntersection=x?this.numPlanes:0,this.numPlanes+=M}};function c(){l.value!==t&&(l.value=t,l.needsUpdate=r>0),e.numPlanes=r,e.numIntersection=0}function u(d,f,h,g){let x=d!==null?d.length:0,m=null;if(x!==0){if(m=l.value,g!==!0||m===null){let p=h+x*4,M=f.matrixWorldInverse;a.getNormalMatrix(M),(m===null||m.length<p)&&(m=new Float32Array(p));for(let _=0,v=h;_!==x;++_,v+=4)o.copy(d[_]).applyMatrix4(M,a),o.normal.toArray(m,v),m[v+3]=o.constant}l.value=m,l.needsUpdate=!0}return e.numPlanes=x,e.numIntersection=0,m}}function sx(n){let e=new WeakMap;function t(o,a){return a===il?o.mapping=gi:a===sl&&(o.mapping=xi),o}function r(o){if(o&&o.isTexture){let a=o.mapping;if(a===il||a===sl)if(e.has(o)){let l=e.get(o).texture;return t(l,o.mapping)}else{let l=o.image;if(l&&l.height>0){let c=new Ra(l.height);return c.fromEquirectangularTexture(n,o),e.set(o,c),o.addEventListener("dispose",i),t(c.texture,o.mapping)}else return null}}return o}function i(o){let a=o.target;a.removeEventListener("dispose",i);let l=e.get(a);l!==void 0&&(e.delete(a),l.dispose())}function s(){e=new WeakMap}return{get:r,dispose:s}}var ps=4,Gh=[.125,.215,.35,.446,.526,.582],wi=20,Wu=new mo,Wh=new Je,qu=null,Xu=0,Yu=0,Zu=!1,bi=(1+Math.sqrt(5))/2,hs=1/bi,qh=[new N(-bi,hs,0),new N(bi,hs,0),new N(-hs,0,bi),new N(hs,0,bi),new N(0,bi,-hs),new N(0,bi,hs),new N(-1,1,-1),new N(1,1,-1),new N(-1,1,1),new N(1,1,1)],Wl=class{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(e,t=0,r=.1,i=100){qu=this._renderer.getRenderTarget(),Xu=this._renderer.getActiveCubeFace(),Yu=this._renderer.getActiveMipmapLevel(),Zu=this._renderer.xr.enabled,this._renderer.xr.enabled=!1,this._setSize(256);let s=this._allocateTargets();return s.depthBuffer=!0,this._sceneToCubeUV(e,r,i,s),t>0&&this._blur(s,0,0,t),this._applyPMREM(s),this._cleanup(s),s}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=Zh(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Yh(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodPlanes.length;e++)this._lodPlanes[e].dispose()}_cleanup(e){this._renderer.setRenderTarget(qu,Xu,Yu),this._renderer.xr.enabled=Zu,e.scissorTest=!1,Vl(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===gi||e.mapping===xi?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),qu=this._renderer.getRenderTarget(),Xu=this._renderer.getActiveCubeFace(),Yu=this._renderer.getActiveMipmapLevel(),Zu=this._renderer.xr.enabled,this._renderer.xr.enabled=!1;let r=t||this._allocateTargets();return this._textureToCubeUV(e,r),this._applyPMREM(r),this._cleanup(r),r}_allocateTargets(){let e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,r={magFilter:Rn,minFilter:Rn,generateMipmaps:!1,type:fs,format:_n,colorSpace:ci,depthBuffer:!1},i=Xh(e,t,r);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=Xh(e,t,r);let{_lodMax:s}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=ox(s)),this._blurMaterial=ax(s,e,t)}return i}_compileMaterial(e){let t=new zt(this._lodPlanes[0],e);this._renderer.compile(t,Wu)}_sceneToCubeUV(e,t,r,i){let a=new Qt(90,1,t,r),l=[1,-1,1,1,1,1],c=[1,1,1,-1,-1,-1],u=this._renderer,d=u.autoClear,f=u.toneMapping;u.getClearColor(Wh),u.toneMapping=pr,u.autoClear=!1;let h=new ui({name:"PMREM.Background",side:Xt,depthWrite:!1,depthTest:!1}),g=new zt(new fr,h),x=!1,m=e.background;m?m.isColor&&(h.color.copy(m),e.background=null,x=!0):(h.color.copy(Wh),x=!0);for(let p=0;p<6;p++){let M=p%3;M===0?(a.up.set(0,l[p],0),a.lookAt(c[p],0,0)):M===1?(a.up.set(0,0,l[p]),a.lookAt(0,c[p],0)):(a.up.set(0,l[p],0),a.lookAt(0,0,c[p]));let _=this._cubeSize;Vl(i,M*_,p>2?_:0,_,_),u.setRenderTarget(i),x&&u.render(g,a),u.render(e,a)}g.geometry.dispose(),g.material.dispose(),u.toneMapping=f,u.autoClear=d,e.background=m}_textureToCubeUV(e,t){let r=this._renderer,i=e.mapping===gi||e.mapping===xi;i?(this._cubemapMaterial===null&&(this._cubemapMaterial=Zh()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=Yh());let s=i?this._cubemapMaterial:this._equirectMaterial,o=new zt(this._lodPlanes[0],s),a=s.uniforms;a.envMap.value=e;let l=this._cubeSize;Vl(t,0,0,3*l,2*l),r.setRenderTarget(t),r.render(o,Wu)}_applyPMREM(e){let t=this._renderer,r=t.autoClear;t.autoClear=!1;let i=this._lodPlanes.length;for(let s=1;s<i;s++){let o=Math.sqrt(this._sigmas[s]*this._sigmas[s]-this._sigmas[s-1]*this._sigmas[s-1]),a=qh[(i-s-1)%qh.length];this._blur(e,s-1,s,o,a)}t.autoClear=r}_blur(e,t,r,i,s){let o=this._pingPongRenderTarget;this._halfBlur(e,o,t,r,i,"latitudinal",s),this._halfBlur(o,e,r,r,i,"longitudinal",s)}_halfBlur(e,t,r,i,s,o,a){let l=this._renderer,c=this._blurMaterial;o!=="latitudinal"&&o!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");let u=3,d=new zt(this._lodPlanes[i],c),f=c.uniforms,h=this._sizeLods[r]-1,g=isFinite(s)?Math.PI/(2*h):2*Math.PI/(2*wi-1),x=s/g,m=isFinite(s)?1+Math.floor(u*x):wi;m>wi&&console.warn(`sigmaRadians, ${s}, is too large and will clip, as it requested ${m} samples when the maximum is set to ${wi}`);let p=[],M=0;for(let C=0;C<wi;++C){let P=C/x,y=Math.exp(-P*P/2);p.push(y),C===0?M+=y:C<m&&(M+=2*y)}for(let C=0;C<p.length;C++)p[C]=p[C]/M;f.envMap.value=e.texture,f.samples.value=m,f.weights.value=p,f.latitudinal.value=o==="latitudinal",a&&(f.poleAxis.value=a);let{_lodMax:_}=this;f.dTheta.value=g,f.mipInt.value=_-r;let v=this._sizeLods[i],T=3*v*(i>_-ps?i-_+ps:0),w=4*(this._cubeSize-v);Vl(t,T,w,3*v,2*v),l.setRenderTarget(t),l.render(d,Wu)}};function ox(n){let e=[],t=[],r=[],i=n,s=n-ps+1+Gh.length;for(let o=0;o<s;o++){let a=Math.pow(2,i);t.push(a);let l=1/a;o>n-ps?l=Gh[o-n+ps-1]:o===0&&(l=0),r.push(l);let c=1/(a-2),u=-c,d=1+c,f=[u,u,d,u,d,d,u,u,d,d,u,d],h=6,g=6,x=3,m=2,p=1,M=new Float32Array(x*g*h),_=new Float32Array(m*g*h),v=new Float32Array(p*g*h);for(let w=0;w<h;w++){let C=w%3*2/3-1,P=w>2?0:-1,y=[C,P,0,C+2/3,P,0,C+2/3,P+1,0,C,P,0,C+2/3,P+1,0,C,P+1,0];M.set(y,x*g*w),_.set(f,m*g*w);let S=[w,w,w,w,w,w];v.set(S,p*g*w)}let T=new nn;T.setAttribute("position",new kt(M,x)),T.setAttribute("uv",new kt(_,m)),T.setAttribute("faceIndex",new kt(v,p)),e.push(T),i>ps&&i--}return{lodPlanes:e,sizeLods:t,sigmas:r}}function Xh(n,e,t){let r=new Vn(n,e,t);return r.texture.mapping=xo,r.texture.name="PMREM.cubeUv",r.scissorTest=!0,r}function Vl(n,e,t,r,i){n.viewport.set(e,t,r,i),n.scissor.set(e,t,r,i)}function ax(n,e,t){let r=new Float32Array(wi),i=new N(0,1,0);return new In({name:"SphericalGaussianBlur",defines:{n:wi,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${n}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:r},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:i}},vertexShader:sf(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform int samples;
			uniform float weights[ n ];
			uniform bool latitudinal;
			uniform float dTheta;
			uniform float mipInt;
			uniform vec3 poleAxis;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			vec3 getSample( float theta, vec3 axis ) {

				float cosTheta = cos( theta );
				// Rodrigues' axis-angle rotation
				vec3 sampleDirection = vOutputDirection * cosTheta
					+ cross( axis, vOutputDirection ) * sin( theta )
					+ axis * dot( axis, vOutputDirection ) * ( 1.0 - cosTheta );

				return bilinearCubeUV( envMap, sampleDirection, mipInt );

			}

			void main() {

				vec3 axis = latitudinal ? poleAxis : cross( poleAxis, vOutputDirection );

				if ( all( equal( axis, vec3( 0.0 ) ) ) ) {

					axis = vec3( vOutputDirection.z, 0.0, - vOutputDirection.x );

				}

				axis = normalize( axis );

				gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 );
				gl_FragColor.rgb += weights[ 0 ] * getSample( 0.0, axis );

				for ( int i = 1; i < n; i++ ) {

					if ( i >= samples ) {

						break;

					}

					float theta = dTheta * float( i );
					gl_FragColor.rgb += weights[ i ] * getSample( -1.0 * theta, axis );
					gl_FragColor.rgb += weights[ i ] * getSample( theta, axis );

				}

			}
		`,blending:hr,depthTest:!1,depthWrite:!1})}function Yh(){return new In({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:sf(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;

			#include <common>

			void main() {

				vec3 outputDirection = normalize( vOutputDirection );
				vec2 uv = equirectUv( outputDirection );

				gl_FragColor = vec4( texture2D ( envMap, uv ).rgb, 1.0 );

			}
		`,blending:hr,depthTest:!1,depthWrite:!1})}function Zh(){return new In({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:sf(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:hr,depthTest:!1,depthWrite:!1})}function sf(){return`

		precision mediump float;
		precision mediump int;

		attribute float faceIndex;

		varying vec3 vOutputDirection;

		// RH coordinate system; PMREM face-indexing convention
		vec3 getDirection( vec2 uv, float face ) {

			uv = 2.0 * uv - 1.0;

			vec3 direction = vec3( uv, 1.0 );

			if ( face == 0.0 ) {

				direction = direction.zyx; // ( 1, v, u ) pos x

			} else if ( face == 1.0 ) {

				direction = direction.xzy;
				direction.xz *= -1.0; // ( -u, 1, -v ) pos y

			} else if ( face == 2.0 ) {

				direction.x *= -1.0; // ( -u, v, 1 ) pos z

			} else if ( face == 3.0 ) {

				direction = direction.zyx;
				direction.xz *= -1.0; // ( -1, v, -u ) neg x

			} else if ( face == 4.0 ) {

				direction = direction.xzy;
				direction.xy *= -1.0; // ( -u, -1, v ) neg y

			} else if ( face == 5.0 ) {

				direction.z *= -1.0; // ( u, v, -1 ) neg z

			}

			return direction;

		}

		void main() {

			vOutputDirection = getDirection( uv, faceIndex );
			gl_Position = vec4( position, 1.0 );

		}
	`}function lx(n){let e=new WeakMap,t=null;function r(a){if(a&&a.isTexture){let l=a.mapping,c=l===il||l===sl,u=l===gi||l===xi;if(c||u){let d=e.get(a),f=d!==void 0?d.texture.pmremVersion:0;if(a.isRenderTargetTexture&&a.pmremVersion!==f)return t===null&&(t=new Wl(n)),d=c?t.fromEquirectangular(a,d):t.fromCubemap(a,d),d.texture.pmremVersion=a.pmremVersion,e.set(a,d),d.texture;if(d!==void 0)return d.texture;{let h=a.image;return c&&h&&h.height>0||u&&h&&i(h)?(t===null&&(t=new Wl(n)),d=c?t.fromEquirectangular(a):t.fromCubemap(a),d.texture.pmremVersion=a.pmremVersion,e.set(a,d),a.addEventListener("dispose",s),d.texture):null}}}return a}function i(a){let l=0,c=6;for(let u=0;u<c;u++)a[u]!==void 0&&l++;return l===c}function s(a){let l=a.target;l.removeEventListener("dispose",s);let c=e.get(l);c!==void 0&&(e.delete(l),c.dispose())}function o(){e=new WeakMap,t!==null&&(t.dispose(),t=null)}return{get:r,dispose:o}}function cx(n){let e={};function t(r){if(e[r]!==void 0)return e[r];let i;switch(r){case"WEBGL_depth_texture":i=n.getExtension("WEBGL_depth_texture")||n.getExtension("MOZ_WEBGL_depth_texture")||n.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":i=n.getExtension("EXT_texture_filter_anisotropic")||n.getExtension("MOZ_EXT_texture_filter_anisotropic")||n.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":i=n.getExtension("WEBGL_compressed_texture_s3tc")||n.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":i=n.getExtension("WEBGL_compressed_texture_pvrtc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:i=n.getExtension(r)}return e[r]=i,i}return{has:function(r){return t(r)!==null},init:function(){t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance"),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture"),t("WEBGL_render_shared_exponent")},get:function(r){let i=t(r);return i===null&&yi("THREE.WebGLRenderer: "+r+" extension not supported."),i}}}function ux(n,e,t,r){let i={},s=new WeakMap;function o(d){let f=d.target;f.index!==null&&e.remove(f.index);for(let g in f.attributes)e.remove(f.attributes[g]);f.removeEventListener("dispose",o),delete i[f.id];let h=s.get(f);h&&(e.remove(h),s.delete(f)),r.releaseStatesOfGeometry(f),f.isInstancedBufferGeometry===!0&&delete f._maxInstanceCount,t.memory.geometries--}function a(d,f){return i[f.id]===!0||(f.addEventListener("dispose",o),i[f.id]=!0,t.memory.geometries++),f}function l(d){let f=d.attributes;for(let h in f)e.update(f[h],n.ARRAY_BUFFER)}function c(d){let f=[],h=d.index,g=d.attributes.position,x=0;if(h!==null){let M=h.array;x=h.version;for(let _=0,v=M.length;_<v;_+=3){let T=M[_+0],w=M[_+1],C=M[_+2];f.push(T,w,w,C,C,T)}}else if(g!==void 0){let M=g.array;x=g.version;for(let _=0,v=M.length/3-1;_<v;_+=3){let T=_+0,w=_+1,C=_+2;f.push(T,w,w,C,C,T)}}else return;let m=new(Ou(f)?Ks:$s)(f,1);m.version=x;let p=s.get(d);p&&e.remove(p),s.set(d,m)}function u(d){let f=s.get(d);if(f){let h=d.index;h!==null&&f.version<h.version&&c(d)}else c(d);return s.get(d)}return{get:a,update:l,getWireframeAttribute:u}}function fx(n,e,t){let r;function i(f){r=f}let s,o;function a(f){s=f.type,o=f.bytesPerElement}function l(f,h){n.drawElements(r,h,s,f*o),t.update(h,r,1)}function c(f,h,g){g!==0&&(n.drawElementsInstanced(r,h,s,f*o,g),t.update(h,r,g))}function u(f,h,g){if(g===0)return;e.get("WEBGL_multi_draw").multiDrawElementsWEBGL(r,h,0,s,f,0,g);let m=0;for(let p=0;p<g;p++)m+=h[p];t.update(m,r,1)}function d(f,h,g,x){if(g===0)return;let m=e.get("WEBGL_multi_draw");if(m===null)for(let p=0;p<f.length;p++)c(f[p]/o,h[p],x[p]);else{m.multiDrawElementsInstancedWEBGL(r,h,0,s,f,0,x,0,g);let p=0;for(let M=0;M<g;M++)p+=h[M]*x[M];t.update(p,r,1)}}this.setMode=i,this.setIndex=a,this.render=l,this.renderInstances=c,this.renderMultiDraw=u,this.renderMultiDrawInstances=d}function dx(n){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function r(s,o,a){switch(t.calls++,o){case n.TRIANGLES:t.triangles+=a*(s/3);break;case n.LINES:t.lines+=a*(s/2);break;case n.LINE_STRIP:t.lines+=a*(s-1);break;case n.LINE_LOOP:t.lines+=a*s;break;case n.POINTS:t.points+=a*s;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",o);break}}function i(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:i,update:r}}function hx(n,e,t){let r=new WeakMap,i=new mt;function s(o,a,l){let c=o.morphTargetInfluences,u=a.morphAttributes.position||a.morphAttributes.normal||a.morphAttributes.color,d=u!==void 0?u.length:0,f=r.get(a);if(f===void 0||f.count!==d){let y=function(){C.dispose(),r.delete(a),a.removeEventListener("dispose",y)};f!==void 0&&f.texture.dispose();let h=a.morphAttributes.position!==void 0,g=a.morphAttributes.normal!==void 0,x=a.morphAttributes.color!==void 0,m=a.morphAttributes.position||[],p=a.morphAttributes.normal||[],M=a.morphAttributes.color||[],_=0;h===!0&&(_=1),g===!0&&(_=2),x===!0&&(_=3);let v=a.attributes.position.count*_,T=1;v>e.maxTextureSize&&(T=Math.ceil(v/e.maxTextureSize),v=e.maxTextureSize);let w=new Float32Array(v*T*4*d),C=new Zs(w,v,T,d);C.type=Ln,C.needsUpdate=!0;let P=_*4;for(let S=0;S<d;S++){let E=m[S],D=p[S],L=M[S],U=v*T*4*S;for(let O=0;O<E.count;O++){let k=O*P;h===!0&&(i.fromBufferAttribute(E,O),w[U+k+0]=i.x,w[U+k+1]=i.y,w[U+k+2]=i.z,w[U+k+3]=0),g===!0&&(i.fromBufferAttribute(D,O),w[U+k+4]=i.x,w[U+k+5]=i.y,w[U+k+6]=i.z,w[U+k+7]=0),x===!0&&(i.fromBufferAttribute(L,O),w[U+k+8]=i.x,w[U+k+9]=i.y,w[U+k+10]=i.z,w[U+k+11]=L.itemSize===4?i.w:1)}}f={count:d,texture:C,size:new de(v,T)},r.set(a,f),a.addEventListener("dispose",y)}if(o.isInstancedMesh===!0&&o.morphTexture!==null)l.getUniforms().setValue(n,"morphTexture",o.morphTexture,t);else{let h=0;for(let x=0;x<c.length;x++)h+=c[x];let g=a.morphTargetsRelative?1:1-h;l.getUniforms().setValue(n,"morphTargetBaseInfluence",g),l.getUniforms().setValue(n,"morphTargetInfluences",c)}l.getUniforms().setValue(n,"morphTargetsTexture",f.texture,t),l.getUniforms().setValue(n,"morphTargetsTextureSize",f.size)}return{update:s}}function px(n,e,t,r){let i=new WeakMap;function s(l){let c=r.render.frame,u=l.geometry,d=e.get(l,u);if(i.get(d)!==c&&(e.update(d),i.set(d,c)),l.isInstancedMesh&&(l.hasEventListener("dispose",a)===!1&&l.addEventListener("dispose",a),i.get(l)!==c&&(t.update(l.instanceMatrix,n.ARRAY_BUFFER),l.instanceColor!==null&&t.update(l.instanceColor,n.ARRAY_BUFFER),i.set(l,c))),l.isSkinnedMesh){let f=l.skeleton;i.get(f)!==c&&(f.update(),i.set(f,c))}return d}function o(){i=new WeakMap}function a(l){let c=l.target;c.removeEventListener("dispose",a),t.remove(c.instanceMatrix),c.instanceColor!==null&&t.remove(c.instanceColor)}return{update:s,dispose:o}}var hp=new tn,Jh=new Qs(1,1),pp=new Zs,mp=new Ta,gp=new js,$h=[],Kh=[],jh=new Float32Array(16),Qh=new Float32Array(9),ep=new Float32Array(4);function gs(n,e,t){let r=n[0];if(r<=0||r>0)return n;let i=e*t,s=$h[i];if(s===void 0&&(s=new Float32Array(i),$h[i]=s),e!==0){r.toArray(s,0);for(let o=1,a=0;o!==e;++o)a+=t,n[o].toArray(s,a)}return s}function Tt(n,e){if(n.length!==e.length)return!1;for(let t=0,r=n.length;t<r;t++)if(n[t]!==e[t])return!1;return!0}function Et(n,e){for(let t=0,r=e.length;t<r;t++)n[t]=e[t]}function Xl(n,e){let t=Kh[e];t===void 0&&(t=new Int32Array(e),Kh[e]=t);for(let r=0;r!==e;++r)t[r]=n.allocateTextureUnit();return t}function mx(n,e){let t=this.cache;t[0]!==e&&(n.uniform1f(this.addr,e),t[0]=e)}function gx(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Tt(t,e))return;n.uniform2fv(this.addr,e),Et(t,e)}}function xx(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(n.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(Tt(t,e))return;n.uniform3fv(this.addr,e),Et(t,e)}}function _x(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Tt(t,e))return;n.uniform4fv(this.addr,e),Et(t,e)}}function yx(n,e){let t=this.cache,r=e.elements;if(r===void 0){if(Tt(t,e))return;n.uniformMatrix2fv(this.addr,!1,e),Et(t,e)}else{if(Tt(t,r))return;ep.set(r),n.uniformMatrix2fv(this.addr,!1,ep),Et(t,r)}}function vx(n,e){let t=this.cache,r=e.elements;if(r===void 0){if(Tt(t,e))return;n.uniformMatrix3fv(this.addr,!1,e),Et(t,e)}else{if(Tt(t,r))return;Qh.set(r),n.uniformMatrix3fv(this.addr,!1,Qh),Et(t,r)}}function Sx(n,e){let t=this.cache,r=e.elements;if(r===void 0){if(Tt(t,e))return;n.uniformMatrix4fv(this.addr,!1,e),Et(t,e)}else{if(Tt(t,r))return;jh.set(r),n.uniformMatrix4fv(this.addr,!1,jh),Et(t,r)}}function Mx(n,e){let t=this.cache;t[0]!==e&&(n.uniform1i(this.addr,e),t[0]=e)}function bx(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Tt(t,e))return;n.uniform2iv(this.addr,e),Et(t,e)}}function wx(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Tt(t,e))return;n.uniform3iv(this.addr,e),Et(t,e)}}function Ax(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Tt(t,e))return;n.uniform4iv(this.addr,e),Et(t,e)}}function Tx(n,e){let t=this.cache;t[0]!==e&&(n.uniform1ui(this.addr,e),t[0]=e)}function Ex(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Tt(t,e))return;n.uniform2uiv(this.addr,e),Et(t,e)}}function Cx(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Tt(t,e))return;n.uniform3uiv(this.addr,e),Et(t,e)}}function Rx(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Tt(t,e))return;n.uniform4uiv(this.addr,e),Et(t,e)}}function Px(n,e,t){let r=this.cache,i=t.allocateTextureUnit();r[0]!==i&&(n.uniform1i(this.addr,i),r[0]=i);let s;this.type===n.SAMPLER_2D_SHADOW?(Jh.compareFunction=Nu,s=Jh):s=hp,t.setTexture2D(e||s,i)}function Ix(n,e,t){let r=this.cache,i=t.allocateTextureUnit();r[0]!==i&&(n.uniform1i(this.addr,i),r[0]=i),t.setTexture3D(e||mp,i)}function Lx(n,e,t){let r=this.cache,i=t.allocateTextureUnit();r[0]!==i&&(n.uniform1i(this.addr,i),r[0]=i),t.setTextureCube(e||gp,i)}function Dx(n,e,t){let r=this.cache,i=t.allocateTextureUnit();r[0]!==i&&(n.uniform1i(this.addr,i),r[0]=i),t.setTexture2DArray(e||pp,i)}function Ux(n){switch(n){case 5126:return mx;case 35664:return gx;case 35665:return xx;case 35666:return _x;case 35674:return yx;case 35675:return vx;case 35676:return Sx;case 5124:case 35670:return Mx;case 35667:case 35671:return bx;case 35668:case 35672:return wx;case 35669:case 35673:return Ax;case 5125:return Tx;case 36294:return Ex;case 36295:return Cx;case 36296:return Rx;case 35678:case 36198:case 36298:case 36306:case 35682:return Px;case 35679:case 36299:case 36307:return Ix;case 35680:case 36300:case 36308:case 36293:return Lx;case 36289:case 36303:case 36311:case 36292:return Dx}}function Fx(n,e){n.uniform1fv(this.addr,e)}function Nx(n,e){let t=gs(e,this.size,2);n.uniform2fv(this.addr,t)}function Bx(n,e){let t=gs(e,this.size,3);n.uniform3fv(this.addr,t)}function Ox(n,e){let t=gs(e,this.size,4);n.uniform4fv(this.addr,t)}function kx(n,e){let t=gs(e,this.size,4);n.uniformMatrix2fv(this.addr,!1,t)}function zx(n,e){let t=gs(e,this.size,9);n.uniformMatrix3fv(this.addr,!1,t)}function Hx(n,e){let t=gs(e,this.size,16);n.uniformMatrix4fv(this.addr,!1,t)}function Vx(n,e){n.uniform1iv(this.addr,e)}function Gx(n,e){n.uniform2iv(this.addr,e)}function Wx(n,e){n.uniform3iv(this.addr,e)}function qx(n,e){n.uniform4iv(this.addr,e)}function Xx(n,e){n.uniform1uiv(this.addr,e)}function Yx(n,e){n.uniform2uiv(this.addr,e)}function Zx(n,e){n.uniform3uiv(this.addr,e)}function Jx(n,e){n.uniform4uiv(this.addr,e)}function $x(n,e,t){let r=this.cache,i=e.length,s=Xl(t,i);Tt(r,s)||(n.uniform1iv(this.addr,s),Et(r,s));for(let o=0;o!==i;++o)t.setTexture2D(e[o]||hp,s[o])}function Kx(n,e,t){let r=this.cache,i=e.length,s=Xl(t,i);Tt(r,s)||(n.uniform1iv(this.addr,s),Et(r,s));for(let o=0;o!==i;++o)t.setTexture3D(e[o]||mp,s[o])}function jx(n,e,t){let r=this.cache,i=e.length,s=Xl(t,i);Tt(r,s)||(n.uniform1iv(this.addr,s),Et(r,s));for(let o=0;o!==i;++o)t.setTextureCube(e[o]||gp,s[o])}function Qx(n,e,t){let r=this.cache,i=e.length,s=Xl(t,i);Tt(r,s)||(n.uniform1iv(this.addr,s),Et(r,s));for(let o=0;o!==i;++o)t.setTexture2DArray(e[o]||pp,s[o])}function e2(n){switch(n){case 5126:return Fx;case 35664:return Nx;case 35665:return Bx;case 35666:return Ox;case 35674:return kx;case 35675:return zx;case 35676:return Hx;case 5124:case 35670:return Vx;case 35667:case 35671:return Gx;case 35668:case 35672:return Wx;case 35669:case 35673:return qx;case 5125:return Xx;case 36294:return Yx;case 36295:return Zx;case 36296:return Jx;case 35678:case 36198:case 36298:case 36306:case 35682:return $x;case 35679:case 36299:case 36307:return Kx;case 35680:case 36300:case 36308:case 36293:return jx;case 36289:case 36303:case 36311:case 36292:return Qx}}var $u=class{constructor(e,t,r){this.id=e,this.addr=r,this.cache=[],this.type=t.type,this.setValue=Ux(t.type)}},Ku=class{constructor(e,t,r){this.id=e,this.addr=r,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=e2(t.type)}},ju=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,r){let i=this.seq;for(let s=0,o=i.length;s!==o;++s){let a=i[s];a.setValue(e,t[a.id],r)}}},Ju=/(\w+)(\])?(\[|\.)?/g;function tp(n,e){n.seq.push(e),n.map[e.id]=e}function t2(n,e,t){let r=n.name,i=r.length;for(Ju.lastIndex=0;;){let s=Ju.exec(r),o=Ju.lastIndex,a=s[1],l=s[2]==="]",c=s[3];if(l&&(a=a|0),c===void 0||c==="["&&o+2===i){tp(t,c===void 0?new $u(a,n,e):new Ku(a,n,e));break}else{let d=t.map[a];d===void 0&&(d=new ju(a),tp(t,d)),t=d}}}var ms=class{constructor(e,t){this.seq=[],this.map={};let r=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let i=0;i<r;++i){let s=e.getActiveUniform(t,i),o=e.getUniformLocation(t,s.name);t2(s,o,this)}}setValue(e,t,r,i){let s=this.map[t];s!==void 0&&s.setValue(e,r,i)}setOptional(e,t,r){let i=t[r];i!==void 0&&this.setValue(e,r,i)}static upload(e,t,r,i){for(let s=0,o=t.length;s!==o;++s){let a=t[s],l=r[a.id];l.needsUpdate!==!1&&a.setValue(e,l.value,i)}}static seqWithValue(e,t){let r=[];for(let i=0,s=e.length;i!==s;++i){let o=e[i];o.id in t&&r.push(o)}return r}};function np(n,e,t){let r=n.createShader(e);return n.shaderSource(r,t),n.compileShader(r),r}var n2=37297,r2=0;function i2(n,e){let t=n.split(`
`),r=[],i=Math.max(e-6,0),s=Math.min(e+6,t.length);for(let o=i;o<s;o++){let a=o+1;r.push(`${a===e?">":" "} ${a}: ${t[o]}`)}return r.join(`
`)}var rp=new Ge;function s2(n){et._getMatrix(rp,et.workingColorSpace,n);let e=`mat3( ${rp.elements.map(t=>t.toFixed(4))} )`;switch(et.getTransfer(n)){case Ws:return[e,"LinearTransferOETF"];case ot:return[e,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space: ",n),[e,"LinearTransferOETF"]}}function ip(n,e,t){let r=n.getShaderParameter(e,n.COMPILE_STATUS),i=n.getShaderInfoLog(e).trim();if(r&&i==="")return"";let s=/ERROR: 0:(\d+)/.exec(i);if(s){let o=parseInt(s[1]);return t.toUpperCase()+`

`+i+`

`+i2(n.getShaderSource(e),o)}else return i}function o2(n,e){let t=s2(e);return[`vec4 ${n}( vec4 value ) {`,`	return ${t[1]}( vec4( value.rgb * ${t[0]}, value.a ) );`,"}"].join(`
`)}function a2(n,e){let t;switch(e){case mh:t="Linear";break;case gh:t="Reinhard";break;case xh:t="Cineon";break;case _h:t="ACESFilmic";break;case vh:t="AgX";break;case Sh:t="Neutral";break;case yh:t="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",e),t="Linear"}return"vec3 "+n+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}var Gl=new N;function l2(){et.getLuminanceCoefficients(Gl);let n=Gl.x.toFixed(4),e=Gl.y.toFixed(4),t=Gl.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${n}, ${e}, ${t} );`,"	return dot( weights, rgb );","}"].join(`
`)}function c2(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",n.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(wo).join(`
`)}function u2(n){let e=[];for(let t in n){let r=n[t];r!==!1&&e.push("#define "+t+" "+r)}return e.join(`
`)}function f2(n,e){let t={},r=n.getProgramParameter(e,n.ACTIVE_ATTRIBUTES);for(let i=0;i<r;i++){let s=n.getActiveAttrib(e,i),o=s.name,a=1;s.type===n.FLOAT_MAT2&&(a=2),s.type===n.FLOAT_MAT3&&(a=3),s.type===n.FLOAT_MAT4&&(a=4),t[o]={type:s.type,location:n.getAttribLocation(e,o),locationSize:a}}return t}function wo(n){return n!==""}function sp(n,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return n.replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function op(n,e){return n.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var d2=/^[ \t]*#include +<([\w\d./]+)>/gm;function Qu(n){return n.replace(d2,p2)}var h2=new Map;function p2(n,e){let t=Ye[e];if(t===void 0){let r=h2.get(e);if(r!==void 0)t=Ye[r],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,r);else throw new Error("Can not resolve #include <"+e+">")}return Qu(t)}var m2=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function ap(n){return n.replace(m2,g2)}function g2(n,e,t,r){let i="";for(let s=parseInt(e);s<parseInt(t);s++)i+=r.replace(/\[\s*i\s*\]/g,"[ "+s+" ]").replace(/UNROLLED_LOOP_INDEX/g,s);return i}function lp(n){let e=`precision ${n.precision} float;
	precision ${n.precision} int;
	precision ${n.precision} sampler2D;
	precision ${n.precision} samplerCube;
	precision ${n.precision} sampler3D;
	precision ${n.precision} sampler2DArray;
	precision ${n.precision} sampler2DShadow;
	precision ${n.precision} samplerCubeShadow;
	precision ${n.precision} sampler2DArrayShadow;
	precision ${n.precision} isampler2D;
	precision ${n.precision} isampler3D;
	precision ${n.precision} isamplerCube;
	precision ${n.precision} isampler2DArray;
	precision ${n.precision} usampler2D;
	precision ${n.precision} usampler3D;
	precision ${n.precision} usamplerCube;
	precision ${n.precision} usampler2DArray;
	`;return n.precision==="highp"?e+=`
#define HIGH_PRECISION`:n.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:n.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}function x2(n){let e="SHADOWMAP_TYPE_BASIC";return n.shadowMapType===Su?e="SHADOWMAP_TYPE_PCF":n.shadowMapType===Zd?e="SHADOWMAP_TYPE_PCF_SOFT":n.shadowMapType===Gn&&(e="SHADOWMAP_TYPE_VSM"),e}function _2(n){let e="ENVMAP_TYPE_CUBE";if(n.envMap)switch(n.envMapMode){case gi:case xi:e="ENVMAP_TYPE_CUBE";break;case xo:e="ENVMAP_TYPE_CUBE_UV";break}return e}function y2(n){let e="ENVMAP_MODE_REFLECTION";return n.envMap&&n.envMapMode===xi&&(e="ENVMAP_MODE_REFRACTION"),e}function v2(n){let e="ENVMAP_BLENDING_NONE";if(n.envMap)switch(n.combine){case rl:e="ENVMAP_BLENDING_MULTIPLY";break;case hh:e="ENVMAP_BLENDING_MIX";break;case ph:e="ENVMAP_BLENDING_ADD";break}return e}function S2(n){let e=n.envMapCubeUVHeight;if(e===null)return null;let t=Math.log2(e)-2,r=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),112)),texelHeight:r,maxMip:t}}function M2(n,e,t,r){let i=n.getContext(),s=t.defines,o=t.vertexShader,a=t.fragmentShader,l=x2(t),c=_2(t),u=y2(t),d=v2(t),f=S2(t),h=c2(t),g=u2(s),x=i.createProgram(),m,p,M=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(m=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,g].filter(wo).join(`
`),m.length>0&&(m+=`
`),p=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,g].filter(wo).join(`
`),p.length>0&&(p+=`
`)):(m=[lp(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,g,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.batchingColor?"#define USE_BATCHING_COLOR":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.instancingMorph?"#define USE_INSTANCING_MORPH":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+u:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.reverseDepthBuffer?"#define USE_REVERSEDEPTHBUF":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(wo).join(`
`),p=[lp(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,g,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.envMap?"#define "+u:"",t.envMap?"#define "+d:"",f?"#define CUBEUV_TEXEL_WIDTH "+f.texelWidth:"",f?"#define CUBEUV_TEXEL_HEIGHT "+f.texelHeight:"",f?"#define CUBEUV_MAX_MIP "+f.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.dispersion?"#define USE_DISPERSION":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor||t.batchingColor?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.reverseDepthBuffer?"#define USE_REVERSEDEPTHBUF":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==pr?"#define TONE_MAPPING":"",t.toneMapping!==pr?Ye.tonemapping_pars_fragment:"",t.toneMapping!==pr?a2("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",Ye.colorspace_pars_fragment,o2("linearToOutputTexel",t.outputColorSpace),l2(),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(wo).join(`
`)),o=Qu(o),o=sp(o,t),o=op(o,t),a=Qu(a),a=sp(a,t),a=op(a,t),o=ap(o),a=ap(a),t.isRawShaderMaterial!==!0&&(M=`#version 300 es
`,m=[h,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+m,p=["#define varying in",t.glslVersion===Bu?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===Bu?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+p);let _=M+m+o,v=M+p+a,T=np(i,i.VERTEX_SHADER,_),w=np(i,i.FRAGMENT_SHADER,v);i.attachShader(x,T),i.attachShader(x,w),t.index0AttributeName!==void 0?i.bindAttribLocation(x,0,t.index0AttributeName):t.morphTargets===!0&&i.bindAttribLocation(x,0,"position"),i.linkProgram(x);function C(E){if(n.debug.checkShaderErrors){let D=i.getProgramInfoLog(x).trim(),L=i.getShaderInfoLog(T).trim(),U=i.getShaderInfoLog(w).trim(),O=!0,k=!0;if(i.getProgramParameter(x,i.LINK_STATUS)===!1)if(O=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(i,x,T,w);else{let q=ip(i,T,"vertex"),H=ip(i,w,"fragment");console.error("THREE.WebGLProgram: Shader Error "+i.getError()+" - VALIDATE_STATUS "+i.getProgramParameter(x,i.VALIDATE_STATUS)+`

Material Name: `+E.name+`
Material Type: `+E.type+`

Program Info Log: `+D+`
`+q+`
`+H)}else D!==""?console.warn("THREE.WebGLProgram: Program Info Log:",D):(L===""||U==="")&&(k=!1);k&&(E.diagnostics={runnable:O,programLog:D,vertexShader:{log:L,prefix:m},fragmentShader:{log:U,prefix:p}})}i.deleteShader(T),i.deleteShader(w),P=new ms(i,x),y=f2(i,x)}let P;this.getUniforms=function(){return P===void 0&&C(this),P};let y;this.getAttributes=function(){return y===void 0&&C(this),y};let S=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return S===!1&&(S=i.getProgramParameter(x,n2)),S},this.destroy=function(){r.releaseStatesOfProgram(this),i.deleteProgram(x),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=r2++,this.cacheKey=e,this.usedTimes=1,this.program=x,this.vertexShader=T,this.fragmentShader=w,this}var b2=0,ef=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e){let t=e.vertexShader,r=e.fragmentShader,i=this._getShaderStage(t),s=this._getShaderStage(r),o=this._getShaderCacheForMaterial(e);return o.has(i)===!1&&(o.add(i),i.usedTimes++),o.has(s)===!1&&(o.add(s),s.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let r of t)r.usedTimes--,r.usedTimes===0&&this.shaderCache.delete(r.code);return this.materialCache.delete(e),this}getVertexShaderID(e){return this._getShaderStage(e.vertexShader).id}getFragmentShaderID(e){return this._getShaderStage(e.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,r=t.get(e);return r===void 0&&(r=new Set,t.set(e,r)),r}_getShaderStage(e){let t=this.shaderCache,r=t.get(e);return r===void 0&&(r=new tf(e),t.set(e,r)),r}},tf=class{constructor(e){this.id=b2++,this.code=e,this.usedTimes=0}};function w2(n,e,t,r,i,s,o){let a=new Js,l=new ef,c=new Set,u=[],d=i.logarithmicDepthBuffer,f=i.vertexTextures,h=i.precision,g={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function x(y){return c.add(y),y===0?"uv":`uv${y}`}function m(y,S,E,D,L){let U=D.fog,O=L.geometry,k=y.isMeshStandardMaterial?D.environment:null,q=(y.isMeshStandardMaterial?t:e).get(y.envMap||k),H=q&&q.mapping===xo?q.image.height:null,ne=g[y.type];y.precision!==null&&(h=i.getMaxPrecision(y.precision),h!==y.precision&&console.warn("THREE.WebGLProgram.getParameters:",y.precision,"not supported, using",h,"instead."));let ue=O.morphAttributes.position||O.morphAttributes.normal||O.morphAttributes.color,fe=ue!==void 0?ue.length:0,Te=0;O.morphAttributes.position!==void 0&&(Te=1),O.morphAttributes.normal!==void 0&&(Te=2),O.morphAttributes.color!==void 0&&(Te=3);let De,X,re,Se;if(ne){let st=qn[ne];De=st.vertexShader,X=st.fragmentShader}else De=y.vertexShader,X=y.fragmentShader,l.update(y),re=l.getVertexShaderID(y),Se=l.getFragmentShaderID(y);let oe=n.getRenderTarget(),Pe=n.state.buffers.depth.getReversed(),Ie=L.isInstancedMesh===!0,Me=L.isBatchedMesh===!0,Oe=!!y.map,Z=!!y.matcap,ie=!!q,I=!!y.aoMap,ye=!!y.lightMap,ee=!!y.bumpMap,be=!!y.normalMap,ce=!!y.displacementMap,Fe=!!y.emissiveMap,pe=!!y.metalnessMap,R=!!y.roughnessMap,b=y.anisotropy>0,V=y.clearcoat>0,J=y.dispersion>0,te=y.iridescence>0,$=y.sheen>0,Le=y.transmission>0,me=b&&!!y.anisotropyMap,we=V&&!!y.clearcoatMap,$e=V&&!!y.clearcoatNormalMap,ae=V&&!!y.clearcoatRoughnessMap,Ee=te&&!!y.iridescenceMap,Be=te&&!!y.iridescenceThicknessMap,ke=$&&!!y.sheenColorMap,Ce=$&&!!y.sheenRoughnessMap,je=!!y.specularMap,Xe=!!y.specularColorMap,lt=!!y.specularIntensityMap,F=Le&&!!y.transmissionMap,ge=Le&&!!y.thicknessMap,Y=!!y.gradientMap,j=!!y.alphaMap,ve=y.alphaTest>0,_e=!!y.alphaHash,We=!!y.extensions,gt=pr;y.toneMapped&&(oe===null||oe.isXRRenderTarget===!0)&&(gt=n.toneMapping);let Ut={shaderID:ne,shaderType:y.type,shaderName:y.name,vertexShader:De,fragmentShader:X,defines:y.defines,customVertexShaderID:re,customFragmentShaderID:Se,isRawShaderMaterial:y.isRawShaderMaterial===!0,glslVersion:y.glslVersion,precision:h,batching:Me,batchingColor:Me&&L._colorsTexture!==null,instancing:Ie,instancingColor:Ie&&L.instanceColor!==null,instancingMorph:Ie&&L.morphTexture!==null,supportsVertexTextures:f,outputColorSpace:oe===null?n.outputColorSpace:oe.isXRRenderTarget===!0?oe.texture.colorSpace:ci,alphaToCoverage:!!y.alphaToCoverage,map:Oe,matcap:Z,envMap:ie,envMapMode:ie&&q.mapping,envMapCubeUVHeight:H,aoMap:I,lightMap:ye,bumpMap:ee,normalMap:be,displacementMap:f&&ce,emissiveMap:Fe,normalMapObjectSpace:be&&y.normalMapType===Ah,normalMapTangentSpace:be&&y.normalMapType===Fu,metalnessMap:pe,roughnessMap:R,anisotropy:b,anisotropyMap:me,clearcoat:V,clearcoatMap:we,clearcoatNormalMap:$e,clearcoatRoughnessMap:ae,dispersion:J,iridescence:te,iridescenceMap:Ee,iridescenceThicknessMap:Be,sheen:$,sheenColorMap:ke,sheenRoughnessMap:Ce,specularMap:je,specularColorMap:Xe,specularIntensityMap:lt,transmission:Le,transmissionMap:F,thicknessMap:ge,gradientMap:Y,opaque:y.transparent===!1&&y.blending===oi&&y.alphaToCoverage===!1,alphaMap:j,alphaTest:ve,alphaHash:_e,combine:y.combine,mapUv:Oe&&x(y.map.channel),aoMapUv:I&&x(y.aoMap.channel),lightMapUv:ye&&x(y.lightMap.channel),bumpMapUv:ee&&x(y.bumpMap.channel),normalMapUv:be&&x(y.normalMap.channel),displacementMapUv:ce&&x(y.displacementMap.channel),emissiveMapUv:Fe&&x(y.emissiveMap.channel),metalnessMapUv:pe&&x(y.metalnessMap.channel),roughnessMapUv:R&&x(y.roughnessMap.channel),anisotropyMapUv:me&&x(y.anisotropyMap.channel),clearcoatMapUv:we&&x(y.clearcoatMap.channel),clearcoatNormalMapUv:$e&&x(y.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:ae&&x(y.clearcoatRoughnessMap.channel),iridescenceMapUv:Ee&&x(y.iridescenceMap.channel),iridescenceThicknessMapUv:Be&&x(y.iridescenceThicknessMap.channel),sheenColorMapUv:ke&&x(y.sheenColorMap.channel),sheenRoughnessMapUv:Ce&&x(y.sheenRoughnessMap.channel),specularMapUv:je&&x(y.specularMap.channel),specularColorMapUv:Xe&&x(y.specularColorMap.channel),specularIntensityMapUv:lt&&x(y.specularIntensityMap.channel),transmissionMapUv:F&&x(y.transmissionMap.channel),thicknessMapUv:ge&&x(y.thicknessMap.channel),alphaMapUv:j&&x(y.alphaMap.channel),vertexTangents:!!O.attributes.tangent&&(be||b),vertexColors:y.vertexColors,vertexAlphas:y.vertexColors===!0&&!!O.attributes.color&&O.attributes.color.itemSize===4,pointsUvs:L.isPoints===!0&&!!O.attributes.uv&&(Oe||j),fog:!!U,useFog:y.fog===!0,fogExp2:!!U&&U.isFogExp2,flatShading:y.flatShading===!0,sizeAttenuation:y.sizeAttenuation===!0,logarithmicDepthBuffer:d,reverseDepthBuffer:Pe,skinning:L.isSkinnedMesh===!0,morphTargets:O.morphAttributes.position!==void 0,morphNormals:O.morphAttributes.normal!==void 0,morphColors:O.morphAttributes.color!==void 0,morphTargetsCount:fe,morphTextureStride:Te,numDirLights:S.directional.length,numPointLights:S.point.length,numSpotLights:S.spot.length,numSpotLightMaps:S.spotLightMap.length,numRectAreaLights:S.rectArea.length,numHemiLights:S.hemi.length,numDirLightShadows:S.directionalShadowMap.length,numPointLightShadows:S.pointShadowMap.length,numSpotLightShadows:S.spotShadowMap.length,numSpotLightShadowsWithMaps:S.numSpotLightShadowsWithMaps,numLightProbes:S.numLightProbes,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:y.dithering,shadowMapEnabled:n.shadowMap.enabled&&E.length>0,shadowMapType:n.shadowMap.type,toneMapping:gt,decodeVideoTexture:Oe&&y.map.isVideoTexture===!0&&et.getTransfer(y.map.colorSpace)===ot,decodeVideoTextureEmissive:Fe&&y.emissiveMap.isVideoTexture===!0&&et.getTransfer(y.emissiveMap.colorSpace)===ot,premultipliedAlpha:y.premultipliedAlpha,doubleSided:y.side===Yt,flipSided:y.side===Xt,useDepthPacking:y.depthPacking>=0,depthPacking:y.depthPacking||0,index0AttributeName:y.index0AttributeName,extensionClipCullDistance:We&&y.extensions.clipCullDistance===!0&&r.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(We&&y.extensions.multiDraw===!0||Me)&&r.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:r.has("KHR_parallel_shader_compile"),customProgramCacheKey:y.customProgramCacheKey()};return Ut.vertexUv1s=c.has(1),Ut.vertexUv2s=c.has(2),Ut.vertexUv3s=c.has(3),c.clear(),Ut}function p(y){let S=[];if(y.shaderID?S.push(y.shaderID):(S.push(y.customVertexShaderID),S.push(y.customFragmentShaderID)),y.defines!==void 0)for(let E in y.defines)S.push(E),S.push(y.defines[E]);return y.isRawShaderMaterial===!1&&(M(S,y),_(S,y),S.push(n.outputColorSpace)),S.push(y.customProgramCacheKey),S.join()}function M(y,S){y.push(S.precision),y.push(S.outputColorSpace),y.push(S.envMapMode),y.push(S.envMapCubeUVHeight),y.push(S.mapUv),y.push(S.alphaMapUv),y.push(S.lightMapUv),y.push(S.aoMapUv),y.push(S.bumpMapUv),y.push(S.normalMapUv),y.push(S.displacementMapUv),y.push(S.emissiveMapUv),y.push(S.metalnessMapUv),y.push(S.roughnessMapUv),y.push(S.anisotropyMapUv),y.push(S.clearcoatMapUv),y.push(S.clearcoatNormalMapUv),y.push(S.clearcoatRoughnessMapUv),y.push(S.iridescenceMapUv),y.push(S.iridescenceThicknessMapUv),y.push(S.sheenColorMapUv),y.push(S.sheenRoughnessMapUv),y.push(S.specularMapUv),y.push(S.specularColorMapUv),y.push(S.specularIntensityMapUv),y.push(S.transmissionMapUv),y.push(S.thicknessMapUv),y.push(S.combine),y.push(S.fogExp2),y.push(S.sizeAttenuation),y.push(S.morphTargetsCount),y.push(S.morphAttributeCount),y.push(S.numDirLights),y.push(S.numPointLights),y.push(S.numSpotLights),y.push(S.numSpotLightMaps),y.push(S.numHemiLights),y.push(S.numRectAreaLights),y.push(S.numDirLightShadows),y.push(S.numPointLightShadows),y.push(S.numSpotLightShadows),y.push(S.numSpotLightShadowsWithMaps),y.push(S.numLightProbes),y.push(S.shadowMapType),y.push(S.toneMapping),y.push(S.numClippingPlanes),y.push(S.numClipIntersection),y.push(S.depthPacking)}function _(y,S){a.disableAll(),S.supportsVertexTextures&&a.enable(0),S.instancing&&a.enable(1),S.instancingColor&&a.enable(2),S.instancingMorph&&a.enable(3),S.matcap&&a.enable(4),S.envMap&&a.enable(5),S.normalMapObjectSpace&&a.enable(6),S.normalMapTangentSpace&&a.enable(7),S.clearcoat&&a.enable(8),S.iridescence&&a.enable(9),S.alphaTest&&a.enable(10),S.vertexColors&&a.enable(11),S.vertexAlphas&&a.enable(12),S.vertexUv1s&&a.enable(13),S.vertexUv2s&&a.enable(14),S.vertexUv3s&&a.enable(15),S.vertexTangents&&a.enable(16),S.anisotropy&&a.enable(17),S.alphaHash&&a.enable(18),S.batching&&a.enable(19),S.dispersion&&a.enable(20),S.batchingColor&&a.enable(21),y.push(a.mask),a.disableAll(),S.fog&&a.enable(0),S.useFog&&a.enable(1),S.flatShading&&a.enable(2),S.logarithmicDepthBuffer&&a.enable(3),S.reverseDepthBuffer&&a.enable(4),S.skinning&&a.enable(5),S.morphTargets&&a.enable(6),S.morphNormals&&a.enable(7),S.morphColors&&a.enable(8),S.premultipliedAlpha&&a.enable(9),S.shadowMapEnabled&&a.enable(10),S.doubleSided&&a.enable(11),S.flipSided&&a.enable(12),S.useDepthPacking&&a.enable(13),S.dithering&&a.enable(14),S.transmission&&a.enable(15),S.sheen&&a.enable(16),S.opaque&&a.enable(17),S.pointsUvs&&a.enable(18),S.decodeVideoTexture&&a.enable(19),S.decodeVideoTextureEmissive&&a.enable(20),S.alphaToCoverage&&a.enable(21),y.push(a.mask)}function v(y){let S=g[y.type],E;if(S){let D=qn[S];E=Oh.clone(D.uniforms)}else E=y.uniforms;return E}function T(y,S){let E;for(let D=0,L=u.length;D<L;D++){let U=u[D];if(U.cacheKey===S){E=U,++E.usedTimes;break}}return E===void 0&&(E=new M2(n,S,y,s),u.push(E)),E}function w(y){if(--y.usedTimes===0){let S=u.indexOf(y);u[S]=u[u.length-1],u.pop(),y.destroy()}}function C(y){l.remove(y)}function P(){l.dispose()}return{getParameters:m,getProgramCacheKey:p,getUniforms:v,acquireProgram:T,releaseProgram:w,releaseShaderCache:C,programs:u,dispose:P}}function A2(){let n=new WeakMap;function e(o){return n.has(o)}function t(o){let a=n.get(o);return a===void 0&&(a={},n.set(o,a)),a}function r(o){n.delete(o)}function i(o,a,l){n.get(o)[a]=l}function s(){n=new WeakMap}return{has:e,get:t,remove:r,update:i,dispose:s}}function T2(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.material.id!==e.material.id?n.material.id-e.material.id:n.z!==e.z?n.z-e.z:n.id-e.id}function cp(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.z!==e.z?e.z-n.z:n.id-e.id}function up(){let n=[],e=0,t=[],r=[],i=[];function s(){e=0,t.length=0,r.length=0,i.length=0}function o(d,f,h,g,x,m){let p=n[e];return p===void 0?(p={id:d.id,object:d,geometry:f,material:h,groupOrder:g,renderOrder:d.renderOrder,z:x,group:m},n[e]=p):(p.id=d.id,p.object=d,p.geometry=f,p.material=h,p.groupOrder=g,p.renderOrder=d.renderOrder,p.z=x,p.group=m),e++,p}function a(d,f,h,g,x,m){let p=o(d,f,h,g,x,m);h.transmission>0?r.push(p):h.transparent===!0?i.push(p):t.push(p)}function l(d,f,h,g,x,m){let p=o(d,f,h,g,x,m);h.transmission>0?r.unshift(p):h.transparent===!0?i.unshift(p):t.unshift(p)}function c(d,f){t.length>1&&t.sort(d||T2),r.length>1&&r.sort(f||cp),i.length>1&&i.sort(f||cp)}function u(){for(let d=e,f=n.length;d<f;d++){let h=n[d];if(h.id===null)break;h.id=null,h.object=null,h.geometry=null,h.material=null,h.group=null}}return{opaque:t,transmissive:r,transparent:i,init:s,push:a,unshift:l,finish:u,sort:c}}function E2(){let n=new WeakMap;function e(r,i){let s=n.get(r),o;return s===void 0?(o=new up,n.set(r,[o])):i>=s.length?(o=new up,s.push(o)):o=s[i],o}function t(){n=new WeakMap}return{get:e,dispose:t}}function C2(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={direction:new N,color:new Je};break;case"SpotLight":t={position:new N,direction:new N,color:new Je,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new N,color:new Je,distance:0,decay:0};break;case"HemisphereLight":t={direction:new N,skyColor:new Je,groundColor:new Je};break;case"RectAreaLight":t={color:new Je,position:new N,halfWidth:new N,halfHeight:new N};break}return n[e.id]=t,t}}}function R2(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new de};break;case"SpotLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new de};break;case"PointLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new de,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[e.id]=t,t}}}var P2=0;function I2(n,e){return(e.castShadow?2:0)-(n.castShadow?2:0)+(e.map?1:0)-(n.map?1:0)}function L2(n){let e=new C2,t=R2(),r={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let c=0;c<9;c++)r.probe.push(new N);let i=new N,s=new at,o=new at;function a(c){let u=0,d=0,f=0;for(let y=0;y<9;y++)r.probe[y].set(0,0,0);let h=0,g=0,x=0,m=0,p=0,M=0,_=0,v=0,T=0,w=0,C=0;c.sort(I2);for(let y=0,S=c.length;y<S;y++){let E=c[y],D=E.color,L=E.intensity,U=E.distance,O=E.shadow&&E.shadow.map?E.shadow.map.texture:null;if(E.isAmbientLight)u+=D.r*L,d+=D.g*L,f+=D.b*L;else if(E.isLightProbe){for(let k=0;k<9;k++)r.probe[k].addScaledVector(E.sh.coefficients[k],L);C++}else if(E.isDirectionalLight){let k=e.get(E);if(k.color.copy(E.color).multiplyScalar(E.intensity),E.castShadow){let q=E.shadow,H=t.get(E);H.shadowIntensity=q.intensity,H.shadowBias=q.bias,H.shadowNormalBias=q.normalBias,H.shadowRadius=q.radius,H.shadowMapSize=q.mapSize,r.directionalShadow[h]=H,r.directionalShadowMap[h]=O,r.directionalShadowMatrix[h]=E.shadow.matrix,M++}r.directional[h]=k,h++}else if(E.isSpotLight){let k=e.get(E);k.position.setFromMatrixPosition(E.matrixWorld),k.color.copy(D).multiplyScalar(L),k.distance=U,k.coneCos=Math.cos(E.angle),k.penumbraCos=Math.cos(E.angle*(1-E.penumbra)),k.decay=E.decay,r.spot[x]=k;let q=E.shadow;if(E.map&&(r.spotLightMap[T]=E.map,T++,q.updateMatrices(E),E.castShadow&&w++),r.spotLightMatrix[x]=q.matrix,E.castShadow){let H=t.get(E);H.shadowIntensity=q.intensity,H.shadowBias=q.bias,H.shadowNormalBias=q.normalBias,H.shadowRadius=q.radius,H.shadowMapSize=q.mapSize,r.spotShadow[x]=H,r.spotShadowMap[x]=O,v++}x++}else if(E.isRectAreaLight){let k=e.get(E);k.color.copy(D).multiplyScalar(L),k.halfWidth.set(E.width*.5,0,0),k.halfHeight.set(0,E.height*.5,0),r.rectArea[m]=k,m++}else if(E.isPointLight){let k=e.get(E);if(k.color.copy(E.color).multiplyScalar(E.intensity),k.distance=E.distance,k.decay=E.decay,E.castShadow){let q=E.shadow,H=t.get(E);H.shadowIntensity=q.intensity,H.shadowBias=q.bias,H.shadowNormalBias=q.normalBias,H.shadowRadius=q.radius,H.shadowMapSize=q.mapSize,H.shadowCameraNear=q.camera.near,H.shadowCameraFar=q.camera.far,r.pointShadow[g]=H,r.pointShadowMap[g]=O,r.pointShadowMatrix[g]=E.shadow.matrix,_++}r.point[g]=k,g++}else if(E.isHemisphereLight){let k=e.get(E);k.skyColor.copy(E.color).multiplyScalar(L),k.groundColor.copy(E.groundColor).multiplyScalar(L),r.hemi[p]=k,p++}}m>0&&(n.has("OES_texture_float_linear")===!0?(r.rectAreaLTC1=he.LTC_FLOAT_1,r.rectAreaLTC2=he.LTC_FLOAT_2):(r.rectAreaLTC1=he.LTC_HALF_1,r.rectAreaLTC2=he.LTC_HALF_2)),r.ambient[0]=u,r.ambient[1]=d,r.ambient[2]=f;let P=r.hash;(P.directionalLength!==h||P.pointLength!==g||P.spotLength!==x||P.rectAreaLength!==m||P.hemiLength!==p||P.numDirectionalShadows!==M||P.numPointShadows!==_||P.numSpotShadows!==v||P.numSpotMaps!==T||P.numLightProbes!==C)&&(r.directional.length=h,r.spot.length=x,r.rectArea.length=m,r.point.length=g,r.hemi.length=p,r.directionalShadow.length=M,r.directionalShadowMap.length=M,r.pointShadow.length=_,r.pointShadowMap.length=_,r.spotShadow.length=v,r.spotShadowMap.length=v,r.directionalShadowMatrix.length=M,r.pointShadowMatrix.length=_,r.spotLightMatrix.length=v+T-w,r.spotLightMap.length=T,r.numSpotLightShadowsWithMaps=w,r.numLightProbes=C,P.directionalLength=h,P.pointLength=g,P.spotLength=x,P.rectAreaLength=m,P.hemiLength=p,P.numDirectionalShadows=M,P.numPointShadows=_,P.numSpotShadows=v,P.numSpotMaps=T,P.numLightProbes=C,r.version=P2++)}function l(c,u){let d=0,f=0,h=0,g=0,x=0,m=u.matrixWorldInverse;for(let p=0,M=c.length;p<M;p++){let _=c[p];if(_.isDirectionalLight){let v=r.directional[d];v.direction.setFromMatrixPosition(_.matrixWorld),i.setFromMatrixPosition(_.target.matrixWorld),v.direction.sub(i),v.direction.transformDirection(m),d++}else if(_.isSpotLight){let v=r.spot[h];v.position.setFromMatrixPosition(_.matrixWorld),v.position.applyMatrix4(m),v.direction.setFromMatrixPosition(_.matrixWorld),i.setFromMatrixPosition(_.target.matrixWorld),v.direction.sub(i),v.direction.transformDirection(m),h++}else if(_.isRectAreaLight){let v=r.rectArea[g];v.position.setFromMatrixPosition(_.matrixWorld),v.position.applyMatrix4(m),o.identity(),s.copy(_.matrixWorld),s.premultiply(m),o.extractRotation(s),v.halfWidth.set(_.width*.5,0,0),v.halfHeight.set(0,_.height*.5,0),v.halfWidth.applyMatrix4(o),v.halfHeight.applyMatrix4(o),g++}else if(_.isPointLight){let v=r.point[f];v.position.setFromMatrixPosition(_.matrixWorld),v.position.applyMatrix4(m),f++}else if(_.isHemisphereLight){let v=r.hemi[x];v.direction.setFromMatrixPosition(_.matrixWorld),v.direction.transformDirection(m),x++}}}return{setup:a,setupView:l,state:r}}function fp(n){let e=new L2(n),t=[],r=[];function i(u){c.camera=u,t.length=0,r.length=0}function s(u){t.push(u)}function o(u){r.push(u)}function a(){e.setup(t)}function l(u){e.setupView(t,u)}let c={lightsArray:t,shadowsArray:r,camera:null,lights:e,transmissionRenderTarget:{}};return{init:i,state:c,setupLights:a,setupLightsView:l,pushLight:s,pushShadow:o}}function D2(n){let e=new WeakMap;function t(i,s=0){let o=e.get(i),a;return o===void 0?(a=new fp(n),e.set(i,[a])):s>=o.length?(a=new fp(n),o.push(a)):a=o[s],a}function r(){e=new WeakMap}return{get:t,dispose:r}}var U2=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,F2=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
#include <packing>
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = unpackRGBATo2Half( texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ) );
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = unpackRGBAToDepth( texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ) );
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( squared_mean - mean * mean );
	gl_FragColor = pack2HalfToRGBA( vec2( mean, std_dev ) );
}`;function N2(n,e,t){let r=new ss,i=new de,s=new de,o=new mt,a=new Oa({depthPacking:wh}),l=new ka,c={},u=t.maxTextureSize,d={[lr]:Xt,[Xt]:lr,[Yt]:Yt},f=new In({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new de},radius:{value:4}},vertexShader:U2,fragmentShader:F2}),h=f.clone();h.defines.HORIZONTAL_PASS=1;let g=new nn;g.setAttribute("position",new kt(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let x=new zt(g,f),m=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=Su;let p=this.type;this.render=function(w,C,P){if(m.enabled===!1||m.autoUpdate===!1&&m.needsUpdate===!1||w.length===0)return;let y=n.getRenderTarget(),S=n.getActiveCubeFace(),E=n.getActiveMipmapLevel(),D=n.state;D.setBlending(hr),D.buffers.color.setClear(1,1,1,1),D.buffers.depth.setTest(!0),D.setScissorTest(!1);let L=p!==Gn&&this.type===Gn,U=p===Gn&&this.type!==Gn;for(let O=0,k=w.length;O<k;O++){let q=w[O],H=q.shadow;if(H===void 0){console.warn("THREE.WebGLShadowMap:",q,"has no shadow.");continue}if(H.autoUpdate===!1&&H.needsUpdate===!1)continue;i.copy(H.mapSize);let ne=H.getFrameExtents();if(i.multiply(ne),s.copy(H.mapSize),(i.x>u||i.y>u)&&(i.x>u&&(s.x=Math.floor(u/ne.x),i.x=s.x*ne.x,H.mapSize.x=s.x),i.y>u&&(s.y=Math.floor(u/ne.y),i.y=s.y*ne.y,H.mapSize.y=s.y)),H.map===null||L===!0||U===!0){let fe=this.type!==Gn?{minFilter:en,magFilter:en}:{};H.map!==null&&H.map.dispose(),H.map=new Vn(i.x,i.y,fe),H.map.texture.name=q.name+".shadowMap",H.camera.updateProjectionMatrix()}n.setRenderTarget(H.map),n.clear();let ue=H.getViewportCount();for(let fe=0;fe<ue;fe++){let Te=H.getViewport(fe);o.set(s.x*Te.x,s.y*Te.y,s.x*Te.z,s.y*Te.w),D.viewport(o),H.updateMatrices(q,fe),r=H.getFrustum(),v(C,P,H.camera,q,this.type)}H.isPointLightShadow!==!0&&this.type===Gn&&M(H,P),H.needsUpdate=!1}p=this.type,m.needsUpdate=!1,n.setRenderTarget(y,S,E)};function M(w,C){let P=e.update(x);f.defines.VSM_SAMPLES!==w.blurSamples&&(f.defines.VSM_SAMPLES=w.blurSamples,h.defines.VSM_SAMPLES=w.blurSamples,f.needsUpdate=!0,h.needsUpdate=!0),w.mapPass===null&&(w.mapPass=new Vn(i.x,i.y)),f.uniforms.shadow_pass.value=w.map.texture,f.uniforms.resolution.value=w.mapSize,f.uniforms.radius.value=w.radius,n.setRenderTarget(w.mapPass),n.clear(),n.renderBufferDirect(C,null,P,f,x,null),h.uniforms.shadow_pass.value=w.mapPass.texture,h.uniforms.resolution.value=w.mapSize,h.uniforms.radius.value=w.radius,n.setRenderTarget(w.map),n.clear(),n.renderBufferDirect(C,null,P,h,x,null)}function _(w,C,P,y){let S=null,E=P.isPointLight===!0?w.customDistanceMaterial:w.customDepthMaterial;if(E!==void 0)S=E;else if(S=P.isPointLight===!0?l:a,n.localClippingEnabled&&C.clipShadows===!0&&Array.isArray(C.clippingPlanes)&&C.clippingPlanes.length!==0||C.displacementMap&&C.displacementScale!==0||C.alphaMap&&C.alphaTest>0||C.map&&C.alphaTest>0){let D=S.uuid,L=C.uuid,U=c[D];U===void 0&&(U={},c[D]=U);let O=U[L];O===void 0&&(O=S.clone(),U[L]=O,C.addEventListener("dispose",T)),S=O}if(S.visible=C.visible,S.wireframe=C.wireframe,y===Gn?S.side=C.shadowSide!==null?C.shadowSide:C.side:S.side=C.shadowSide!==null?C.shadowSide:d[C.side],S.alphaMap=C.alphaMap,S.alphaTest=C.alphaTest,S.map=C.map,S.clipShadows=C.clipShadows,S.clippingPlanes=C.clippingPlanes,S.clipIntersection=C.clipIntersection,S.displacementMap=C.displacementMap,S.displacementScale=C.displacementScale,S.displacementBias=C.displacementBias,S.wireframeLinewidth=C.wireframeLinewidth,S.linewidth=C.linewidth,P.isPointLight===!0&&S.isMeshDistanceMaterial===!0){let D=n.properties.get(S);D.light=P}return S}function v(w,C,P,y,S){if(w.visible===!1)return;if(w.layers.test(C.layers)&&(w.isMesh||w.isLine||w.isPoints)&&(w.castShadow||w.receiveShadow&&S===Gn)&&(!w.frustumCulled||r.intersectsObject(w))){w.modelViewMatrix.multiplyMatrices(P.matrixWorldInverse,w.matrixWorld);let L=e.update(w),U=w.material;if(Array.isArray(U)){let O=L.groups;for(let k=0,q=O.length;k<q;k++){let H=O[k],ne=U[H.materialIndex];if(ne&&ne.visible){let ue=_(w,ne,y,S);w.onBeforeShadow(n,w,C,P,L,ue,H),n.renderBufferDirect(P,null,L,ue,w,H),w.onAfterShadow(n,w,C,P,L,ue,H)}}}else if(U.visible){let O=_(w,U,y,S);w.onBeforeShadow(n,w,C,P,L,O,null),n.renderBufferDirect(P,null,L,O,w,null),w.onAfterShadow(n,w,C,P,L,O,null)}}let D=w.children;for(let L=0,U=D.length;L<U;L++)v(D[L],C,P,y,S)}function T(w){w.target.removeEventListener("dispose",T);for(let P in c){let y=c[P],S=w.target.uuid;S in y&&(y[S].dispose(),delete y[S])}}}var B2={[$a]:Ka,[ja]:tl,[Qa]:nl,[ai]:el,[Ka]:$a,[tl]:ja,[nl]:Qa,[el]:ai};function O2(n,e){function t(){let F=!1,ge=new mt,Y=null,j=new mt(0,0,0,0);return{setMask:function(ve){Y!==ve&&!F&&(n.colorMask(ve,ve,ve,ve),Y=ve)},setLocked:function(ve){F=ve},setClear:function(ve,_e,We,gt,Ut){Ut===!0&&(ve*=gt,_e*=gt,We*=gt),ge.set(ve,_e,We,gt),j.equals(ge)===!1&&(n.clearColor(ve,_e,We,gt),j.copy(ge))},reset:function(){F=!1,Y=null,j.set(-1,0,0,0)}}}function r(){let F=!1,ge=!1,Y=null,j=null,ve=null;return{setReversed:function(_e){if(ge!==_e){let We=e.get("EXT_clip_control");ge?We.clipControlEXT(We.LOWER_LEFT_EXT,We.ZERO_TO_ONE_EXT):We.clipControlEXT(We.LOWER_LEFT_EXT,We.NEGATIVE_ONE_TO_ONE_EXT);let gt=ve;ve=null,this.setClear(gt)}ge=_e},getReversed:function(){return ge},setTest:function(_e){_e?oe(n.DEPTH_TEST):Pe(n.DEPTH_TEST)},setMask:function(_e){Y!==_e&&!F&&(n.depthMask(_e),Y=_e)},setFunc:function(_e){if(ge&&(_e=B2[_e]),j!==_e){switch(_e){case $a:n.depthFunc(n.NEVER);break;case Ka:n.depthFunc(n.ALWAYS);break;case ja:n.depthFunc(n.LESS);break;case ai:n.depthFunc(n.LEQUAL);break;case Qa:n.depthFunc(n.EQUAL);break;case el:n.depthFunc(n.GEQUAL);break;case tl:n.depthFunc(n.GREATER);break;case nl:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}j=_e}},setLocked:function(_e){F=_e},setClear:function(_e){ve!==_e&&(ge&&(_e=1-_e),n.clearDepth(_e),ve=_e)},reset:function(){F=!1,Y=null,j=null,ve=null,ge=!1}}}function i(){let F=!1,ge=null,Y=null,j=null,ve=null,_e=null,We=null,gt=null,Ut=null;return{setTest:function(st){F||(st?oe(n.STENCIL_TEST):Pe(n.STENCIL_TEST))},setMask:function(st){ge!==st&&!F&&(n.stencilMask(st),ge=st)},setFunc:function(st,vn,Yn){(Y!==st||j!==vn||ve!==Yn)&&(n.stencilFunc(st,vn,Yn),Y=st,j=vn,ve=Yn)},setOp:function(st,vn,Yn){(_e!==st||We!==vn||gt!==Yn)&&(n.stencilOp(st,vn,Yn),_e=st,We=vn,gt=Yn)},setLocked:function(st){F=st},setClear:function(st){Ut!==st&&(n.clearStencil(st),Ut=st)},reset:function(){F=!1,ge=null,Y=null,j=null,ve=null,_e=null,We=null,gt=null,Ut=null}}}let s=new t,o=new r,a=new i,l=new WeakMap,c=new WeakMap,u={},d={},f=new WeakMap,h=[],g=null,x=!1,m=null,p=null,M=null,_=null,v=null,T=null,w=null,C=new Je(0,0,0),P=0,y=!1,S=null,E=null,D=null,L=null,U=null,O=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),k=!1,q=0,H=n.getParameter(n.VERSION);H.indexOf("WebGL")!==-1?(q=parseFloat(/^WebGL (\d)/.exec(H)[1]),k=q>=1):H.indexOf("OpenGL ES")!==-1&&(q=parseFloat(/^OpenGL ES (\d)/.exec(H)[1]),k=q>=2);let ne=null,ue={},fe=n.getParameter(n.SCISSOR_BOX),Te=n.getParameter(n.VIEWPORT),De=new mt().fromArray(fe),X=new mt().fromArray(Te);function re(F,ge,Y,j){let ve=new Uint8Array(4),_e=n.createTexture();n.bindTexture(F,_e),n.texParameteri(F,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(F,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let We=0;We<Y;We++)F===n.TEXTURE_3D||F===n.TEXTURE_2D_ARRAY?n.texImage3D(ge,0,n.RGBA,1,1,j,0,n.RGBA,n.UNSIGNED_BYTE,ve):n.texImage2D(ge+We,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,ve);return _e}let Se={};Se[n.TEXTURE_2D]=re(n.TEXTURE_2D,n.TEXTURE_2D,1),Se[n.TEXTURE_CUBE_MAP]=re(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),Se[n.TEXTURE_2D_ARRAY]=re(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),Se[n.TEXTURE_3D]=re(n.TEXTURE_3D,n.TEXTURE_3D,1,1),s.setClear(0,0,0,1),o.setClear(1),a.setClear(0),oe(n.DEPTH_TEST),o.setFunc(ai),ee(!1),be(vu),oe(n.CULL_FACE),I(hr);function oe(F){u[F]!==!0&&(n.enable(F),u[F]=!0)}function Pe(F){u[F]!==!1&&(n.disable(F),u[F]=!1)}function Ie(F,ge){return d[F]!==ge?(n.bindFramebuffer(F,ge),d[F]=ge,F===n.DRAW_FRAMEBUFFER&&(d[n.FRAMEBUFFER]=ge),F===n.FRAMEBUFFER&&(d[n.DRAW_FRAMEBUFFER]=ge),!0):!1}function Me(F,ge){let Y=h,j=!1;if(F){Y=f.get(ge),Y===void 0&&(Y=[],f.set(ge,Y));let ve=F.textures;if(Y.length!==ve.length||Y[0]!==n.COLOR_ATTACHMENT0){for(let _e=0,We=ve.length;_e<We;_e++)Y[_e]=n.COLOR_ATTACHMENT0+_e;Y.length=ve.length,j=!0}}else Y[0]!==n.BACK&&(Y[0]=n.BACK,j=!0);j&&n.drawBuffers(Y)}function Oe(F){return g!==F?(n.useProgram(F),g=F,!0):!1}let Z={[Ur]:n.FUNC_ADD,[$d]:n.FUNC_SUBTRACT,[Kd]:n.FUNC_REVERSE_SUBTRACT};Z[jd]=n.MIN,Z[Qd]=n.MAX;let ie={[eh]:n.ZERO,[th]:n.ONE,[nh]:n.SRC_COLOR,[_a]:n.SRC_ALPHA,[lh]:n.SRC_ALPHA_SATURATE,[oh]:n.DST_COLOR,[ih]:n.DST_ALPHA,[rh]:n.ONE_MINUS_SRC_COLOR,[ya]:n.ONE_MINUS_SRC_ALPHA,[ah]:n.ONE_MINUS_DST_COLOR,[sh]:n.ONE_MINUS_DST_ALPHA,[ch]:n.CONSTANT_COLOR,[uh]:n.ONE_MINUS_CONSTANT_COLOR,[fh]:n.CONSTANT_ALPHA,[dh]:n.ONE_MINUS_CONSTANT_ALPHA};function I(F,ge,Y,j,ve,_e,We,gt,Ut,st){if(F===hr){x===!0&&(Pe(n.BLEND),x=!1);return}if(x===!1&&(oe(n.BLEND),x=!0),F!==Jd){if(F!==m||st!==y){if((p!==Ur||v!==Ur)&&(n.blendEquation(n.FUNC_ADD),p=Ur,v=Ur),st)switch(F){case oi:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case Mu:n.blendFunc(n.ONE,n.ONE);break;case bu:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case wu:n.blendFuncSeparate(n.ZERO,n.SRC_COLOR,n.ZERO,n.SRC_ALPHA);break;default:console.error("THREE.WebGLState: Invalid blending: ",F);break}else switch(F){case oi:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case Mu:n.blendFunc(n.SRC_ALPHA,n.ONE);break;case bu:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case wu:n.blendFunc(n.ZERO,n.SRC_COLOR);break;default:console.error("THREE.WebGLState: Invalid blending: ",F);break}M=null,_=null,T=null,w=null,C.set(0,0,0),P=0,m=F,y=st}return}ve=ve||ge,_e=_e||Y,We=We||j,(ge!==p||ve!==v)&&(n.blendEquationSeparate(Z[ge],Z[ve]),p=ge,v=ve),(Y!==M||j!==_||_e!==T||We!==w)&&(n.blendFuncSeparate(ie[Y],ie[j],ie[_e],ie[We]),M=Y,_=j,T=_e,w=We),(gt.equals(C)===!1||Ut!==P)&&(n.blendColor(gt.r,gt.g,gt.b,Ut),C.copy(gt),P=Ut),m=F,y=!1}function ye(F,ge){F.side===Yt?Pe(n.CULL_FACE):oe(n.CULL_FACE);let Y=F.side===Xt;ge&&(Y=!Y),ee(Y),F.blending===oi&&F.transparent===!1?I(hr):I(F.blending,F.blendEquation,F.blendSrc,F.blendDst,F.blendEquationAlpha,F.blendSrcAlpha,F.blendDstAlpha,F.blendColor,F.blendAlpha,F.premultipliedAlpha),o.setFunc(F.depthFunc),o.setTest(F.depthTest),o.setMask(F.depthWrite),s.setMask(F.colorWrite);let j=F.stencilWrite;a.setTest(j),j&&(a.setMask(F.stencilWriteMask),a.setFunc(F.stencilFunc,F.stencilRef,F.stencilFuncMask),a.setOp(F.stencilFail,F.stencilZFail,F.stencilZPass)),Fe(F.polygonOffset,F.polygonOffsetFactor,F.polygonOffsetUnits),F.alphaToCoverage===!0?oe(n.SAMPLE_ALPHA_TO_COVERAGE):Pe(n.SAMPLE_ALPHA_TO_COVERAGE)}function ee(F){S!==F&&(F?n.frontFace(n.CW):n.frontFace(n.CCW),S=F)}function be(F){F!==Xd?(oe(n.CULL_FACE),F!==E&&(F===vu?n.cullFace(n.BACK):F===Yd?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):Pe(n.CULL_FACE),E=F}function ce(F){F!==D&&(k&&n.lineWidth(F),D=F)}function Fe(F,ge,Y){F?(oe(n.POLYGON_OFFSET_FILL),(L!==ge||U!==Y)&&(n.polygonOffset(ge,Y),L=ge,U=Y)):Pe(n.POLYGON_OFFSET_FILL)}function pe(F){F?oe(n.SCISSOR_TEST):Pe(n.SCISSOR_TEST)}function R(F){F===void 0&&(F=n.TEXTURE0+O-1),ne!==F&&(n.activeTexture(F),ne=F)}function b(F,ge,Y){Y===void 0&&(ne===null?Y=n.TEXTURE0+O-1:Y=ne);let j=ue[Y];j===void 0&&(j={type:void 0,texture:void 0},ue[Y]=j),(j.type!==F||j.texture!==ge)&&(ne!==Y&&(n.activeTexture(Y),ne=Y),n.bindTexture(F,ge||Se[F]),j.type=F,j.texture=ge)}function V(){let F=ue[ne];F!==void 0&&F.type!==void 0&&(n.bindTexture(F.type,null),F.type=void 0,F.texture=void 0)}function J(){try{n.compressedTexImage2D.apply(n,arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function te(){try{n.compressedTexImage3D.apply(n,arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function $(){try{n.texSubImage2D.apply(n,arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function Le(){try{n.texSubImage3D.apply(n,arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function me(){try{n.compressedTexSubImage2D.apply(n,arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function we(){try{n.compressedTexSubImage3D.apply(n,arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function $e(){try{n.texStorage2D.apply(n,arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function ae(){try{n.texStorage3D.apply(n,arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function Ee(){try{n.texImage2D.apply(n,arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function Be(){try{n.texImage3D.apply(n,arguments)}catch(F){console.error("THREE.WebGLState:",F)}}function ke(F){De.equals(F)===!1&&(n.scissor(F.x,F.y,F.z,F.w),De.copy(F))}function Ce(F){X.equals(F)===!1&&(n.viewport(F.x,F.y,F.z,F.w),X.copy(F))}function je(F,ge){let Y=c.get(ge);Y===void 0&&(Y=new WeakMap,c.set(ge,Y));let j=Y.get(F);j===void 0&&(j=n.getUniformBlockIndex(ge,F.name),Y.set(F,j))}function Xe(F,ge){let j=c.get(ge).get(F);l.get(ge)!==j&&(n.uniformBlockBinding(ge,j,F.__bindingPointIndex),l.set(ge,j))}function lt(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),o.setReversed(!1),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),u={},ne=null,ue={},d={},f=new WeakMap,h=[],g=null,x=!1,m=null,p=null,M=null,_=null,v=null,T=null,w=null,C=new Je(0,0,0),P=0,y=!1,S=null,E=null,D=null,L=null,U=null,De.set(0,0,n.canvas.width,n.canvas.height),X.set(0,0,n.canvas.width,n.canvas.height),s.reset(),o.reset(),a.reset()}return{buffers:{color:s,depth:o,stencil:a},enable:oe,disable:Pe,bindFramebuffer:Ie,drawBuffers:Me,useProgram:Oe,setBlending:I,setMaterial:ye,setFlipSided:ee,setCullFace:be,setLineWidth:ce,setPolygonOffset:Fe,setScissorTest:pe,activeTexture:R,bindTexture:b,unbindTexture:V,compressedTexImage2D:J,compressedTexImage3D:te,texImage2D:Ee,texImage3D:Be,updateUBOMapping:je,uniformBlockBinding:Xe,texStorage2D:$e,texStorage3D:ae,texSubImage2D:$,texSubImage3D:Le,compressedTexSubImage2D:me,compressedTexSubImage3D:we,scissor:ke,viewport:Ce,reset:lt}}function k2(n,e,t,r,i,s,o){let a=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,l=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),c=new de,u=new WeakMap,d,f=new WeakMap,h=!1;try{h=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function g(R,b){return h?new OffscreenCanvas(R,b):Xs("canvas")}function x(R,b,V){let J=1,te=pe(R);if((te.width>V||te.height>V)&&(J=V/Math.max(te.width,te.height)),J<1)if(typeof HTMLImageElement<"u"&&R instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&R instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&R instanceof ImageBitmap||typeof VideoFrame<"u"&&R instanceof VideoFrame){let $=Math.floor(J*te.width),Le=Math.floor(J*te.height);d===void 0&&(d=g($,Le));let me=b?g($,Le):d;return me.width=$,me.height=Le,me.getContext("2d").drawImage(R,0,0,$,Le),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+te.width+"x"+te.height+") to ("+$+"x"+Le+")."),me}else return"data"in R&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+te.width+"x"+te.height+")."),R;return R}function m(R){return R.generateMipmaps}function p(R){n.generateMipmap(R)}function M(R){return R.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:R.isWebGL3DRenderTarget?n.TEXTURE_3D:R.isWebGLArrayRenderTarget||R.isCompressedArrayTexture?n.TEXTURE_2D_ARRAY:n.TEXTURE_2D}function _(R,b,V,J,te=!1){if(R!==null){if(n[R]!==void 0)return n[R];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+R+"'")}let $=b;if(b===n.RED&&(V===n.FLOAT&&($=n.R32F),V===n.HALF_FLOAT&&($=n.R16F),V===n.UNSIGNED_BYTE&&($=n.R8)),b===n.RED_INTEGER&&(V===n.UNSIGNED_BYTE&&($=n.R8UI),V===n.UNSIGNED_SHORT&&($=n.R16UI),V===n.UNSIGNED_INT&&($=n.R32UI),V===n.BYTE&&($=n.R8I),V===n.SHORT&&($=n.R16I),V===n.INT&&($=n.R32I)),b===n.RG&&(V===n.FLOAT&&($=n.RG32F),V===n.HALF_FLOAT&&($=n.RG16F),V===n.UNSIGNED_BYTE&&($=n.RG8)),b===n.RG_INTEGER&&(V===n.UNSIGNED_BYTE&&($=n.RG8UI),V===n.UNSIGNED_SHORT&&($=n.RG16UI),V===n.UNSIGNED_INT&&($=n.RG32UI),V===n.BYTE&&($=n.RG8I),V===n.SHORT&&($=n.RG16I),V===n.INT&&($=n.RG32I)),b===n.RGB_INTEGER&&(V===n.UNSIGNED_BYTE&&($=n.RGB8UI),V===n.UNSIGNED_SHORT&&($=n.RGB16UI),V===n.UNSIGNED_INT&&($=n.RGB32UI),V===n.BYTE&&($=n.RGB8I),V===n.SHORT&&($=n.RGB16I),V===n.INT&&($=n.RGB32I)),b===n.RGBA_INTEGER&&(V===n.UNSIGNED_BYTE&&($=n.RGBA8UI),V===n.UNSIGNED_SHORT&&($=n.RGBA16UI),V===n.UNSIGNED_INT&&($=n.RGBA32UI),V===n.BYTE&&($=n.RGBA8I),V===n.SHORT&&($=n.RGBA16I),V===n.INT&&($=n.RGBA32I)),b===n.RGB&&V===n.UNSIGNED_INT_5_9_9_9_REV&&($=n.RGB9_E5),b===n.RGBA){let Le=te?Ws:et.getTransfer(J);V===n.FLOAT&&($=n.RGBA32F),V===n.HALF_FLOAT&&($=n.RGBA16F),V===n.UNSIGNED_BYTE&&($=Le===ot?n.SRGB8_ALPHA8:n.RGBA8),V===n.UNSIGNED_SHORT_4_4_4_4&&($=n.RGBA4),V===n.UNSIGNED_SHORT_5_5_5_1&&($=n.RGB5_A1)}return($===n.R16F||$===n.R32F||$===n.RG16F||$===n.RG32F||$===n.RGBA16F||$===n.RGBA32F)&&e.get("EXT_color_buffer_float"),$}function v(R,b){let V;return R?b===null||b===zr||b===_i?V=n.DEPTH24_STENCIL8:b===Ln?V=n.DEPTH32F_STENCIL8:b===us&&(V=n.DEPTH24_STENCIL8,console.warn("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):b===null||b===zr||b===_i?V=n.DEPTH_COMPONENT24:b===Ln?V=n.DEPTH_COMPONENT32F:b===us&&(V=n.DEPTH_COMPONENT16),V}function T(R,b){return m(R)===!0||R.isFramebufferTexture&&R.minFilter!==en&&R.minFilter!==Rn?Math.log2(Math.max(b.width,b.height))+1:R.mipmaps!==void 0&&R.mipmaps.length>0?R.mipmaps.length:R.isCompressedTexture&&Array.isArray(R.image)?b.mipmaps.length:1}function w(R){let b=R.target;b.removeEventListener("dispose",w),P(b),b.isVideoTexture&&u.delete(b)}function C(R){let b=R.target;b.removeEventListener("dispose",C),S(b)}function P(R){let b=r.get(R);if(b.__webglInit===void 0)return;let V=R.source,J=f.get(V);if(J){let te=J[b.__cacheKey];te.usedTimes--,te.usedTimes===0&&y(R),Object.keys(J).length===0&&f.delete(V)}r.remove(R)}function y(R){let b=r.get(R);n.deleteTexture(b.__webglTexture);let V=R.source,J=f.get(V);delete J[b.__cacheKey],o.memory.textures--}function S(R){let b=r.get(R);if(R.depthTexture&&(R.depthTexture.dispose(),r.remove(R.depthTexture)),R.isWebGLCubeRenderTarget)for(let J=0;J<6;J++){if(Array.isArray(b.__webglFramebuffer[J]))for(let te=0;te<b.__webglFramebuffer[J].length;te++)n.deleteFramebuffer(b.__webglFramebuffer[J][te]);else n.deleteFramebuffer(b.__webglFramebuffer[J]);b.__webglDepthbuffer&&n.deleteRenderbuffer(b.__webglDepthbuffer[J])}else{if(Array.isArray(b.__webglFramebuffer))for(let J=0;J<b.__webglFramebuffer.length;J++)n.deleteFramebuffer(b.__webglFramebuffer[J]);else n.deleteFramebuffer(b.__webglFramebuffer);if(b.__webglDepthbuffer&&n.deleteRenderbuffer(b.__webglDepthbuffer),b.__webglMultisampledFramebuffer&&n.deleteFramebuffer(b.__webglMultisampledFramebuffer),b.__webglColorRenderbuffer)for(let J=0;J<b.__webglColorRenderbuffer.length;J++)b.__webglColorRenderbuffer[J]&&n.deleteRenderbuffer(b.__webglColorRenderbuffer[J]);b.__webglDepthRenderbuffer&&n.deleteRenderbuffer(b.__webglDepthRenderbuffer)}let V=R.textures;for(let J=0,te=V.length;J<te;J++){let $=r.get(V[J]);$.__webglTexture&&(n.deleteTexture($.__webglTexture),o.memory.textures--),r.remove(V[J])}r.remove(R)}let E=0;function D(){E=0}function L(){let R=E;return R>=i.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+R+" texture units while this GPU supports only "+i.maxTextures),E+=1,R}function U(R){let b=[];return b.push(R.wrapS),b.push(R.wrapT),b.push(R.wrapR||0),b.push(R.magFilter),b.push(R.minFilter),b.push(R.anisotropy),b.push(R.internalFormat),b.push(R.format),b.push(R.type),b.push(R.generateMipmaps),b.push(R.premultiplyAlpha),b.push(R.flipY),b.push(R.unpackAlignment),b.push(R.colorSpace),b.join()}function O(R,b){let V=r.get(R);if(R.isVideoTexture&&ce(R),R.isRenderTargetTexture===!1&&R.version>0&&V.__version!==R.version){let J=R.image;if(J===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(J.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{X(V,R,b);return}}t.bindTexture(n.TEXTURE_2D,V.__webglTexture,n.TEXTURE0+b)}function k(R,b){let V=r.get(R);if(R.version>0&&V.__version!==R.version){X(V,R,b);return}t.bindTexture(n.TEXTURE_2D_ARRAY,V.__webglTexture,n.TEXTURE0+b)}function q(R,b){let V=r.get(R);if(R.version>0&&V.__version!==R.version){X(V,R,b);return}t.bindTexture(n.TEXTURE_3D,V.__webglTexture,n.TEXTURE0+b)}function H(R,b){let V=r.get(R);if(R.version>0&&V.__version!==R.version){re(V,R,b);return}t.bindTexture(n.TEXTURE_CUBE_MAP,V.__webglTexture,n.TEXTURE0+b)}let ne={[va]:n.REPEAT,[Dr]:n.CLAMP_TO_EDGE,[Sa]:n.MIRRORED_REPEAT},ue={[en]:n.NEAREST,[Mh]:n.NEAREST_MIPMAP_NEAREST,[_o]:n.NEAREST_MIPMAP_LINEAR,[Rn]:n.LINEAR,[ol]:n.LINEAR_MIPMAP_NEAREST,[kr]:n.LINEAR_MIPMAP_LINEAR},fe={[Th]:n.NEVER,[Lh]:n.ALWAYS,[Eh]:n.LESS,[Nu]:n.LEQUAL,[Ch]:n.EQUAL,[Ih]:n.GEQUAL,[Rh]:n.GREATER,[Ph]:n.NOTEQUAL};function Te(R,b){if(b.type===Ln&&e.has("OES_texture_float_linear")===!1&&(b.magFilter===Rn||b.magFilter===ol||b.magFilter===_o||b.magFilter===kr||b.minFilter===Rn||b.minFilter===ol||b.minFilter===_o||b.minFilter===kr)&&console.warn("THREE.WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),n.texParameteri(R,n.TEXTURE_WRAP_S,ne[b.wrapS]),n.texParameteri(R,n.TEXTURE_WRAP_T,ne[b.wrapT]),(R===n.TEXTURE_3D||R===n.TEXTURE_2D_ARRAY)&&n.texParameteri(R,n.TEXTURE_WRAP_R,ne[b.wrapR]),n.texParameteri(R,n.TEXTURE_MAG_FILTER,ue[b.magFilter]),n.texParameteri(R,n.TEXTURE_MIN_FILTER,ue[b.minFilter]),b.compareFunction&&(n.texParameteri(R,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(R,n.TEXTURE_COMPARE_FUNC,fe[b.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){if(b.magFilter===en||b.minFilter!==_o&&b.minFilter!==kr||b.type===Ln&&e.has("OES_texture_float_linear")===!1)return;if(b.anisotropy>1||r.get(b).__currentAnisotropy){let V=e.get("EXT_texture_filter_anisotropic");n.texParameterf(R,V.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(b.anisotropy,i.getMaxAnisotropy())),r.get(b).__currentAnisotropy=b.anisotropy}}}function De(R,b){let V=!1;R.__webglInit===void 0&&(R.__webglInit=!0,b.addEventListener("dispose",w));let J=b.source,te=f.get(J);te===void 0&&(te={},f.set(J,te));let $=U(b);if($!==R.__cacheKey){te[$]===void 0&&(te[$]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,V=!0),te[$].usedTimes++;let Le=te[R.__cacheKey];Le!==void 0&&(te[R.__cacheKey].usedTimes--,Le.usedTimes===0&&y(b)),R.__cacheKey=$,R.__webglTexture=te[$].texture}return V}function X(R,b,V){let J=n.TEXTURE_2D;(b.isDataArrayTexture||b.isCompressedArrayTexture)&&(J=n.TEXTURE_2D_ARRAY),b.isData3DTexture&&(J=n.TEXTURE_3D);let te=De(R,b),$=b.source;t.bindTexture(J,R.__webglTexture,n.TEXTURE0+V);let Le=r.get($);if($.version!==Le.__version||te===!0){t.activeTexture(n.TEXTURE0+V);let me=et.getPrimaries(et.workingColorSpace),we=b.colorSpace===mr?null:et.getPrimaries(b.colorSpace),$e=b.colorSpace===mr||me===we?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,b.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,b.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,b.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,$e);let ae=x(b.image,!1,i.maxTextureSize);ae=Fe(b,ae);let Ee=s.convert(b.format,b.colorSpace),Be=s.convert(b.type),ke=_(b.internalFormat,Ee,Be,b.colorSpace,b.isVideoTexture);Te(J,b);let Ce,je=b.mipmaps,Xe=b.isVideoTexture!==!0,lt=Le.__version===void 0||te===!0,F=$.dataReady,ge=T(b,ae);if(b.isDepthTexture)ke=v(b.format===li,b.type),lt&&(Xe?t.texStorage2D(n.TEXTURE_2D,1,ke,ae.width,ae.height):t.texImage2D(n.TEXTURE_2D,0,ke,ae.width,ae.height,0,Ee,Be,null));else if(b.isDataTexture)if(je.length>0){Xe&&lt&&t.texStorage2D(n.TEXTURE_2D,ge,ke,je[0].width,je[0].height);for(let Y=0,j=je.length;Y<j;Y++)Ce=je[Y],Xe?F&&t.texSubImage2D(n.TEXTURE_2D,Y,0,0,Ce.width,Ce.height,Ee,Be,Ce.data):t.texImage2D(n.TEXTURE_2D,Y,ke,Ce.width,Ce.height,0,Ee,Be,Ce.data);b.generateMipmaps=!1}else Xe?(lt&&t.texStorage2D(n.TEXTURE_2D,ge,ke,ae.width,ae.height),F&&t.texSubImage2D(n.TEXTURE_2D,0,0,0,ae.width,ae.height,Ee,Be,ae.data)):t.texImage2D(n.TEXTURE_2D,0,ke,ae.width,ae.height,0,Ee,Be,ae.data);else if(b.isCompressedTexture)if(b.isCompressedArrayTexture){Xe&&lt&&t.texStorage3D(n.TEXTURE_2D_ARRAY,ge,ke,je[0].width,je[0].height,ae.depth);for(let Y=0,j=je.length;Y<j;Y++)if(Ce=je[Y],b.format!==_n)if(Ee!==null)if(Xe){if(F)if(b.layerUpdates.size>0){let ve=Gu(Ce.width,Ce.height,b.format,b.type);for(let _e of b.layerUpdates){let We=Ce.data.subarray(_e*ve/Ce.data.BYTES_PER_ELEMENT,(_e+1)*ve/Ce.data.BYTES_PER_ELEMENT);t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,Y,0,0,_e,Ce.width,Ce.height,1,Ee,We)}b.clearLayerUpdates()}else t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,Y,0,0,0,Ce.width,Ce.height,ae.depth,Ee,Ce.data)}else t.compressedTexImage3D(n.TEXTURE_2D_ARRAY,Y,ke,Ce.width,Ce.height,ae.depth,0,Ce.data,0,0);else console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else Xe?F&&t.texSubImage3D(n.TEXTURE_2D_ARRAY,Y,0,0,0,Ce.width,Ce.height,ae.depth,Ee,Be,Ce.data):t.texImage3D(n.TEXTURE_2D_ARRAY,Y,ke,Ce.width,Ce.height,ae.depth,0,Ee,Be,Ce.data)}else{Xe&&lt&&t.texStorage2D(n.TEXTURE_2D,ge,ke,je[0].width,je[0].height);for(let Y=0,j=je.length;Y<j;Y++)Ce=je[Y],b.format!==_n?Ee!==null?Xe?F&&t.compressedTexSubImage2D(n.TEXTURE_2D,Y,0,0,Ce.width,Ce.height,Ee,Ce.data):t.compressedTexImage2D(n.TEXTURE_2D,Y,ke,Ce.width,Ce.height,0,Ce.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):Xe?F&&t.texSubImage2D(n.TEXTURE_2D,Y,0,0,Ce.width,Ce.height,Ee,Be,Ce.data):t.texImage2D(n.TEXTURE_2D,Y,ke,Ce.width,Ce.height,0,Ee,Be,Ce.data)}else if(b.isDataArrayTexture)if(Xe){if(lt&&t.texStorage3D(n.TEXTURE_2D_ARRAY,ge,ke,ae.width,ae.height,ae.depth),F)if(b.layerUpdates.size>0){let Y=Gu(ae.width,ae.height,b.format,b.type);for(let j of b.layerUpdates){let ve=ae.data.subarray(j*Y/ae.data.BYTES_PER_ELEMENT,(j+1)*Y/ae.data.BYTES_PER_ELEMENT);t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,j,ae.width,ae.height,1,Ee,Be,ve)}b.clearLayerUpdates()}else t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,ae.width,ae.height,ae.depth,Ee,Be,ae.data)}else t.texImage3D(n.TEXTURE_2D_ARRAY,0,ke,ae.width,ae.height,ae.depth,0,Ee,Be,ae.data);else if(b.isData3DTexture)Xe?(lt&&t.texStorage3D(n.TEXTURE_3D,ge,ke,ae.width,ae.height,ae.depth),F&&t.texSubImage3D(n.TEXTURE_3D,0,0,0,0,ae.width,ae.height,ae.depth,Ee,Be,ae.data)):t.texImage3D(n.TEXTURE_3D,0,ke,ae.width,ae.height,ae.depth,0,Ee,Be,ae.data);else if(b.isFramebufferTexture){if(lt)if(Xe)t.texStorage2D(n.TEXTURE_2D,ge,ke,ae.width,ae.height);else{let Y=ae.width,j=ae.height;for(let ve=0;ve<ge;ve++)t.texImage2D(n.TEXTURE_2D,ve,ke,Y,j,0,Ee,Be,null),Y>>=1,j>>=1}}else if(je.length>0){if(Xe&&lt){let Y=pe(je[0]);t.texStorage2D(n.TEXTURE_2D,ge,ke,Y.width,Y.height)}for(let Y=0,j=je.length;Y<j;Y++)Ce=je[Y],Xe?F&&t.texSubImage2D(n.TEXTURE_2D,Y,0,0,Ee,Be,Ce):t.texImage2D(n.TEXTURE_2D,Y,ke,Ee,Be,Ce);b.generateMipmaps=!1}else if(Xe){if(lt){let Y=pe(ae);t.texStorage2D(n.TEXTURE_2D,ge,ke,Y.width,Y.height)}F&&t.texSubImage2D(n.TEXTURE_2D,0,0,0,Ee,Be,ae)}else t.texImage2D(n.TEXTURE_2D,0,ke,Ee,Be,ae);m(b)&&p(J),Le.__version=$.version,b.onUpdate&&b.onUpdate(b)}R.__version=b.version}function re(R,b,V){if(b.image.length!==6)return;let J=De(R,b),te=b.source;t.bindTexture(n.TEXTURE_CUBE_MAP,R.__webglTexture,n.TEXTURE0+V);let $=r.get(te);if(te.version!==$.__version||J===!0){t.activeTexture(n.TEXTURE0+V);let Le=et.getPrimaries(et.workingColorSpace),me=b.colorSpace===mr?null:et.getPrimaries(b.colorSpace),we=b.colorSpace===mr||Le===me?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,b.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,b.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,b.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,we);let $e=b.isCompressedTexture||b.image[0].isCompressedTexture,ae=b.image[0]&&b.image[0].isDataTexture,Ee=[];for(let j=0;j<6;j++)!$e&&!ae?Ee[j]=x(b.image[j],!0,i.maxCubemapSize):Ee[j]=ae?b.image[j].image:b.image[j],Ee[j]=Fe(b,Ee[j]);let Be=Ee[0],ke=s.convert(b.format,b.colorSpace),Ce=s.convert(b.type),je=_(b.internalFormat,ke,Ce,b.colorSpace),Xe=b.isVideoTexture!==!0,lt=$.__version===void 0||J===!0,F=te.dataReady,ge=T(b,Be);Te(n.TEXTURE_CUBE_MAP,b);let Y;if($e){Xe&&lt&&t.texStorage2D(n.TEXTURE_CUBE_MAP,ge,je,Be.width,Be.height);for(let j=0;j<6;j++){Y=Ee[j].mipmaps;for(let ve=0;ve<Y.length;ve++){let _e=Y[ve];b.format!==_n?ke!==null?Xe?F&&t.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+j,ve,0,0,_e.width,_e.height,ke,_e.data):t.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+j,ve,je,_e.width,_e.height,0,_e.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):Xe?F&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+j,ve,0,0,_e.width,_e.height,ke,Ce,_e.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+j,ve,je,_e.width,_e.height,0,ke,Ce,_e.data)}}}else{if(Y=b.mipmaps,Xe&&lt){Y.length>0&&ge++;let j=pe(Ee[0]);t.texStorage2D(n.TEXTURE_CUBE_MAP,ge,je,j.width,j.height)}for(let j=0;j<6;j++)if(ae){Xe?F&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+j,0,0,0,Ee[j].width,Ee[j].height,ke,Ce,Ee[j].data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+j,0,je,Ee[j].width,Ee[j].height,0,ke,Ce,Ee[j].data);for(let ve=0;ve<Y.length;ve++){let We=Y[ve].image[j].image;Xe?F&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+j,ve+1,0,0,We.width,We.height,ke,Ce,We.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+j,ve+1,je,We.width,We.height,0,ke,Ce,We.data)}}else{Xe?F&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+j,0,0,0,ke,Ce,Ee[j]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+j,0,je,ke,Ce,Ee[j]);for(let ve=0;ve<Y.length;ve++){let _e=Y[ve];Xe?F&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+j,ve+1,0,0,ke,Ce,_e.image[j]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+j,ve+1,je,ke,Ce,_e.image[j])}}}m(b)&&p(n.TEXTURE_CUBE_MAP),$.__version=te.version,b.onUpdate&&b.onUpdate(b)}R.__version=b.version}function Se(R,b,V,J,te,$){let Le=s.convert(V.format,V.colorSpace),me=s.convert(V.type),we=_(V.internalFormat,Le,me,V.colorSpace),$e=r.get(b),ae=r.get(V);if(ae.__renderTarget=b,!$e.__hasExternalTextures){let Ee=Math.max(1,b.width>>$),Be=Math.max(1,b.height>>$);te===n.TEXTURE_3D||te===n.TEXTURE_2D_ARRAY?t.texImage3D(te,$,we,Ee,Be,b.depth,0,Le,me,null):t.texImage2D(te,$,we,Ee,Be,0,Le,me,null)}t.bindFramebuffer(n.FRAMEBUFFER,R),be(b)?a.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,J,te,ae.__webglTexture,0,ee(b)):(te===n.TEXTURE_2D||te>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&te<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,J,te,ae.__webglTexture,$),t.bindFramebuffer(n.FRAMEBUFFER,null)}function oe(R,b,V){if(n.bindRenderbuffer(n.RENDERBUFFER,R),b.depthBuffer){let J=b.depthTexture,te=J&&J.isDepthTexture?J.type:null,$=v(b.stencilBuffer,te),Le=b.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,me=ee(b);be(b)?a.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,me,$,b.width,b.height):V?n.renderbufferStorageMultisample(n.RENDERBUFFER,me,$,b.width,b.height):n.renderbufferStorage(n.RENDERBUFFER,$,b.width,b.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,Le,n.RENDERBUFFER,R)}else{let J=b.textures;for(let te=0;te<J.length;te++){let $=J[te],Le=s.convert($.format,$.colorSpace),me=s.convert($.type),we=_($.internalFormat,Le,me,$.colorSpace),$e=ee(b);V&&be(b)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,$e,we,b.width,b.height):be(b)?a.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,$e,we,b.width,b.height):n.renderbufferStorage(n.RENDERBUFFER,we,b.width,b.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function Pe(R,b){if(b&&b.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(t.bindFramebuffer(n.FRAMEBUFFER,R),!(b.depthTexture&&b.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");let J=r.get(b.depthTexture);J.__renderTarget=b,(!J.__webglTexture||b.depthTexture.image.width!==b.width||b.depthTexture.image.height!==b.height)&&(b.depthTexture.image.width=b.width,b.depthTexture.image.height=b.height,b.depthTexture.needsUpdate=!0),O(b.depthTexture,0);let te=J.__webglTexture,$=ee(b);if(b.depthTexture.format===si)be(b)?a.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,te,0,$):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,te,0);else if(b.depthTexture.format===li)be(b)?a.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,te,0,$):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,te,0);else throw new Error("Unknown depthTexture format")}function Ie(R){let b=r.get(R),V=R.isWebGLCubeRenderTarget===!0;if(b.__boundDepthTexture!==R.depthTexture){let J=R.depthTexture;if(b.__depthDisposeCallback&&b.__depthDisposeCallback(),J){let te=()=>{delete b.__boundDepthTexture,delete b.__depthDisposeCallback,J.removeEventListener("dispose",te)};J.addEventListener("dispose",te),b.__depthDisposeCallback=te}b.__boundDepthTexture=J}if(R.depthTexture&&!b.__autoAllocateDepthBuffer){if(V)throw new Error("target.depthTexture not supported in Cube render targets");Pe(b.__webglFramebuffer,R)}else if(V){b.__webglDepthbuffer=[];for(let J=0;J<6;J++)if(t.bindFramebuffer(n.FRAMEBUFFER,b.__webglFramebuffer[J]),b.__webglDepthbuffer[J]===void 0)b.__webglDepthbuffer[J]=n.createRenderbuffer(),oe(b.__webglDepthbuffer[J],R,!1);else{let te=R.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,$=b.__webglDepthbuffer[J];n.bindRenderbuffer(n.RENDERBUFFER,$),n.framebufferRenderbuffer(n.FRAMEBUFFER,te,n.RENDERBUFFER,$)}}else if(t.bindFramebuffer(n.FRAMEBUFFER,b.__webglFramebuffer),b.__webglDepthbuffer===void 0)b.__webglDepthbuffer=n.createRenderbuffer(),oe(b.__webglDepthbuffer,R,!1);else{let J=R.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,te=b.__webglDepthbuffer;n.bindRenderbuffer(n.RENDERBUFFER,te),n.framebufferRenderbuffer(n.FRAMEBUFFER,J,n.RENDERBUFFER,te)}t.bindFramebuffer(n.FRAMEBUFFER,null)}function Me(R,b,V){let J=r.get(R);b!==void 0&&Se(J.__webglFramebuffer,R,R.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),V!==void 0&&Ie(R)}function Oe(R){let b=R.texture,V=r.get(R),J=r.get(b);R.addEventListener("dispose",C);let te=R.textures,$=R.isWebGLCubeRenderTarget===!0,Le=te.length>1;if(Le||(J.__webglTexture===void 0&&(J.__webglTexture=n.createTexture()),J.__version=b.version,o.memory.textures++),$){V.__webglFramebuffer=[];for(let me=0;me<6;me++)if(b.mipmaps&&b.mipmaps.length>0){V.__webglFramebuffer[me]=[];for(let we=0;we<b.mipmaps.length;we++)V.__webglFramebuffer[me][we]=n.createFramebuffer()}else V.__webglFramebuffer[me]=n.createFramebuffer()}else{if(b.mipmaps&&b.mipmaps.length>0){V.__webglFramebuffer=[];for(let me=0;me<b.mipmaps.length;me++)V.__webglFramebuffer[me]=n.createFramebuffer()}else V.__webglFramebuffer=n.createFramebuffer();if(Le)for(let me=0,we=te.length;me<we;me++){let $e=r.get(te[me]);$e.__webglTexture===void 0&&($e.__webglTexture=n.createTexture(),o.memory.textures++)}if(R.samples>0&&be(R)===!1){V.__webglMultisampledFramebuffer=n.createFramebuffer(),V.__webglColorRenderbuffer=[],t.bindFramebuffer(n.FRAMEBUFFER,V.__webglMultisampledFramebuffer);for(let me=0;me<te.length;me++){let we=te[me];V.__webglColorRenderbuffer[me]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,V.__webglColorRenderbuffer[me]);let $e=s.convert(we.format,we.colorSpace),ae=s.convert(we.type),Ee=_(we.internalFormat,$e,ae,we.colorSpace,R.isXRRenderTarget===!0),Be=ee(R);n.renderbufferStorageMultisample(n.RENDERBUFFER,Be,Ee,R.width,R.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+me,n.RENDERBUFFER,V.__webglColorRenderbuffer[me])}n.bindRenderbuffer(n.RENDERBUFFER,null),R.depthBuffer&&(V.__webglDepthRenderbuffer=n.createRenderbuffer(),oe(V.__webglDepthRenderbuffer,R,!0)),t.bindFramebuffer(n.FRAMEBUFFER,null)}}if($){t.bindTexture(n.TEXTURE_CUBE_MAP,J.__webglTexture),Te(n.TEXTURE_CUBE_MAP,b);for(let me=0;me<6;me++)if(b.mipmaps&&b.mipmaps.length>0)for(let we=0;we<b.mipmaps.length;we++)Se(V.__webglFramebuffer[me][we],R,b,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+me,we);else Se(V.__webglFramebuffer[me],R,b,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+me,0);m(b)&&p(n.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(Le){for(let me=0,we=te.length;me<we;me++){let $e=te[me],ae=r.get($e);t.bindTexture(n.TEXTURE_2D,ae.__webglTexture),Te(n.TEXTURE_2D,$e),Se(V.__webglFramebuffer,R,$e,n.COLOR_ATTACHMENT0+me,n.TEXTURE_2D,0),m($e)&&p(n.TEXTURE_2D)}t.unbindTexture()}else{let me=n.TEXTURE_2D;if((R.isWebGL3DRenderTarget||R.isWebGLArrayRenderTarget)&&(me=R.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY),t.bindTexture(me,J.__webglTexture),Te(me,b),b.mipmaps&&b.mipmaps.length>0)for(let we=0;we<b.mipmaps.length;we++)Se(V.__webglFramebuffer[we],R,b,n.COLOR_ATTACHMENT0,me,we);else Se(V.__webglFramebuffer,R,b,n.COLOR_ATTACHMENT0,me,0);m(b)&&p(me),t.unbindTexture()}R.depthBuffer&&Ie(R)}function Z(R){let b=R.textures;for(let V=0,J=b.length;V<J;V++){let te=b[V];if(m(te)){let $=M(R),Le=r.get(te).__webglTexture;t.bindTexture($,Le),p($),t.unbindTexture()}}}let ie=[],I=[];function ye(R){if(R.samples>0){if(be(R)===!1){let b=R.textures,V=R.width,J=R.height,te=n.COLOR_BUFFER_BIT,$=R.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,Le=r.get(R),me=b.length>1;if(me)for(let we=0;we<b.length;we++)t.bindFramebuffer(n.FRAMEBUFFER,Le.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+we,n.RENDERBUFFER,null),t.bindFramebuffer(n.FRAMEBUFFER,Le.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+we,n.TEXTURE_2D,null,0);t.bindFramebuffer(n.READ_FRAMEBUFFER,Le.__webglMultisampledFramebuffer),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Le.__webglFramebuffer);for(let we=0;we<b.length;we++){if(R.resolveDepthBuffer&&(R.depthBuffer&&(te|=n.DEPTH_BUFFER_BIT),R.stencilBuffer&&R.resolveStencilBuffer&&(te|=n.STENCIL_BUFFER_BIT)),me){n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,Le.__webglColorRenderbuffer[we]);let $e=r.get(b[we]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,$e,0)}n.blitFramebuffer(0,0,V,J,0,0,V,J,te,n.NEAREST),l===!0&&(ie.length=0,I.length=0,ie.push(n.COLOR_ATTACHMENT0+we),R.depthBuffer&&R.resolveDepthBuffer===!1&&(ie.push($),I.push($),n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,I)),n.invalidateFramebuffer(n.READ_FRAMEBUFFER,ie))}if(t.bindFramebuffer(n.READ_FRAMEBUFFER,null),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),me)for(let we=0;we<b.length;we++){t.bindFramebuffer(n.FRAMEBUFFER,Le.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+we,n.RENDERBUFFER,Le.__webglColorRenderbuffer[we]);let $e=r.get(b[we]).__webglTexture;t.bindFramebuffer(n.FRAMEBUFFER,Le.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+we,n.TEXTURE_2D,$e,0)}t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Le.__webglMultisampledFramebuffer)}else if(R.depthBuffer&&R.resolveDepthBuffer===!1&&l){let b=R.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[b])}}}function ee(R){return Math.min(i.maxSamples,R.samples)}function be(R){let b=r.get(R);return R.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&b.__useRenderToTexture!==!1}function ce(R){let b=o.render.frame;u.get(R)!==b&&(u.set(R,b),R.update())}function Fe(R,b){let V=R.colorSpace,J=R.format,te=R.type;return R.isCompressedTexture===!0||R.isVideoTexture===!0||V!==ci&&V!==mr&&(et.getTransfer(V)===ot?(J!==_n||te!==Wn)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",V)),b}function pe(R){return typeof HTMLImageElement<"u"&&R instanceof HTMLImageElement?(c.width=R.naturalWidth||R.width,c.height=R.naturalHeight||R.height):typeof VideoFrame<"u"&&R instanceof VideoFrame?(c.width=R.displayWidth,c.height=R.displayHeight):(c.width=R.width,c.height=R.height),c}this.allocateTextureUnit=L,this.resetTextureUnits=D,this.setTexture2D=O,this.setTexture2DArray=k,this.setTexture3D=q,this.setTextureCube=H,this.rebindTextures=Me,this.setupRenderTarget=Oe,this.updateRenderTargetMipmap=Z,this.updateMultisampleRenderTarget=ye,this.setupDepthRenderbuffer=Ie,this.setupFrameBufferTexture=Se,this.useMultisampledRTT=be}function z2(n,e){function t(r,i=mr){let s,o=et.getTransfer(i);if(r===Wn)return n.UNSIGNED_BYTE;if(r===ll)return n.UNSIGNED_SHORT_4_4_4_4;if(r===cl)return n.UNSIGNED_SHORT_5_5_5_1;if(r===Cu)return n.UNSIGNED_INT_5_9_9_9_REV;if(r===Tu)return n.BYTE;if(r===Eu)return n.SHORT;if(r===us)return n.UNSIGNED_SHORT;if(r===al)return n.INT;if(r===zr)return n.UNSIGNED_INT;if(r===Ln)return n.FLOAT;if(r===fs)return n.HALF_FLOAT;if(r===Ru)return n.ALPHA;if(r===Pu)return n.RGB;if(r===_n)return n.RGBA;if(r===Iu)return n.LUMINANCE;if(r===Lu)return n.LUMINANCE_ALPHA;if(r===si)return n.DEPTH_COMPONENT;if(r===li)return n.DEPTH_STENCIL;if(r===ul)return n.RED;if(r===fl)return n.RED_INTEGER;if(r===Du)return n.RG;if(r===dl)return n.RG_INTEGER;if(r===hl)return n.RGBA_INTEGER;if(r===yo||r===vo||r===So||r===Mo)if(o===ot)if(s=e.get("WEBGL_compressed_texture_s3tc_srgb"),s!==null){if(r===yo)return s.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(r===vo)return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(r===So)return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(r===Mo)return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(s=e.get("WEBGL_compressed_texture_s3tc"),s!==null){if(r===yo)return s.COMPRESSED_RGB_S3TC_DXT1_EXT;if(r===vo)return s.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(r===So)return s.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(r===Mo)return s.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(r===pl||r===ml||r===gl||r===xl)if(s=e.get("WEBGL_compressed_texture_pvrtc"),s!==null){if(r===pl)return s.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(r===ml)return s.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(r===gl)return s.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(r===xl)return s.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(r===_l||r===yl||r===vl)if(s=e.get("WEBGL_compressed_texture_etc"),s!==null){if(r===_l||r===yl)return o===ot?s.COMPRESSED_SRGB8_ETC2:s.COMPRESSED_RGB8_ETC2;if(r===vl)return o===ot?s.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:s.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(r===Sl||r===Ml||r===bl||r===wl||r===Al||r===Tl||r===El||r===Cl||r===Rl||r===Pl||r===Il||r===Ll||r===Dl||r===Ul)if(s=e.get("WEBGL_compressed_texture_astc"),s!==null){if(r===Sl)return o===ot?s.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:s.COMPRESSED_RGBA_ASTC_4x4_KHR;if(r===Ml)return o===ot?s.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:s.COMPRESSED_RGBA_ASTC_5x4_KHR;if(r===bl)return o===ot?s.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:s.COMPRESSED_RGBA_ASTC_5x5_KHR;if(r===wl)return o===ot?s.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:s.COMPRESSED_RGBA_ASTC_6x5_KHR;if(r===Al)return o===ot?s.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:s.COMPRESSED_RGBA_ASTC_6x6_KHR;if(r===Tl)return o===ot?s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:s.COMPRESSED_RGBA_ASTC_8x5_KHR;if(r===El)return o===ot?s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:s.COMPRESSED_RGBA_ASTC_8x6_KHR;if(r===Cl)return o===ot?s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:s.COMPRESSED_RGBA_ASTC_8x8_KHR;if(r===Rl)return o===ot?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:s.COMPRESSED_RGBA_ASTC_10x5_KHR;if(r===Pl)return o===ot?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:s.COMPRESSED_RGBA_ASTC_10x6_KHR;if(r===Il)return o===ot?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:s.COMPRESSED_RGBA_ASTC_10x8_KHR;if(r===Ll)return o===ot?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:s.COMPRESSED_RGBA_ASTC_10x10_KHR;if(r===Dl)return o===ot?s.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:s.COMPRESSED_RGBA_ASTC_12x10_KHR;if(r===Ul)return o===ot?s.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:s.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(r===bo||r===Fl||r===Nl)if(s=e.get("EXT_texture_compression_bptc"),s!==null){if(r===bo)return o===ot?s.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:s.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(r===Fl)return s.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(r===Nl)return s.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(r===Uu||r===Bl||r===Ol||r===kl)if(s=e.get("EXT_texture_compression_rgtc"),s!==null){if(r===bo)return s.COMPRESSED_RED_RGTC1_EXT;if(r===Bl)return s.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(r===Ol)return s.COMPRESSED_RED_GREEN_RGTC2_EXT;if(r===kl)return s.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return r===_i?n.UNSIGNED_INT_24_8:n[r]!==void 0?n[r]:null}return{convert:t}}var H2={type:"move"},Ao=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new dr,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new dr,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new N,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new N),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new dr,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new N,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new N),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let r of e.hand.values())this._getHandJoint(t,r)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,r){let i=null,s=null,o=null,a=this._targetRay,l=this._grip,c=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(c&&e.hand){o=!0;for(let x of e.hand.values()){let m=t.getJointPose(x,r),p=this._getHandJoint(c,x);m!==null&&(p.matrix.fromArray(m.transform.matrix),p.matrix.decompose(p.position,p.rotation,p.scale),p.matrixWorldNeedsUpdate=!0,p.jointRadius=m.radius),p.visible=m!==null}let u=c.joints["index-finger-tip"],d=c.joints["thumb-tip"],f=u.position.distanceTo(d.position),h=.02,g=.005;c.inputState.pinching&&f>h+g?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!c.inputState.pinching&&f<=h-g&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else l!==null&&e.gripSpace&&(s=t.getPose(e.gripSpace,r),s!==null&&(l.matrix.fromArray(s.transform.matrix),l.matrix.decompose(l.position,l.rotation,l.scale),l.matrixWorldNeedsUpdate=!0,s.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(s.linearVelocity)):l.hasLinearVelocity=!1,s.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(s.angularVelocity)):l.hasAngularVelocity=!1));a!==null&&(i=t.getPose(e.targetRaySpace,r),i===null&&s!==null&&(i=s),i!==null&&(a.matrix.fromArray(i.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,i.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(i.linearVelocity)):a.hasLinearVelocity=!1,i.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(i.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(H2)))}return a!==null&&(a.visible=i!==null),l!==null&&(l.visible=s!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let r=new dr;r.matrixAutoUpdate=!1,r.visible=!1,e.joints[t.jointName]=r,e.add(r)}return e.joints[t.jointName]}},V2=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,G2=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`,nf=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t,r){if(this.texture===null){let i=new tn,s=e.properties.get(i);s.__webglTexture=t.texture,(t.depthNear!=r.depthNear||t.depthFar!=r.depthFar)&&(this.depthNear=t.depthNear,this.depthFar=t.depthFar),this.texture=i}}getMesh(e){if(this.texture!==null&&this.mesh===null){let t=e.cameras[0].viewport,r=new In({vertexShader:V2,fragmentShader:G2,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new zt(new uo(20,20),r)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},rf=class extends cr{constructor(e,t){super();let r=this,i=null,s=1,o=null,a="local-floor",l=1,c=null,u=null,d=null,f=null,h=null,g=null,x=new nf,m=t.getContextAttributes(),p=null,M=null,_=[],v=[],T=new de,w=null,C=new Qt;C.viewport=new mt;let P=new Qt;P.viewport=new mt;let y=[C,P],S=new Ja,E=null,D=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(X){let re=_[X];return re===void 0&&(re=new Ao,_[X]=re),re.getTargetRaySpace()},this.getControllerGrip=function(X){let re=_[X];return re===void 0&&(re=new Ao,_[X]=re),re.getGripSpace()},this.getHand=function(X){let re=_[X];return re===void 0&&(re=new Ao,_[X]=re),re.getHandSpace()};function L(X){let re=v.indexOf(X.inputSource);if(re===-1)return;let Se=_[re];Se!==void 0&&(Se.update(X.inputSource,X.frame,c||o),Se.dispatchEvent({type:X.type,data:X.inputSource}))}function U(){i.removeEventListener("select",L),i.removeEventListener("selectstart",L),i.removeEventListener("selectend",L),i.removeEventListener("squeeze",L),i.removeEventListener("squeezestart",L),i.removeEventListener("squeezeend",L),i.removeEventListener("end",U),i.removeEventListener("inputsourceschange",O);for(let X=0;X<_.length;X++){let re=v[X];re!==null&&(v[X]=null,_[X].disconnect(re))}E=null,D=null,x.reset(),e.setRenderTarget(p),h=null,f=null,d=null,i=null,M=null,De.stop(),r.isPresenting=!1,e.setPixelRatio(w),e.setSize(T.width,T.height,!1),r.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(X){s=X,r.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(X){a=X,r.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(X){c=X},this.getBaseLayer=function(){return f!==null?f:h},this.getBinding=function(){return d},this.getFrame=function(){return g},this.getSession=function(){return i},this.setSession=async function(X){if(i=X,i!==null){if(p=e.getRenderTarget(),i.addEventListener("select",L),i.addEventListener("selectstart",L),i.addEventListener("selectend",L),i.addEventListener("squeeze",L),i.addEventListener("squeezestart",L),i.addEventListener("squeezeend",L),i.addEventListener("end",U),i.addEventListener("inputsourceschange",O),m.xrCompatible!==!0&&await t.makeXRCompatible(),w=e.getPixelRatio(),e.getSize(T),i.renderState.layers===void 0){let re={antialias:m.antialias,alpha:!0,depth:m.depth,stencil:m.stencil,framebufferScaleFactor:s};h=new XRWebGLLayer(i,t,re),i.updateRenderState({baseLayer:h}),e.setPixelRatio(1),e.setSize(h.framebufferWidth,h.framebufferHeight,!1),M=new Vn(h.framebufferWidth,h.framebufferHeight,{format:_n,type:Wn,colorSpace:e.outputColorSpace,stencilBuffer:m.stencil})}else{let re=null,Se=null,oe=null;m.depth&&(oe=m.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,re=m.stencil?li:si,Se=m.stencil?_i:zr);let Pe={colorFormat:t.RGBA8,depthFormat:oe,scaleFactor:s};d=new XRWebGLBinding(i,t),f=d.createProjectionLayer(Pe),i.updateRenderState({layers:[f]}),e.setPixelRatio(1),e.setSize(f.textureWidth,f.textureHeight,!1),M=new Vn(f.textureWidth,f.textureHeight,{format:_n,type:Wn,depthTexture:new Qs(f.textureWidth,f.textureHeight,Se,void 0,void 0,void 0,void 0,void 0,void 0,re),stencilBuffer:m.stencil,colorSpace:e.outputColorSpace,samples:m.antialias?4:0,resolveDepthBuffer:f.ignoreDepthValues===!1})}M.isXRRenderTarget=!0,this.setFoveation(l),c=null,o=await i.requestReferenceSpace(a),De.setContext(i),De.start(),r.isPresenting=!0,r.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(i!==null)return i.environmentBlendMode},this.getDepthTexture=function(){return x.getDepthTexture()};function O(X){for(let re=0;re<X.removed.length;re++){let Se=X.removed[re],oe=v.indexOf(Se);oe>=0&&(v[oe]=null,_[oe].disconnect(Se))}for(let re=0;re<X.added.length;re++){let Se=X.added[re],oe=v.indexOf(Se);if(oe===-1){for(let Ie=0;Ie<_.length;Ie++)if(Ie>=v.length){v.push(Se),oe=Ie;break}else if(v[Ie]===null){v[Ie]=Se,oe=Ie;break}if(oe===-1)break}let Pe=_[oe];Pe&&Pe.connect(Se)}}let k=new N,q=new N;function H(X,re,Se){k.setFromMatrixPosition(re.matrixWorld),q.setFromMatrixPosition(Se.matrixWorld);let oe=k.distanceTo(q),Pe=re.projectionMatrix.elements,Ie=Se.projectionMatrix.elements,Me=Pe[14]/(Pe[10]-1),Oe=Pe[14]/(Pe[10]+1),Z=(Pe[9]+1)/Pe[5],ie=(Pe[9]-1)/Pe[5],I=(Pe[8]-1)/Pe[0],ye=(Ie[8]+1)/Ie[0],ee=Me*I,be=Me*ye,ce=oe/(-I+ye),Fe=ce*-I;if(re.matrixWorld.decompose(X.position,X.quaternion,X.scale),X.translateX(Fe),X.translateZ(ce),X.matrixWorld.compose(X.position,X.quaternion,X.scale),X.matrixWorldInverse.copy(X.matrixWorld).invert(),Pe[10]===-1)X.projectionMatrix.copy(re.projectionMatrix),X.projectionMatrixInverse.copy(re.projectionMatrixInverse);else{let pe=Me+ce,R=Oe+ce,b=ee-Fe,V=be+(oe-Fe),J=Z*Oe/R*pe,te=ie*Oe/R*pe;X.projectionMatrix.makePerspective(b,V,J,te,pe,R),X.projectionMatrixInverse.copy(X.projectionMatrix).invert()}}function ne(X,re){re===null?X.matrixWorld.copy(X.matrix):X.matrixWorld.multiplyMatrices(re.matrixWorld,X.matrix),X.matrixWorldInverse.copy(X.matrixWorld).invert()}this.updateCamera=function(X){if(i===null)return;let re=X.near,Se=X.far;x.texture!==null&&(x.depthNear>0&&(re=x.depthNear),x.depthFar>0&&(Se=x.depthFar)),S.near=P.near=C.near=re,S.far=P.far=C.far=Se,(E!==S.near||D!==S.far)&&(i.updateRenderState({depthNear:S.near,depthFar:S.far}),E=S.near,D=S.far),C.layers.mask=X.layers.mask|2,P.layers.mask=X.layers.mask|4,S.layers.mask=C.layers.mask|P.layers.mask;let oe=X.parent,Pe=S.cameras;ne(S,oe);for(let Ie=0;Ie<Pe.length;Ie++)ne(Pe[Ie],oe);Pe.length===2?H(S,C,P):S.projectionMatrix.copy(C.projectionMatrix),ue(X,S,oe)};function ue(X,re,Se){Se===null?X.matrix.copy(re.matrixWorld):(X.matrix.copy(Se.matrixWorld),X.matrix.invert(),X.matrix.multiply(re.matrixWorld)),X.matrix.decompose(X.position,X.quaternion,X.scale),X.updateMatrixWorld(!0),X.projectionMatrix.copy(re.projectionMatrix),X.projectionMatrixInverse.copy(re.projectionMatrixInverse),X.isPerspectiveCamera&&(X.fov=ba*2*Math.atan(1/X.projectionMatrix.elements[5]),X.zoom=1)}this.getCamera=function(){return S},this.getFoveation=function(){if(!(f===null&&h===null))return l},this.setFoveation=function(X){l=X,f!==null&&(f.fixedFoveation=X),h!==null&&h.fixedFoveation!==void 0&&(h.fixedFoveation=X)},this.hasDepthSensing=function(){return x.texture!==null},this.getDepthSensingMesh=function(){return x.getMesh(S)};let fe=null;function Te(X,re){if(u=re.getViewerPose(c||o),g=re,u!==null){let Se=u.views;h!==null&&(e.setRenderTargetFramebuffer(M,h.framebuffer),e.setRenderTarget(M));let oe=!1;Se.length!==S.cameras.length&&(S.cameras.length=0,oe=!0);for(let Ie=0;Ie<Se.length;Ie++){let Me=Se[Ie],Oe=null;if(h!==null)Oe=h.getViewport(Me);else{let ie=d.getViewSubImage(f,Me);Oe=ie.viewport,Ie===0&&(e.setRenderTargetTextures(M,ie.colorTexture,f.ignoreDepthValues?void 0:ie.depthStencilTexture),e.setRenderTarget(M))}let Z=y[Ie];Z===void 0&&(Z=new Qt,Z.layers.enable(Ie),Z.viewport=new mt,y[Ie]=Z),Z.matrix.fromArray(Me.transform.matrix),Z.matrix.decompose(Z.position,Z.quaternion,Z.scale),Z.projectionMatrix.fromArray(Me.projectionMatrix),Z.projectionMatrixInverse.copy(Z.projectionMatrix).invert(),Z.viewport.set(Oe.x,Oe.y,Oe.width,Oe.height),Ie===0&&(S.matrix.copy(Z.matrix),S.matrix.decompose(S.position,S.quaternion,S.scale)),oe===!0&&S.cameras.push(Z)}let Pe=i.enabledFeatures;if(Pe&&Pe.includes("depth-sensing")){let Ie=d.getDepthInformation(Se[0]);Ie&&Ie.isValid&&Ie.texture&&x.init(e,Ie,i.renderState)}}for(let Se=0;Se<_.length;Se++){let oe=v[Se],Pe=_[Se];oe!==null&&Pe!==void 0&&Pe.update(oe,re,c||o)}fe&&fe(X,re),re.detectedPlanes&&r.dispatchEvent({type:"planesdetected",data:re}),g=null}let De=new dp;De.setAnimationLoop(Te),this.setAnimationLoop=function(X){fe=X},this.dispose=function(){}}},Mi=new Pn,W2=new at;function q2(n,e){function t(m,p){m.matrixAutoUpdate===!0&&m.updateMatrix(),p.value.copy(m.matrix)}function r(m,p){p.color.getRGB(m.fogColor.value,ku(n)),p.isFog?(m.fogNear.value=p.near,m.fogFar.value=p.far):p.isFogExp2&&(m.fogDensity.value=p.density)}function i(m,p,M,_,v){p.isMeshBasicMaterial||p.isMeshLambertMaterial?s(m,p):p.isMeshToonMaterial?(s(m,p),d(m,p)):p.isMeshPhongMaterial?(s(m,p),u(m,p)):p.isMeshStandardMaterial?(s(m,p),f(m,p),p.isMeshPhysicalMaterial&&h(m,p,v)):p.isMeshMatcapMaterial?(s(m,p),g(m,p)):p.isMeshDepthMaterial?s(m,p):p.isMeshDistanceMaterial?(s(m,p),x(m,p)):p.isMeshNormalMaterial?s(m,p):p.isLineBasicMaterial?(o(m,p),p.isLineDashedMaterial&&a(m,p)):p.isPointsMaterial?l(m,p,M,_):p.isSpriteMaterial?c(m,p):p.isShadowMaterial?(m.color.value.copy(p.color),m.opacity.value=p.opacity):p.isShaderMaterial&&(p.uniformsNeedUpdate=!1)}function s(m,p){m.opacity.value=p.opacity,p.color&&m.diffuse.value.copy(p.color),p.emissive&&m.emissive.value.copy(p.emissive).multiplyScalar(p.emissiveIntensity),p.map&&(m.map.value=p.map,t(p.map,m.mapTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.bumpMap&&(m.bumpMap.value=p.bumpMap,t(p.bumpMap,m.bumpMapTransform),m.bumpScale.value=p.bumpScale,p.side===Xt&&(m.bumpScale.value*=-1)),p.normalMap&&(m.normalMap.value=p.normalMap,t(p.normalMap,m.normalMapTransform),m.normalScale.value.copy(p.normalScale),p.side===Xt&&m.normalScale.value.negate()),p.displacementMap&&(m.displacementMap.value=p.displacementMap,t(p.displacementMap,m.displacementMapTransform),m.displacementScale.value=p.displacementScale,m.displacementBias.value=p.displacementBias),p.emissiveMap&&(m.emissiveMap.value=p.emissiveMap,t(p.emissiveMap,m.emissiveMapTransform)),p.specularMap&&(m.specularMap.value=p.specularMap,t(p.specularMap,m.specularMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest);let M=e.get(p),_=M.envMap,v=M.envMapRotation;_&&(m.envMap.value=_,Mi.copy(v),Mi.x*=-1,Mi.y*=-1,Mi.z*=-1,_.isCubeTexture&&_.isRenderTargetTexture===!1&&(Mi.y*=-1,Mi.z*=-1),m.envMapRotation.value.setFromMatrix4(W2.makeRotationFromEuler(Mi)),m.flipEnvMap.value=_.isCubeTexture&&_.isRenderTargetTexture===!1?-1:1,m.reflectivity.value=p.reflectivity,m.ior.value=p.ior,m.refractionRatio.value=p.refractionRatio),p.lightMap&&(m.lightMap.value=p.lightMap,m.lightMapIntensity.value=p.lightMapIntensity,t(p.lightMap,m.lightMapTransform)),p.aoMap&&(m.aoMap.value=p.aoMap,m.aoMapIntensity.value=p.aoMapIntensity,t(p.aoMap,m.aoMapTransform))}function o(m,p){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,p.map&&(m.map.value=p.map,t(p.map,m.mapTransform))}function a(m,p){m.dashSize.value=p.dashSize,m.totalSize.value=p.dashSize+p.gapSize,m.scale.value=p.scale}function l(m,p,M,_){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,m.size.value=p.size*M,m.scale.value=_*.5,p.map&&(m.map.value=p.map,t(p.map,m.uvTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest)}function c(m,p){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,m.rotation.value=p.rotation,p.map&&(m.map.value=p.map,t(p.map,m.mapTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest)}function u(m,p){m.specular.value.copy(p.specular),m.shininess.value=Math.max(p.shininess,1e-4)}function d(m,p){p.gradientMap&&(m.gradientMap.value=p.gradientMap)}function f(m,p){m.metalness.value=p.metalness,p.metalnessMap&&(m.metalnessMap.value=p.metalnessMap,t(p.metalnessMap,m.metalnessMapTransform)),m.roughness.value=p.roughness,p.roughnessMap&&(m.roughnessMap.value=p.roughnessMap,t(p.roughnessMap,m.roughnessMapTransform)),p.envMap&&(m.envMapIntensity.value=p.envMapIntensity)}function h(m,p,M){m.ior.value=p.ior,p.sheen>0&&(m.sheenColor.value.copy(p.sheenColor).multiplyScalar(p.sheen),m.sheenRoughness.value=p.sheenRoughness,p.sheenColorMap&&(m.sheenColorMap.value=p.sheenColorMap,t(p.sheenColorMap,m.sheenColorMapTransform)),p.sheenRoughnessMap&&(m.sheenRoughnessMap.value=p.sheenRoughnessMap,t(p.sheenRoughnessMap,m.sheenRoughnessMapTransform))),p.clearcoat>0&&(m.clearcoat.value=p.clearcoat,m.clearcoatRoughness.value=p.clearcoatRoughness,p.clearcoatMap&&(m.clearcoatMap.value=p.clearcoatMap,t(p.clearcoatMap,m.clearcoatMapTransform)),p.clearcoatRoughnessMap&&(m.clearcoatRoughnessMap.value=p.clearcoatRoughnessMap,t(p.clearcoatRoughnessMap,m.clearcoatRoughnessMapTransform)),p.clearcoatNormalMap&&(m.clearcoatNormalMap.value=p.clearcoatNormalMap,t(p.clearcoatNormalMap,m.clearcoatNormalMapTransform),m.clearcoatNormalScale.value.copy(p.clearcoatNormalScale),p.side===Xt&&m.clearcoatNormalScale.value.negate())),p.dispersion>0&&(m.dispersion.value=p.dispersion),p.iridescence>0&&(m.iridescence.value=p.iridescence,m.iridescenceIOR.value=p.iridescenceIOR,m.iridescenceThicknessMinimum.value=p.iridescenceThicknessRange[0],m.iridescenceThicknessMaximum.value=p.iridescenceThicknessRange[1],p.iridescenceMap&&(m.iridescenceMap.value=p.iridescenceMap,t(p.iridescenceMap,m.iridescenceMapTransform)),p.iridescenceThicknessMap&&(m.iridescenceThicknessMap.value=p.iridescenceThicknessMap,t(p.iridescenceThicknessMap,m.iridescenceThicknessMapTransform))),p.transmission>0&&(m.transmission.value=p.transmission,m.transmissionSamplerMap.value=M.texture,m.transmissionSamplerSize.value.set(M.width,M.height),p.transmissionMap&&(m.transmissionMap.value=p.transmissionMap,t(p.transmissionMap,m.transmissionMapTransform)),m.thickness.value=p.thickness,p.thicknessMap&&(m.thicknessMap.value=p.thicknessMap,t(p.thicknessMap,m.thicknessMapTransform)),m.attenuationDistance.value=p.attenuationDistance,m.attenuationColor.value.copy(p.attenuationColor)),p.anisotropy>0&&(m.anisotropyVector.value.set(p.anisotropy*Math.cos(p.anisotropyRotation),p.anisotropy*Math.sin(p.anisotropyRotation)),p.anisotropyMap&&(m.anisotropyMap.value=p.anisotropyMap,t(p.anisotropyMap,m.anisotropyMapTransform))),m.specularIntensity.value=p.specularIntensity,m.specularColor.value.copy(p.specularColor),p.specularColorMap&&(m.specularColorMap.value=p.specularColorMap,t(p.specularColorMap,m.specularColorMapTransform)),p.specularIntensityMap&&(m.specularIntensityMap.value=p.specularIntensityMap,t(p.specularIntensityMap,m.specularIntensityMapTransform))}function g(m,p){p.matcap&&(m.matcap.value=p.matcap)}function x(m,p){let M=e.get(p).light;m.referencePosition.value.setFromMatrixPosition(M.matrixWorld),m.nearDistance.value=M.shadow.camera.near,m.farDistance.value=M.shadow.camera.far}return{refreshFogUniforms:r,refreshMaterialUniforms:i}}function X2(n,e,t,r){let i={},s={},o=[],a=n.getParameter(n.MAX_UNIFORM_BUFFER_BINDINGS);function l(M,_){let v=_.program;r.uniformBlockBinding(M,v)}function c(M,_){let v=i[M.id];v===void 0&&(g(M),v=u(M),i[M.id]=v,M.addEventListener("dispose",m));let T=_.program;r.updateUBOMapping(M,T);let w=e.render.frame;s[M.id]!==w&&(f(M),s[M.id]=w)}function u(M){let _=d();M.__bindingPointIndex=_;let v=n.createBuffer(),T=M.__size,w=M.usage;return n.bindBuffer(n.UNIFORM_BUFFER,v),n.bufferData(n.UNIFORM_BUFFER,T,w),n.bindBuffer(n.UNIFORM_BUFFER,null),n.bindBufferBase(n.UNIFORM_BUFFER,_,v),v}function d(){for(let M=0;M<a;M++)if(o.indexOf(M)===-1)return o.push(M),M;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function f(M){let _=i[M.id],v=M.uniforms,T=M.__cache;n.bindBuffer(n.UNIFORM_BUFFER,_);for(let w=0,C=v.length;w<C;w++){let P=Array.isArray(v[w])?v[w]:[v[w]];for(let y=0,S=P.length;y<S;y++){let E=P[y];if(h(E,w,y,T)===!0){let D=E.__offset,L=Array.isArray(E.value)?E.value:[E.value],U=0;for(let O=0;O<L.length;O++){let k=L[O],q=x(k);typeof k=="number"||typeof k=="boolean"?(E.__data[0]=k,n.bufferSubData(n.UNIFORM_BUFFER,D+U,E.__data)):k.isMatrix3?(E.__data[0]=k.elements[0],E.__data[1]=k.elements[1],E.__data[2]=k.elements[2],E.__data[3]=0,E.__data[4]=k.elements[3],E.__data[5]=k.elements[4],E.__data[6]=k.elements[5],E.__data[7]=0,E.__data[8]=k.elements[6],E.__data[9]=k.elements[7],E.__data[10]=k.elements[8],E.__data[11]=0):(k.toArray(E.__data,U),U+=q.storage/Float32Array.BYTES_PER_ELEMENT)}n.bufferSubData(n.UNIFORM_BUFFER,D,E.__data)}}}n.bindBuffer(n.UNIFORM_BUFFER,null)}function h(M,_,v,T){let w=M.value,C=_+"_"+v;if(T[C]===void 0)return typeof w=="number"||typeof w=="boolean"?T[C]=w:T[C]=w.clone(),!0;{let P=T[C];if(typeof w=="number"||typeof w=="boolean"){if(P!==w)return T[C]=w,!0}else if(P.equals(w)===!1)return P.copy(w),!0}return!1}function g(M){let _=M.uniforms,v=0,T=16;for(let C=0,P=_.length;C<P;C++){let y=Array.isArray(_[C])?_[C]:[_[C]];for(let S=0,E=y.length;S<E;S++){let D=y[S],L=Array.isArray(D.value)?D.value:[D.value];for(let U=0,O=L.length;U<O;U++){let k=L[U],q=x(k),H=v%T,ne=H%q.boundary,ue=H+ne;v+=ne,ue!==0&&T-ue<q.storage&&(v+=T-ue),D.__data=new Float32Array(q.storage/Float32Array.BYTES_PER_ELEMENT),D.__offset=v,v+=q.storage}}}let w=v%T;return w>0&&(v+=T-w),M.__size=v,M.__cache={},this}function x(M){let _={boundary:0,storage:0};return typeof M=="number"||typeof M=="boolean"?(_.boundary=4,_.storage=4):M.isVector2?(_.boundary=8,_.storage=8):M.isVector3||M.isColor?(_.boundary=16,_.storage=12):M.isVector4?(_.boundary=16,_.storage=16):M.isMatrix3?(_.boundary=48,_.storage=48):M.isMatrix4?(_.boundary=64,_.storage=64):M.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",M),_}function m(M){let _=M.target;_.removeEventListener("dispose",m);let v=o.indexOf(_.__bindingPointIndex);o.splice(v,1),n.deleteBuffer(i[_.id]),delete i[_.id],delete s[_.id]}function p(){for(let M in i)n.deleteBuffer(i[M]);o=[],i={},s={}}return{bind:l,update:c,dispose:p}}var ql=class{constructor(e={}){let{canvas:t=Dh(),context:r=null,depth:i=!0,stencil:s=!1,alpha:o=!1,antialias:a=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:c=!1,powerPreference:u="default",failIfMajorPerformanceCaveat:d=!1,reverseDepthBuffer:f=!1}=e;this.isWebGLRenderer=!0;let h;if(r!==null){if(typeof WebGLRenderingContext<"u"&&r instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");h=r.getContextAttributes().alpha}else h=o;let g=new Uint32Array(4),x=new Int32Array(4),m=null,p=null,M=[],_=[];this.domElement=t,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this._outputColorSpace=ln,this.toneMapping=pr,this.toneMappingExposure=1;let v=this,T=!1,w=0,C=0,P=null,y=-1,S=null,E=new mt,D=new mt,L=null,U=new Je(0),O=0,k=t.width,q=t.height,H=1,ne=null,ue=null,fe=new mt(0,0,k,q),Te=new mt(0,0,k,q),De=!1,X=new ss,re=!1,Se=!1,oe=new at,Pe=new at,Ie=new N,Me=new mt,Oe={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},Z=!1;function ie(){return P===null?H:1}let I=r;function ye(A,B){return t.getContext(A,B)}try{let A={alpha:!0,depth:i,stencil:s,antialias:a,premultipliedAlpha:l,preserveDrawingBuffer:c,powerPreference:u,failIfMajorPerformanceCaveat:d};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${"171"}`),t.addEventListener("webglcontextlost",j,!1),t.addEventListener("webglcontextrestored",ve,!1),t.addEventListener("webglcontextcreationerror",_e,!1),I===null){let B="webgl2";if(I=ye(B,A),I===null)throw ye(B)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}}catch(A){throw console.error("THREE.WebGLRenderer: "+A.message),A}let ee,be,ce,Fe,pe,R,b,V,J,te,$,Le,me,we,$e,ae,Ee,Be,ke,Ce,je,Xe,lt,F;function ge(){ee=new cx(I),ee.init(),Xe=new z2(I,ee),be=new rx(I,ee,e,Xe),ce=new O2(I,ee),be.reverseDepthBuffer&&f&&ce.buffers.depth.setReversed(!0),Fe=new dx(I),pe=new A2,R=new k2(I,ee,ce,pe,be,Xe,Fe),b=new sx(v),V=new lx(v),J=new y0(I),lt=new tx(I,J),te=new ux(I,J,Fe,lt),$=new px(I,te,J,Fe),ke=new hx(I,be,R),ae=new ix(pe),Le=new w2(v,b,V,ee,be,lt,ae),me=new q2(v,pe),we=new E2,$e=new D2(ee),Be=new ex(v,b,V,ce,$,h,l),Ee=new N2(v,$,be),F=new X2(I,Fe,be,ce),Ce=new nx(I,ee,Fe),je=new fx(I,ee,Fe),Fe.programs=Le.programs,v.capabilities=be,v.extensions=ee,v.properties=pe,v.renderLists=we,v.shadowMap=Ee,v.state=ce,v.info=Fe}ge();let Y=new rf(v,I);this.xr=Y,this.getContext=function(){return I},this.getContextAttributes=function(){return I.getContextAttributes()},this.forceContextLoss=function(){let A=ee.get("WEBGL_lose_context");A&&A.loseContext()},this.forceContextRestore=function(){let A=ee.get("WEBGL_lose_context");A&&A.restoreContext()},this.getPixelRatio=function(){return H},this.setPixelRatio=function(A){A!==void 0&&(H=A,this.setSize(k,q,!1))},this.getSize=function(A){return A.set(k,q)},this.setSize=function(A,B,G=!0){if(Y.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}k=A,q=B,t.width=Math.floor(A*H),t.height=Math.floor(B*H),G===!0&&(t.style.width=A+"px",t.style.height=B+"px"),this.setViewport(0,0,A,B)},this.getDrawingBufferSize=function(A){return A.set(k*H,q*H).floor()},this.setDrawingBufferSize=function(A,B,G){k=A,q=B,H=G,t.width=Math.floor(A*G),t.height=Math.floor(B*G),this.setViewport(0,0,A,B)},this.getCurrentViewport=function(A){return A.copy(E)},this.getViewport=function(A){return A.copy(fe)},this.setViewport=function(A,B,G,W){A.isVector4?fe.set(A.x,A.y,A.z,A.w):fe.set(A,B,G,W),ce.viewport(E.copy(fe).multiplyScalar(H).round())},this.getScissor=function(A){return A.copy(Te)},this.setScissor=function(A,B,G,W){A.isVector4?Te.set(A.x,A.y,A.z,A.w):Te.set(A,B,G,W),ce.scissor(D.copy(Te).multiplyScalar(H).round())},this.getScissorTest=function(){return De},this.setScissorTest=function(A){ce.setScissorTest(De=A)},this.setOpaqueSort=function(A){ne=A},this.setTransparentSort=function(A){ue=A},this.getClearColor=function(A){return A.copy(Be.getClearColor())},this.setClearColor=function(){Be.setClearColor.apply(Be,arguments)},this.getClearAlpha=function(){return Be.getClearAlpha()},this.setClearAlpha=function(){Be.setClearAlpha.apply(Be,arguments)},this.clear=function(A=!0,B=!0,G=!0){let W=0;if(A){let z=!1;if(P!==null){let se=P.texture.format;z=se===hl||se===dl||se===fl}if(z){let se=P.texture.type,xe=se===Wn||se===zr||se===us||se===_i||se===ll||se===cl,Ae=Be.getClearColor(),Re=Be.getClearAlpha(),ze=Ae.r,He=Ae.g,Ue=Ae.b;xe?(g[0]=ze,g[1]=He,g[2]=Ue,g[3]=Re,I.clearBufferuiv(I.COLOR,0,g)):(x[0]=ze,x[1]=He,x[2]=Ue,x[3]=Re,I.clearBufferiv(I.COLOR,0,x))}else W|=I.COLOR_BUFFER_BIT}B&&(W|=I.DEPTH_BUFFER_BIT),G&&(W|=I.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),I.clear(W)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){t.removeEventListener("webglcontextlost",j,!1),t.removeEventListener("webglcontextrestored",ve,!1),t.removeEventListener("webglcontextcreationerror",_e,!1),Be.dispose(),we.dispose(),$e.dispose(),pe.dispose(),b.dispose(),V.dispose(),$.dispose(),lt.dispose(),F.dispose(),Le.dispose(),Y.dispose(),Y.removeEventListener("sessionstart",wf),Y.removeEventListener("sessionend",Af),Wr.stop()};function j(A){A.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),T=!0}function ve(){console.log("THREE.WebGLRenderer: Context Restored."),T=!1;let A=Fe.autoReset,B=Ee.enabled,G=Ee.autoUpdate,W=Ee.needsUpdate,z=Ee.type;ge(),Fe.autoReset=A,Ee.enabled=B,Ee.autoUpdate=G,Ee.needsUpdate=W,Ee.type=z}function _e(A){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",A.statusMessage)}function We(A){let B=A.target;B.removeEventListener("dispose",We),gt(B)}function gt(A){Ut(A),pe.remove(A)}function Ut(A){let B=pe.get(A).programs;B!==void 0&&(B.forEach(function(G){Le.releaseProgram(G)}),A.isShaderMaterial&&Le.releaseShaderCache(A))}this.renderBufferDirect=function(A,B,G,W,z,se){B===null&&(B=Oe);let xe=z.isMesh&&z.matrixWorld.determinant()<0,Ae=Hp(A,B,G,W,z);ce.setMaterial(W,xe);let Re=G.index,ze=1;if(W.wireframe===!0){if(Re=te.getWireframeAttribute(G),Re===void 0)return;ze=2}let He=G.drawRange,Ue=G.attributes.position,Qe=He.start*ze,rt=(He.start+He.count)*ze;se!==null&&(Qe=Math.max(Qe,se.start*ze),rt=Math.min(rt,(se.start+se.count)*ze)),Re!==null?(Qe=Math.max(Qe,0),rt=Math.min(rt,Re.count)):Ue!=null&&(Qe=Math.max(Qe,0),rt=Math.min(rt,Ue.count));let St=rt-Qe;if(St<0||St===1/0)return;lt.setup(z,W,Ae,G,Re);let xt,nt=Ce;if(Re!==null&&(xt=J.get(Re),nt=je,nt.setIndex(xt)),z.isMesh)W.wireframe===!0?(ce.setLineWidth(W.wireframeLinewidth*ie()),nt.setMode(I.LINES)):nt.setMode(I.TRIANGLES);else if(z.isLine){let Ne=W.linewidth;Ne===void 0&&(Ne=1),ce.setLineWidth(Ne*ie()),z.isLineSegments?nt.setMode(I.LINES):z.isLineLoop?nt.setMode(I.LINE_LOOP):nt.setMode(I.LINE_STRIP)}else z.isPoints?nt.setMode(I.POINTS):z.isSprite&&nt.setMode(I.TRIANGLES);if(z.isBatchedMesh)if(z._multiDrawInstances!==null)nt.renderMultiDrawInstances(z._multiDrawStarts,z._multiDrawCounts,z._multiDrawCount,z._multiDrawInstances);else if(ee.get("WEBGL_multi_draw"))nt.renderMultiDraw(z._multiDrawStarts,z._multiDrawCounts,z._multiDrawCount);else{let Ne=z._multiDrawStarts,Lt=z._multiDrawCounts,it=z._multiDrawCount,Sn=Re?J.get(Re).bytesPerElement:1,Pi=pe.get(W).currentProgram.getUniforms();for(let rn=0;rn<it;rn++)Pi.setValue(I,"_gl_DrawID",rn),nt.render(Ne[rn]/Sn,Lt[rn])}else if(z.isInstancedMesh)nt.renderInstances(Qe,St,z.count);else if(G.isInstancedBufferGeometry){let Ne=G._maxInstanceCount!==void 0?G._maxInstanceCount:1/0,Lt=Math.min(G.instanceCount,Ne);nt.renderInstances(Qe,St,Lt)}else nt.render(Qe,St)};function st(A,B,G){A.transparent===!0&&A.side===Yt&&A.forceSinglePass===!1?(A.side=Xt,A.needsUpdate=!0,Do(A,B,G),A.side=lr,A.needsUpdate=!0,Do(A,B,G),A.side=Yt):Do(A,B,G)}this.compile=function(A,B,G=null){G===null&&(G=A),p=$e.get(G),p.init(B),_.push(p),G.traverseVisible(function(z){z.isLight&&z.layers.test(B.layers)&&(p.pushLight(z),z.castShadow&&p.pushShadow(z))}),A!==G&&A.traverseVisible(function(z){z.isLight&&z.layers.test(B.layers)&&(p.pushLight(z),z.castShadow&&p.pushShadow(z))}),p.setupLights();let W=new Set;return A.traverse(function(z){if(!(z.isMesh||z.isPoints||z.isLine||z.isSprite))return;let se=z.material;if(se)if(Array.isArray(se))for(let xe=0;xe<se.length;xe++){let Ae=se[xe];st(Ae,G,z),W.add(Ae)}else st(se,G,z),W.add(se)}),_.pop(),p=null,W},this.compileAsync=function(A,B,G=null){let W=this.compile(A,B,G);return new Promise(z=>{function se(){if(W.forEach(function(xe){pe.get(xe).currentProgram.isReady()&&W.delete(xe)}),W.size===0){z(A);return}setTimeout(se,10)}ee.get("KHR_parallel_shader_compile")!==null?se():setTimeout(se,10)})};let vn=null;function Yn(A){vn&&vn(A)}function wf(){Wr.stop()}function Af(){Wr.start()}let Wr=new dp;Wr.setAnimationLoop(Yn),typeof self<"u"&&Wr.setContext(self),this.setAnimationLoop=function(A){vn=A,Y.setAnimationLoop(A),A===null?Wr.stop():Wr.start()},Y.addEventListener("sessionstart",wf),Y.addEventListener("sessionend",Af),this.render=function(A,B){if(B!==void 0&&B.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(T===!0)return;if(A.matrixWorldAutoUpdate===!0&&A.updateMatrixWorld(),B.parent===null&&B.matrixWorldAutoUpdate===!0&&B.updateMatrixWorld(),Y.enabled===!0&&Y.isPresenting===!0&&(Y.cameraAutoUpdate===!0&&Y.updateCamera(B),B=Y.getCamera()),A.isScene===!0&&A.onBeforeRender(v,A,B,P),p=$e.get(A,_.length),p.init(B),_.push(p),Pe.multiplyMatrices(B.projectionMatrix,B.matrixWorldInverse),X.setFromProjectionMatrix(Pe),Se=this.localClippingEnabled,re=ae.init(this.clippingPlanes,Se),m=we.get(A,M.length),m.init(),M.push(m),Y.enabled===!0&&Y.isPresenting===!0){let se=v.xr.getDepthSensingMesh();se!==null&&Ql(se,B,-1/0,v.sortObjects)}Ql(A,B,0,v.sortObjects),m.finish(),v.sortObjects===!0&&m.sort(ne,ue),Z=Y.enabled===!1||Y.isPresenting===!1||Y.hasDepthSensing()===!1,Z&&Be.addToRenderList(m,A),this.info.render.frame++,re===!0&&ae.beginShadows();let G=p.state.shadowsArray;Ee.render(G,A,B),re===!0&&ae.endShadows(),this.info.autoReset===!0&&this.info.reset();let W=m.opaque,z=m.transmissive;if(p.setupLights(),B.isArrayCamera){let se=B.cameras;if(z.length>0)for(let xe=0,Ae=se.length;xe<Ae;xe++){let Re=se[xe];Ef(W,z,A,Re)}Z&&Be.render(A);for(let xe=0,Ae=se.length;xe<Ae;xe++){let Re=se[xe];Tf(m,A,Re,Re.viewport)}}else z.length>0&&Ef(W,z,A,B),Z&&Be.render(A),Tf(m,A,B);P!==null&&(R.updateMultisampleRenderTarget(P),R.updateRenderTargetMipmap(P)),A.isScene===!0&&A.onAfterRender(v,A,B),lt.resetDefaultState(),y=-1,S=null,_.pop(),_.length>0?(p=_[_.length-1],re===!0&&ae.setGlobalState(v.clippingPlanes,p.state.camera)):p=null,M.pop(),M.length>0?m=M[M.length-1]:m=null};function Ql(A,B,G,W){if(A.visible===!1)return;if(A.layers.test(B.layers)){if(A.isGroup)G=A.renderOrder;else if(A.isLOD)A.autoUpdate===!0&&A.update(B);else if(A.isLight)p.pushLight(A),A.castShadow&&p.pushShadow(A);else if(A.isSprite){if(!A.frustumCulled||X.intersectsSprite(A)){W&&Me.setFromMatrixPosition(A.matrixWorld).applyMatrix4(Pe);let xe=$.update(A),Ae=A.material;Ae.visible&&m.push(A,xe,Ae,G,Me.z,null)}}else if((A.isMesh||A.isLine||A.isPoints)&&(!A.frustumCulled||X.intersectsObject(A))){let xe=$.update(A),Ae=A.material;if(W&&(A.boundingSphere!==void 0?(A.boundingSphere===null&&A.computeBoundingSphere(),Me.copy(A.boundingSphere.center)):(xe.boundingSphere===null&&xe.computeBoundingSphere(),Me.copy(xe.boundingSphere.center)),Me.applyMatrix4(A.matrixWorld).applyMatrix4(Pe)),Array.isArray(Ae)){let Re=xe.groups;for(let ze=0,He=Re.length;ze<He;ze++){let Ue=Re[ze],Qe=Ae[Ue.materialIndex];Qe&&Qe.visible&&m.push(A,xe,Qe,G,Me.z,Ue)}}else Ae.visible&&m.push(A,xe,Ae,G,Me.z,null)}}let se=A.children;for(let xe=0,Ae=se.length;xe<Ae;xe++)Ql(se[xe],B,G,W)}function Tf(A,B,G,W){let z=A.opaque,se=A.transmissive,xe=A.transparent;p.setupLightsView(G),re===!0&&ae.setGlobalState(v.clippingPlanes,G),W&&ce.viewport(E.copy(W)),z.length>0&&Lo(z,B,G),se.length>0&&Lo(se,B,G),xe.length>0&&Lo(xe,B,G),ce.buffers.depth.setTest(!0),ce.buffers.depth.setMask(!0),ce.buffers.color.setMask(!0),ce.setPolygonOffset(!1)}function Ef(A,B,G,W){if((G.isScene===!0?G.overrideMaterial:null)!==null)return;p.state.transmissionRenderTarget[W.id]===void 0&&(p.state.transmissionRenderTarget[W.id]=new Vn(1,1,{generateMipmaps:!0,type:ee.has("EXT_color_buffer_half_float")||ee.has("EXT_color_buffer_float")?fs:Wn,minFilter:kr,samples:4,stencilBuffer:s,resolveDepthBuffer:!1,resolveStencilBuffer:!1,colorSpace:et.workingColorSpace}));let se=p.state.transmissionRenderTarget[W.id],xe=W.viewport||E;se.setSize(xe.z,xe.w);let Ae=v.getRenderTarget();v.setRenderTarget(se),v.getClearColor(U),O=v.getClearAlpha(),O<1&&v.setClearColor(16777215,.5),v.clear(),Z&&Be.render(G);let Re=v.toneMapping;v.toneMapping=pr;let ze=W.viewport;if(W.viewport!==void 0&&(W.viewport=void 0),p.setupLightsView(W),re===!0&&ae.setGlobalState(v.clippingPlanes,W),Lo(A,G,W),R.updateMultisampleRenderTarget(se),R.updateRenderTargetMipmap(se),ee.has("WEBGL_multisampled_render_to_texture")===!1){let He=!1;for(let Ue=0,Qe=B.length;Ue<Qe;Ue++){let rt=B[Ue],St=rt.object,xt=rt.geometry,nt=rt.material,Ne=rt.group;if(nt.side===Yt&&St.layers.test(W.layers)){let Lt=nt.side;nt.side=Xt,nt.needsUpdate=!0,Cf(St,G,W,xt,nt,Ne),nt.side=Lt,nt.needsUpdate=!0,He=!0}}He===!0&&(R.updateMultisampleRenderTarget(se),R.updateRenderTargetMipmap(se))}v.setRenderTarget(Ae),v.setClearColor(U,O),ze!==void 0&&(W.viewport=ze),v.toneMapping=Re}function Lo(A,B,G){let W=B.isScene===!0?B.overrideMaterial:null;for(let z=0,se=A.length;z<se;z++){let xe=A[z],Ae=xe.object,Re=xe.geometry,ze=W===null?xe.material:W,He=xe.group;Ae.layers.test(G.layers)&&Cf(Ae,B,G,Re,ze,He)}}function Cf(A,B,G,W,z,se){A.onBeforeRender(v,B,G,W,z,se),A.modelViewMatrix.multiplyMatrices(G.matrixWorldInverse,A.matrixWorld),A.normalMatrix.getNormalMatrix(A.modelViewMatrix),z.onBeforeRender(v,B,G,W,A,se),z.transparent===!0&&z.side===Yt&&z.forceSinglePass===!1?(z.side=Xt,z.needsUpdate=!0,v.renderBufferDirect(G,B,W,z,A,se),z.side=lr,z.needsUpdate=!0,v.renderBufferDirect(G,B,W,z,A,se),z.side=Yt):v.renderBufferDirect(G,B,W,z,A,se),A.onAfterRender(v,B,G,W,z,se)}function Do(A,B,G){B.isScene!==!0&&(B=Oe);let W=pe.get(A),z=p.state.lights,se=p.state.shadowsArray,xe=z.state.version,Ae=Le.getParameters(A,z.state,se,B,G),Re=Le.getProgramCacheKey(Ae),ze=W.programs;W.environment=A.isMeshStandardMaterial?B.environment:null,W.fog=B.fog,W.envMap=(A.isMeshStandardMaterial?V:b).get(A.envMap||W.environment),W.envMapRotation=W.environment!==null&&A.envMap===null?B.environmentRotation:A.envMapRotation,ze===void 0&&(A.addEventListener("dispose",We),ze=new Map,W.programs=ze);let He=ze.get(Re);if(He!==void 0){if(W.currentProgram===He&&W.lightsStateVersion===xe)return Pf(A,Ae),He}else Ae.uniforms=Le.getUniforms(A),A.onBeforeCompile(Ae,v),He=Le.acquireProgram(Ae,Re),ze.set(Re,He),W.uniforms=Ae.uniforms;let Ue=W.uniforms;return(!A.isShaderMaterial&&!A.isRawShaderMaterial||A.clipping===!0)&&(Ue.clippingPlanes=ae.uniform),Pf(A,Ae),W.needsLights=Gp(A),W.lightsStateVersion=xe,W.needsLights&&(Ue.ambientLightColor.value=z.state.ambient,Ue.lightProbe.value=z.state.probe,Ue.directionalLights.value=z.state.directional,Ue.directionalLightShadows.value=z.state.directionalShadow,Ue.spotLights.value=z.state.spot,Ue.spotLightShadows.value=z.state.spotShadow,Ue.rectAreaLights.value=z.state.rectArea,Ue.ltc_1.value=z.state.rectAreaLTC1,Ue.ltc_2.value=z.state.rectAreaLTC2,Ue.pointLights.value=z.state.point,Ue.pointLightShadows.value=z.state.pointShadow,Ue.hemisphereLights.value=z.state.hemi,Ue.directionalShadowMap.value=z.state.directionalShadowMap,Ue.directionalShadowMatrix.value=z.state.directionalShadowMatrix,Ue.spotShadowMap.value=z.state.spotShadowMap,Ue.spotLightMatrix.value=z.state.spotLightMatrix,Ue.spotLightMap.value=z.state.spotLightMap,Ue.pointShadowMap.value=z.state.pointShadowMap,Ue.pointShadowMatrix.value=z.state.pointShadowMatrix),W.currentProgram=He,W.uniformsList=null,He}function Rf(A){if(A.uniformsList===null){let B=A.currentProgram.getUniforms();A.uniformsList=ms.seqWithValue(B.seq,A.uniforms)}return A.uniformsList}function Pf(A,B){let G=pe.get(A);G.outputColorSpace=B.outputColorSpace,G.batching=B.batching,G.batchingColor=B.batchingColor,G.instancing=B.instancing,G.instancingColor=B.instancingColor,G.instancingMorph=B.instancingMorph,G.skinning=B.skinning,G.morphTargets=B.morphTargets,G.morphNormals=B.morphNormals,G.morphColors=B.morphColors,G.morphTargetsCount=B.morphTargetsCount,G.numClippingPlanes=B.numClippingPlanes,G.numIntersection=B.numClipIntersection,G.vertexAlphas=B.vertexAlphas,G.vertexTangents=B.vertexTangents,G.toneMapping=B.toneMapping}function Hp(A,B,G,W,z){B.isScene!==!0&&(B=Oe),R.resetTextureUnits();let se=B.fog,xe=W.isMeshStandardMaterial?B.environment:null,Ae=P===null?v.outputColorSpace:P.isXRRenderTarget===!0?P.texture.colorSpace:ci,Re=(W.isMeshStandardMaterial?V:b).get(W.envMap||xe),ze=W.vertexColors===!0&&!!G.attributes.color&&G.attributes.color.itemSize===4,He=!!G.attributes.tangent&&(!!W.normalMap||W.anisotropy>0),Ue=!!G.morphAttributes.position,Qe=!!G.morphAttributes.normal,rt=!!G.morphAttributes.color,St=pr;W.toneMapped&&(P===null||P.isXRRenderTarget===!0)&&(St=v.toneMapping);let xt=G.morphAttributes.position||G.morphAttributes.normal||G.morphAttributes.color,nt=xt!==void 0?xt.length:0,Ne=pe.get(W),Lt=p.state.lights;if(re===!0&&(Se===!0||A!==S)){let Vt=A===S&&W.id===y;ae.setState(W,A,Vt)}let it=!1;W.version===Ne.__version?(Ne.needsLights&&Ne.lightsStateVersion!==Lt.state.version||Ne.outputColorSpace!==Ae||z.isBatchedMesh&&Ne.batching===!1||!z.isBatchedMesh&&Ne.batching===!0||z.isBatchedMesh&&Ne.batchingColor===!0&&z.colorTexture===null||z.isBatchedMesh&&Ne.batchingColor===!1&&z.colorTexture!==null||z.isInstancedMesh&&Ne.instancing===!1||!z.isInstancedMesh&&Ne.instancing===!0||z.isSkinnedMesh&&Ne.skinning===!1||!z.isSkinnedMesh&&Ne.skinning===!0||z.isInstancedMesh&&Ne.instancingColor===!0&&z.instanceColor===null||z.isInstancedMesh&&Ne.instancingColor===!1&&z.instanceColor!==null||z.isInstancedMesh&&Ne.instancingMorph===!0&&z.morphTexture===null||z.isInstancedMesh&&Ne.instancingMorph===!1&&z.morphTexture!==null||Ne.envMap!==Re||W.fog===!0&&Ne.fog!==se||Ne.numClippingPlanes!==void 0&&(Ne.numClippingPlanes!==ae.numPlanes||Ne.numIntersection!==ae.numIntersection)||Ne.vertexAlphas!==ze||Ne.vertexTangents!==He||Ne.morphTargets!==Ue||Ne.morphNormals!==Qe||Ne.morphColors!==rt||Ne.toneMapping!==St||Ne.morphTargetsCount!==nt)&&(it=!0):(it=!0,Ne.__version=W.version);let Sn=Ne.currentProgram;it===!0&&(Sn=Do(W,B,z));let Pi=!1,rn=!1,As=!1,ft=Sn.getUniforms(),fn=Ne.uniforms;if(ce.useProgram(Sn.program)&&(Pi=!0,rn=!0,As=!0),W.id!==y&&(y=W.id,rn=!0),Pi||S!==A){ce.buffers.depth.getReversed()?(oe.copy(A.projectionMatrix),Fh(oe),Nh(oe),ft.setValue(I,"projectionMatrix",oe)):ft.setValue(I,"projectionMatrix",A.projectionMatrix),ft.setValue(I,"viewMatrix",A.matrixWorldInverse);let Zt=ft.map.cameraPosition;Zt!==void 0&&Zt.setValue(I,Ie.setFromMatrixPosition(A.matrixWorld)),be.logarithmicDepthBuffer&&ft.setValue(I,"logDepthBufFC",2/(Math.log(A.far+1)/Math.LN2)),(W.isMeshPhongMaterial||W.isMeshToonMaterial||W.isMeshLambertMaterial||W.isMeshBasicMaterial||W.isMeshStandardMaterial||W.isShaderMaterial)&&ft.setValue(I,"isOrthographic",A.isOrthographicCamera===!0),S!==A&&(S=A,rn=!0,As=!0)}if(z.isSkinnedMesh){ft.setOptional(I,z,"bindMatrix"),ft.setOptional(I,z,"bindMatrixInverse");let Vt=z.skeleton;Vt&&(Vt.boneTexture===null&&Vt.computeBoneTexture(),ft.setValue(I,"boneTexture",Vt.boneTexture,R))}z.isBatchedMesh&&(ft.setOptional(I,z,"batchingTexture"),ft.setValue(I,"batchingTexture",z._matricesTexture,R),ft.setOptional(I,z,"batchingIdTexture"),ft.setValue(I,"batchingIdTexture",z._indirectTexture,R),ft.setOptional(I,z,"batchingColorTexture"),z._colorsTexture!==null&&ft.setValue(I,"batchingColorTexture",z._colorsTexture,R));let dn=G.morphAttributes;if((dn.position!==void 0||dn.normal!==void 0||dn.color!==void 0)&&ke.update(z,G,Sn),(rn||Ne.receiveShadow!==z.receiveShadow)&&(Ne.receiveShadow=z.receiveShadow,ft.setValue(I,"receiveShadow",z.receiveShadow)),W.isMeshGouraudMaterial&&W.envMap!==null&&(fn.envMap.value=Re,fn.flipEnvMap.value=Re.isCubeTexture&&Re.isRenderTargetTexture===!1?-1:1),W.isMeshStandardMaterial&&W.envMap===null&&B.environment!==null&&(fn.envMapIntensity.value=B.environmentIntensity),rn&&(ft.setValue(I,"toneMappingExposure",v.toneMappingExposure),Ne.needsLights&&Vp(fn,As),se&&W.fog===!0&&me.refreshFogUniforms(fn,se),me.refreshMaterialUniforms(fn,W,H,q,p.state.transmissionRenderTarget[A.id]),ms.upload(I,Rf(Ne),fn,R)),W.isShaderMaterial&&W.uniformsNeedUpdate===!0&&(ms.upload(I,Rf(Ne),fn,R),W.uniformsNeedUpdate=!1),W.isSpriteMaterial&&ft.setValue(I,"center",z.center),ft.setValue(I,"modelViewMatrix",z.modelViewMatrix),ft.setValue(I,"normalMatrix",z.normalMatrix),ft.setValue(I,"modelMatrix",z.matrixWorld),W.isShaderMaterial||W.isRawShaderMaterial){let Vt=W.uniformsGroups;for(let Zt=0,ec=Vt.length;Zt<ec;Zt++){let qr=Vt[Zt];F.update(qr,Sn),F.bind(qr,Sn)}}return Sn}function Vp(A,B){A.ambientLightColor.needsUpdate=B,A.lightProbe.needsUpdate=B,A.directionalLights.needsUpdate=B,A.directionalLightShadows.needsUpdate=B,A.pointLights.needsUpdate=B,A.pointLightShadows.needsUpdate=B,A.spotLights.needsUpdate=B,A.spotLightShadows.needsUpdate=B,A.rectAreaLights.needsUpdate=B,A.hemisphereLights.needsUpdate=B}function Gp(A){return A.isMeshLambertMaterial||A.isMeshToonMaterial||A.isMeshPhongMaterial||A.isMeshStandardMaterial||A.isShadowMaterial||A.isShaderMaterial&&A.lights===!0}this.getActiveCubeFace=function(){return w},this.getActiveMipmapLevel=function(){return C},this.getRenderTarget=function(){return P},this.setRenderTargetTextures=function(A,B,G){pe.get(A.texture).__webglTexture=B,pe.get(A.depthTexture).__webglTexture=G;let W=pe.get(A);W.__hasExternalTextures=!0,W.__autoAllocateDepthBuffer=G===void 0,W.__autoAllocateDepthBuffer||ee.has("WEBGL_multisampled_render_to_texture")===!0&&(console.warn("THREE.WebGLRenderer: Render-to-texture extension was disabled because an external texture was provided"),W.__useRenderToTexture=!1)},this.setRenderTargetFramebuffer=function(A,B){let G=pe.get(A);G.__webglFramebuffer=B,G.__useDefaultFramebuffer=B===void 0},this.setRenderTarget=function(A,B=0,G=0){P=A,w=B,C=G;let W=!0,z=null,se=!1,xe=!1;if(A){let Re=pe.get(A);if(Re.__useDefaultFramebuffer!==void 0)ce.bindFramebuffer(I.FRAMEBUFFER,null),W=!1;else if(Re.__webglFramebuffer===void 0)R.setupRenderTarget(A);else if(Re.__hasExternalTextures)R.rebindTextures(A,pe.get(A.texture).__webglTexture,pe.get(A.depthTexture).__webglTexture);else if(A.depthBuffer){let Ue=A.depthTexture;if(Re.__boundDepthTexture!==Ue){if(Ue!==null&&pe.has(Ue)&&(A.width!==Ue.image.width||A.height!==Ue.image.height))throw new Error("WebGLRenderTarget: Attached DepthTexture is initialized to the incorrect size.");R.setupDepthRenderbuffer(A)}}let ze=A.texture;(ze.isData3DTexture||ze.isDataArrayTexture||ze.isCompressedArrayTexture)&&(xe=!0);let He=pe.get(A).__webglFramebuffer;A.isWebGLCubeRenderTarget?(Array.isArray(He[B])?z=He[B][G]:z=He[B],se=!0):A.samples>0&&R.useMultisampledRTT(A)===!1?z=pe.get(A).__webglMultisampledFramebuffer:Array.isArray(He)?z=He[G]:z=He,E.copy(A.viewport),D.copy(A.scissor),L=A.scissorTest}else E.copy(fe).multiplyScalar(H).floor(),D.copy(Te).multiplyScalar(H).floor(),L=De;if(ce.bindFramebuffer(I.FRAMEBUFFER,z)&&W&&ce.drawBuffers(A,z),ce.viewport(E),ce.scissor(D),ce.setScissorTest(L),se){let Re=pe.get(A.texture);I.framebufferTexture2D(I.FRAMEBUFFER,I.COLOR_ATTACHMENT0,I.TEXTURE_CUBE_MAP_POSITIVE_X+B,Re.__webglTexture,G)}else if(xe){let Re=pe.get(A.texture),ze=B||0;I.framebufferTextureLayer(I.FRAMEBUFFER,I.COLOR_ATTACHMENT0,Re.__webglTexture,G||0,ze)}y=-1},this.readRenderTargetPixels=function(A,B,G,W,z,se,xe){if(!(A&&A.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let Ae=pe.get(A).__webglFramebuffer;if(A.isWebGLCubeRenderTarget&&xe!==void 0&&(Ae=Ae[xe]),Ae){ce.bindFramebuffer(I.FRAMEBUFFER,Ae);try{let Re=A.texture,ze=Re.format,He=Re.type;if(!be.textureFormatReadable(ze)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(!be.textureTypeReadable(He)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}B>=0&&B<=A.width-W&&G>=0&&G<=A.height-z&&I.readPixels(B,G,W,z,Xe.convert(ze),Xe.convert(He),se)}finally{let Re=P!==null?pe.get(P).__webglFramebuffer:null;ce.bindFramebuffer(I.FRAMEBUFFER,Re)}}},this.readRenderTargetPixelsAsync=async function(A,B,G,W,z,se,xe){if(!(A&&A.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let Ae=pe.get(A).__webglFramebuffer;if(A.isWebGLCubeRenderTarget&&xe!==void 0&&(Ae=Ae[xe]),Ae){let Re=A.texture,ze=Re.format,He=Re.type;if(!be.textureFormatReadable(ze))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(!be.textureTypeReadable(He))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");if(B>=0&&B<=A.width-W&&G>=0&&G<=A.height-z){ce.bindFramebuffer(I.FRAMEBUFFER,Ae);let Ue=I.createBuffer();I.bindBuffer(I.PIXEL_PACK_BUFFER,Ue),I.bufferData(I.PIXEL_PACK_BUFFER,se.byteLength,I.STREAM_READ),I.readPixels(B,G,W,z,Xe.convert(ze),Xe.convert(He),0);let Qe=P!==null?pe.get(P).__webglFramebuffer:null;ce.bindFramebuffer(I.FRAMEBUFFER,Qe);let rt=I.fenceSync(I.SYNC_GPU_COMMANDS_COMPLETE,0);return I.flush(),await Uh(I,rt,4),I.bindBuffer(I.PIXEL_PACK_BUFFER,Ue),I.getBufferSubData(I.PIXEL_PACK_BUFFER,0,se),I.deleteBuffer(Ue),I.deleteSync(rt),se}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")}},this.copyFramebufferToTexture=function(A,B=null,G=0){A.isTexture!==!0&&(yi("WebGLRenderer: copyFramebufferToTexture function signature has changed."),B=arguments[0]||null,A=arguments[1]);let W=Math.pow(2,-G),z=Math.floor(A.image.width*W),se=Math.floor(A.image.height*W),xe=B!==null?B.x:0,Ae=B!==null?B.y:0;R.setTexture2D(A,0),I.copyTexSubImage2D(I.TEXTURE_2D,G,0,0,xe,Ae,z,se),ce.unbindTexture()};let Wp=I.createFramebuffer(),qp=I.createFramebuffer();this.copyTextureToTexture=function(A,B,G=null,W=null,z=0,se=null){A.isTexture!==!0&&(yi("WebGLRenderer: copyTextureToTexture function signature has changed."),W=arguments[0]||null,A=arguments[1],B=arguments[2],se=arguments[3]||0,G=null),se===null&&(z!==0?(yi("WebGLRenderer: copyTextureToTexture function signature has changed to support src and dst mipmap levels."),se=z,z=0):se=0);let xe,Ae,Re,ze,He,Ue,Qe,rt,St,xt=A.isCompressedTexture?A.mipmaps[se]:A.image;if(G!==null)xe=G.max.x-G.min.x,Ae=G.max.y-G.min.y,Re=G.isBox3?G.max.z-G.min.z:1,ze=G.min.x,He=G.min.y,Ue=G.isBox3?G.min.z:0;else{let dn=Math.pow(2,-z);xe=Math.floor(xt.width*dn),Ae=Math.floor(xt.height*dn),A.isDataArrayTexture?Re=xt.depth:A.isData3DTexture?Re=Math.floor(xt.depth*dn):Re=1,ze=0,He=0,Ue=0}W!==null?(Qe=W.x,rt=W.y,St=W.z):(Qe=0,rt=0,St=0);let nt=Xe.convert(B.format),Ne=Xe.convert(B.type),Lt;B.isData3DTexture?(R.setTexture3D(B,0),Lt=I.TEXTURE_3D):B.isDataArrayTexture||B.isCompressedArrayTexture?(R.setTexture2DArray(B,0),Lt=I.TEXTURE_2D_ARRAY):(R.setTexture2D(B,0),Lt=I.TEXTURE_2D),I.pixelStorei(I.UNPACK_FLIP_Y_WEBGL,B.flipY),I.pixelStorei(I.UNPACK_PREMULTIPLY_ALPHA_WEBGL,B.premultiplyAlpha),I.pixelStorei(I.UNPACK_ALIGNMENT,B.unpackAlignment);let it=I.getParameter(I.UNPACK_ROW_LENGTH),Sn=I.getParameter(I.UNPACK_IMAGE_HEIGHT),Pi=I.getParameter(I.UNPACK_SKIP_PIXELS),rn=I.getParameter(I.UNPACK_SKIP_ROWS),As=I.getParameter(I.UNPACK_SKIP_IMAGES);I.pixelStorei(I.UNPACK_ROW_LENGTH,xt.width),I.pixelStorei(I.UNPACK_IMAGE_HEIGHT,xt.height),I.pixelStorei(I.UNPACK_SKIP_PIXELS,ze),I.pixelStorei(I.UNPACK_SKIP_ROWS,He),I.pixelStorei(I.UNPACK_SKIP_IMAGES,Ue);let ft=A.isDataArrayTexture||A.isData3DTexture,fn=B.isDataArrayTexture||B.isData3DTexture;if(A.isDepthTexture){let dn=pe.get(A),Vt=pe.get(B),Zt=pe.get(dn.__renderTarget),ec=pe.get(Vt.__renderTarget);ce.bindFramebuffer(I.READ_FRAMEBUFFER,Zt.__webglFramebuffer),ce.bindFramebuffer(I.DRAW_FRAMEBUFFER,ec.__webglFramebuffer);for(let qr=0;qr<Re;qr++)ft&&(I.framebufferTextureLayer(I.READ_FRAMEBUFFER,I.COLOR_ATTACHMENT0,pe.get(A).__webglTexture,z,Ue+qr),I.framebufferTextureLayer(I.DRAW_FRAMEBUFFER,I.COLOR_ATTACHMENT0,pe.get(B).__webglTexture,se,St+qr)),I.blitFramebuffer(ze,He,xe,Ae,Qe,rt,xe,Ae,I.DEPTH_BUFFER_BIT,I.NEAREST);ce.bindFramebuffer(I.READ_FRAMEBUFFER,null),ce.bindFramebuffer(I.DRAW_FRAMEBUFFER,null)}else if(z!==0||A.isRenderTargetTexture||pe.has(A)){let dn=pe.get(A),Vt=pe.get(B);ce.bindFramebuffer(I.READ_FRAMEBUFFER,Wp),ce.bindFramebuffer(I.DRAW_FRAMEBUFFER,qp);for(let Zt=0;Zt<Re;Zt++)ft?I.framebufferTextureLayer(I.READ_FRAMEBUFFER,I.COLOR_ATTACHMENT0,dn.__webglTexture,z,Ue+Zt):I.framebufferTexture2D(I.READ_FRAMEBUFFER,I.COLOR_ATTACHMENT0,I.TEXTURE_2D,dn.__webglTexture,z),fn?I.framebufferTextureLayer(I.DRAW_FRAMEBUFFER,I.COLOR_ATTACHMENT0,Vt.__webglTexture,se,St+Zt):I.framebufferTexture2D(I.DRAW_FRAMEBUFFER,I.COLOR_ATTACHMENT0,I.TEXTURE_2D,Vt.__webglTexture,se),z!==0?I.blitFramebuffer(ze,He,xe,Ae,Qe,rt,xe,Ae,I.COLOR_BUFFER_BIT,I.NEAREST):fn?I.copyTexSubImage3D(Lt,se,Qe,rt,St+Zt,ze,He,xe,Ae):I.copyTexSubImage2D(Lt,se,Qe,rt,ze,He,xe,Ae);ce.bindFramebuffer(I.READ_FRAMEBUFFER,null),ce.bindFramebuffer(I.DRAW_FRAMEBUFFER,null)}else fn?A.isDataTexture||A.isData3DTexture?I.texSubImage3D(Lt,se,Qe,rt,St,xe,Ae,Re,nt,Ne,xt.data):B.isCompressedArrayTexture?I.compressedTexSubImage3D(Lt,se,Qe,rt,St,xe,Ae,Re,nt,xt.data):I.texSubImage3D(Lt,se,Qe,rt,St,xe,Ae,Re,nt,Ne,xt):A.isDataTexture?I.texSubImage2D(I.TEXTURE_2D,se,Qe,rt,xe,Ae,nt,Ne,xt.data):A.isCompressedTexture?I.compressedTexSubImage2D(I.TEXTURE_2D,se,Qe,rt,xt.width,xt.height,nt,xt.data):I.texSubImage2D(I.TEXTURE_2D,se,Qe,rt,xe,Ae,nt,Ne,xt);I.pixelStorei(I.UNPACK_ROW_LENGTH,it),I.pixelStorei(I.UNPACK_IMAGE_HEIGHT,Sn),I.pixelStorei(I.UNPACK_SKIP_PIXELS,Pi),I.pixelStorei(I.UNPACK_SKIP_ROWS,rn),I.pixelStorei(I.UNPACK_SKIP_IMAGES,As),se===0&&B.generateMipmaps&&I.generateMipmap(Lt),ce.unbindTexture()},this.copyTextureToTexture3D=function(A,B,G=null,W=null,z=0){return A.isTexture!==!0&&(yi("WebGLRenderer: copyTextureToTexture3D function signature has changed."),G=arguments[0]||null,W=arguments[1]||null,A=arguments[2],B=arguments[3],z=arguments[4]||0),yi('WebGLRenderer: copyTextureToTexture3D function has been deprecated. Use "copyTextureToTexture" instead.'),this.copyTextureToTexture(A,B,G,W,z)},this.initRenderTarget=function(A){pe.get(A).__webglFramebuffer===void 0&&R.setupRenderTarget(A)},this.initTexture=function(A){A.isCubeTexture?R.setTextureCube(A,0):A.isData3DTexture?R.setTexture3D(A,0):A.isDataArrayTexture||A.isCompressedArrayTexture?R.setTexture2DArray(A,0):R.setTexture2D(A,0),ce.unbindTexture()},this.resetState=function(){w=0,C=0,P=null,ce.reset(),lt.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Hn}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorspace=et._getDrawingBufferColorSpace(e),t.unpackColorSpace=et._getUnpackColorSpace()}};function _p(n,e=!1){let t=n[0].index!==null,r=new Set(Object.keys(n[0].attributes)),i=new Set(Object.keys(n[0].morphAttributes)),s={},o={},a=n[0].morphTargetsRelative,l=new nn,c=0;for(let u=0;u<n.length;++u){let d=n[u],f=0;if(t!==(d.index!==null))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+u+". All geometries must have compatible attributes; make sure index attribute exists among all geometries, or in none of them."),null;for(let h in d.attributes){if(!r.has(h))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+u+'. All geometries must have compatible attributes; make sure "'+h+'" attribute exists among all geometries, or in none of them.'),null;s[h]===void 0&&(s[h]=[]),s[h].push(d.attributes[h]),f++}if(f!==r.size)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+u+". Make sure all geometries have the same number of attributes."),null;if(a!==d.morphTargetsRelative)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+u+". .morphTargetsRelative must be consistent throughout all geometries."),null;for(let h in d.morphAttributes){if(!i.has(h))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+u+".  .morphAttributes must be consistent throughout all geometries."),null;o[h]===void 0&&(o[h]=[]),o[h].push(d.morphAttributes[h])}if(e){let h;if(t)h=d.index.count;else if(d.attributes.position!==void 0)h=d.attributes.position.count;else return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+u+". The geometry must have either an index or a position attribute"),null;l.addGroup(c,h,u),c+=h}}if(t){let u=0,d=[];for(let f=0;f<n.length;++f){let h=n[f].index;for(let g=0;g<h.count;++g)d.push(h.getX(g)+u);u+=n[f].attributes.position.count}l.setIndex(d)}for(let u in s){let d=xp(s[u]);if(!d)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the "+u+" attribute."),null;l.setAttribute(u,d)}for(let u in o){let d=o[u][0].length;if(d===0)break;l.morphAttributes=l.morphAttributes||{},l.morphAttributes[u]=[];for(let f=0;f<d;++f){let h=[];for(let x=0;x<o[u].length;++x)h.push(o[u][x][f]);let g=xp(h);if(!g)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the "+u+" morphAttribute."),null;l.morphAttributes[u].push(g)}}return l}function xp(n){let e,t,r,i=-1,s=0;for(let c=0;c<n.length;++c){let u=n[c];if(e===void 0&&(e=u.array.constructor),e!==u.array.constructor)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.array must be of consistent array types across matching attributes."),null;if(t===void 0&&(t=u.itemSize),t!==u.itemSize)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.itemSize must be consistent across matching attributes."),null;if(r===void 0&&(r=u.normalized),r!==u.normalized)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.normalized must be consistent across matching attributes."),null;if(i===-1&&(i=u.gpuType),i!==u.gpuType)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.gpuType must be consistent across matching attributes."),null;s+=u.count*t}let o=new e(s),a=new kt(o,t,r),l=0;for(let c=0;c<n.length;++c){let u=n[c];if(u.isInterleavedBufferAttribute){let d=l/t;for(let f=0,h=u.count;f<h;f++)for(let g=0;g<t;g++){let x=u.getComponent(f,g);a.setComponent(f+d,g,x)}}else o.set(u.array,l);l+=u.count*t}return i!==void 0&&(a.gpuType=i),a}import{MercatorCoordinate as Z2}from"maplibre-gl";var lf=n=>Z2.fromLngLat(n),of=lf($n),yp=of.meterInMercatorCoordinateUnits();function vp(n){let e=lf(n);return[(e.x-of.x)/yp,(e.y-of.y)/yp]}function Sp(n){let e=lf(n),t=e.meterInMercatorCoordinateUnits();return new at().set(t,0,0,e.x,0,0,t,e.y,0,t,0,0,0,0,0,1)}function af(n,e){return new zt(n,new pi({color:e,side:Yt,flatShading:!0}))}function Mp(n){n.add(new po(16777215,10073037,1.95));let e=new go(16773853,2.15);e.position.set(-70,130,80),n.add(e)}function J2(n,e){let t=new rs;Mp(t);let r=1321,i=()=>(r=Math.imul(1664525,r)+1013904223>>>0)/4294967296,s={};function o(h,g){h.index&&(h=h.toNonIndexed()),h.deleteAttribute("uv"),(s[g]??=[]).push(h)}function a(h,g,x,m,p,M,_,v=0){o(new fr(m,p,M).rotateY(-v).translate(h,g,x),_)}for(let[h,g]of n.buildings){let x=g.map(vp),[m,p]=x[0];if(Math.abs(m)>730||Math.abs(p)>275||x.length<4)continue;let M=/T Wallace|Library/.test(h)?14:8+Math.floor(i()*3)*2,_=new ls(x.map(([C,P])=>new de(C,-P))),v=new cs(_,{depth:M,bevelEnabled:!1}).rotateX(-Math.PI/2);o(v,"#b1846b"),o(new cs(_,{depth:.65,bevelEnabled:!1}).rotateX(-Math.PI/2).translate(0,M,0),"#e3dbcd");let T=new gn().setFromBufferAttribute(v.attributes.position),w=T.getCenter(new N);for(let C=-1;C<2;C++)a(w.x+C*4,M+.98,w.z,3,.9,4,"#a7a499"),a(w.x+C*4,M+1.46,w.z,2.5,.2,3.5,"#c5beb1");for(let C=1;C<x.length;C++){let[P,y]=x[C-1],[S,E]=x[C],D=Math.hypot(S-P,E-y),L=Math.atan2(E-y,S-P);if(!(D<2)){for(let U=2;U<M-1;U+=3.75)a((P+S)/2,U+.5,(y+E)/2,D-.65,1.74,.23,"#34515c",L);for(let U=2;U<D-1;U+=2.4)a(P+(S-P)*U/D,M/2,y+(E-y)*U/D,.18,M,.33,"#d7c4ad",L)}}}for(let[h,g]of Object.entries(s))t.add(af(_p(g),h));let l=n.trees.filter((h,g)=>!e||g%3===0&&h[0]>900&&h[0]<3e3&&h[1]>900&&h[1]<1900).map(([h,g,x])=>[...vp([-83.385+h/133e3,42.501-g/180500]),x]),c=new di(new co(1,0),new pi({flatShading:!0,side:Yt}),l.length),u=new di(new as(.21,.39,1,5),new pi({color:7493955,side:Yt}),l.length),d=new di(new so(1,8).rotateX(-Math.PI/2),new ui({color:599327,side:Yt,opacity:.27,transparent:!0,depthWrite:!1}),l.length),f=new Pt;for(let[h,[g,x,m]]of l.entries()){let p=m*(1+i()*.8),M=(_,v,T,w,C,P,y)=>{f.position.set(v,T,w),f.scale.set(C,P,y),f.updateMatrix(),_.setMatrixAt(h,f.matrix)};f.rotation.y=i()*6,M(c,g,p+.54*m,x,m,p*.8,m*.97),c.setColorAt(h,new Je([4816198,4878655,3761736,6457669,4225106,7638604][Math.floor(i()*6)])),M(u,g,p*.52,x,1,p*1.1,1),M(d,g+m*.4,.09,x-m*.58,m*1.2,1,m*1.26)}for(let h of[c,d,u])h.frustumCulled=!1,t.add(h);return t.stems=u,t}function $2(){let n=new rs;Mp(n);let e=new dr;n.add(e);function t(r,i,s,o,a,l,c){let u=af(new fr(o,a,l),c);u.position.set(r,i,s),e.add(u)}t(0,.52,0,1.93,.56,4.45,968583),t(0,.83,0,1.89,.24,4.25,3204258),t(0,1.14,.15,1.73,.59,2.47,1387577),t(0,1.48,.15,1.66,.12,2.34,4646315),t(0,.34,2.22,1.91,.18,.14,1517109),t(0,.57,2.24,.51,.18,.04,16777215);for(let r of[-1,1]){t(.69*r,.74,2.23,.49,.15,.08,16724013),t(.67*r,.72,-2.23,.55,.17,.09,16777170),t(.86*r,1.17,.07,.09,.53,.11,1097098);for(let i of[-1.39,1.39]){let s=af(new as(.375,.375,.25,18),1450283);s.rotation.z=Math.PI*.5,s.position.set(r*.91,.38,i),e.add(s)}}return{car:e,scene:n}}function bp(n,e){let t,r,i,s=new fi,o=Sp($n);return{id:"world3d",type:"custom",renderingMode:"3d",onAdd(a,l){t=new ql({canvas:a.getCanvas(),context:l,antialias:!1}),t.autoClear=!1;let c=l.getExtension("WEBGL_debug_renderer_info"),u=c&&/swiftshader|llvmpipe/i.test(l.getParameter(c.UNMASKED_RENDERER_WEBGL));u&&a.setPixelRatio(.76),r=J2(e,u),i=$2()},render(a,{defaultProjectionData:l}){if(n.mode==="satellite"||n.map.getZoom()<14)return;let c=(u,d)=>{s.projectionMatrix.fromArray(l.mainMatrix).multiply(d),t.render(u,s)};t.resetState(),n.near&&(r.stems.visible=n.map.getZoom()>17.1,c(r,o)),n.mode==="drive"&&(i.car.rotation.y=-n.bearing*Math.PI/180,c(i.scene,Sp(n.position)))},onRemove(){t?.dispose()}}}function wp(n,e){let{map:t}=n,r=new Set,i=0,s=0,o,a=["w","s","a","d","ArrowLeft","ArrowRight","ArrowUp","ArrowDown"," "];function l(d,f){f?r.add(d):r.delete(d)}for(let d of["keydown","keyup"])window.addEventListener(d,f=>{if(!(n.mode!=="drive"||f.target.tagName==="INPUT")){if(f.key==="Escape")return e();a.includes(f.key)&&(f.preventDefault(),l(f.key,d==="keydown"))}});window.addEventListener("blur",()=>r.clear()),document.querySelectorAll("[data-key]").forEach(d=>{d.onpointerdown=f=>{d.setPointerCapture(f.pointerId),l(d.dataset.key,!0)},d.onlostpointercapture=()=>l(d.dataset.key,!1)});function c([d,f],h,g){let x=g*Math.PI/180;return[d+Math.sin(x)*h/111320/Math.cos(f*Math.PI/180),Math.max(-84,Math.min(84,f+Math.cos(x)*h/111320))]}function u(d){if(n.mode!=="drive")return;let f=Math.min(.12,(d-s)/1e3);s=d;let h=(m,p)=>r.has(m)||r.has(p)?1:0,g=h("w","ArrowUp")-h("s","ArrowDown"),x=h("d","ArrowRight")-h("a","ArrowLeft");if(r.has(" ")?i=0:g?i=Math.min(19,Math.max(-8,i+f*g*(g*i<0?13:5.7))):i=Math.sign(i)*Math.max(0,Math.abs(i)-f*3),n.bearing+=x*f*(i<0?-1:1)*Math.min(77,32+Math.abs(i)*6),n.position=c(n.position,f*i,n.bearing),x||i||r.size||n.initial){let m=c(n.position,4,n.bearing);t.jumpTo({center:m,bearing:n.bearing,pitch:74,zoom:Math.min(22,Math.log2(t.getContainer().clientHeight*1.5*40075016*Math.cos(m[1]*Math.PI/180)/(512*19)))}),n.initial=!1}document.getElementById("speed").textContent=Math.round(Math.abs(i)*2.237),o=requestAnimationFrame(u)}return{start(d,f){n.position=d,n.bearing=f,i=0,s=performance.now(),n.initial=!0,u(s)},stop(){cancelAnimationFrame(o),r.clear()}}}var Q2={ScanLine:Uc,Search:Fc,ArrowRight:vc,Box:Mc,Satellite:Dc,CarFront:bc,MapPin:Pc,ChevronUp:Ac,Grid2x2:Yo,ArrowUpDown:Sc,Info:Ec,House:Zo,LocateFixed:Cc,Plus:Lc,Minus:Ic,X:Nc,ChevronRight:wc,ArrowLeft:yc,LockKeyhole:Rc,Download:Tc},K=n=>document.getElementById(n),Ke=(n,e,t)=>{let r=document.createElement(n);return e!=null&&(r.textContent=e),t&&(r.className=t),r},Ti=n=>_c(Q2[n]);document.querySelectorAll("[data-icon]").forEach(n=>n.replaceWith(Ti(n.dataset.icon)));var vt=window.SmartParkConfig||{},ys=()=>innerWidth<=760,Tp;function wt(n){K("toast").textContent=n,K("toast").hidden=!1,clearTimeout(Tp),Tp=setTimeout(()=>K("toast").hidden=!0,4e3)}var cf=await fetch("./campus.json").then(n=>n.json()),It=Of(cf.lots);if(vt.allowOakland!==!1&&vt.useScanDrafts!==!1)try{let n=await fetch("./drafts.json").then(e=>e.json());for(let e of It)n[e.id]&&(e.spaces=n[e.id],e.scanYear=2025)}catch{console.warn("2025 drafts unavailable. Showing original row estimates.")}var Ip=new Set(It.map(n=>n.id));function xf(n){return"smartpark:layout:"+n.id}function Ro(n){if(!It.includes(n)&&!n.loadedLocal){n.loadedLocal=!0;try{let e=JSON.parse(localStorage.getItem(xf(n)));Array.isArray(e)&&(n.spaces=e)}catch{}}return n.pos??=Bo(n.ring),n.spaces??=[],n}It.forEach(Ro);var Kl=await fetch("./detroit.json").then(n=>n.json()).catch(()=>null),Lp=new Map,Ss=new Map;try{for(let n of JSON.parse(localStorage.getItem("smartpark:outlines")||"[]"))n.custom&&Array.isArray(n.ring)&&Ss.set(n.id,Ro(n))}catch{}function e3(){try{localStorage.setItem("smartpark:outlines",JSON.stringify([...Ss.values()].map(({id:n,name:e,ring:t,pos:r,custom:i,source:s})=>({id:n,name:e,ring:t,pos:r,custom:i,source:s}))))}catch{wt("Could not save this outline on this device. Export to keep a copy.")}}var uf="",_s=n=>!bn(n)&&!n.covered;function ff(){let n=Un&&le.getBounds().contains(Un.getLngLat())?Un.getLngLat():le.getCenter(),e=t=>n.distanceTo(Pp.convert(t.pos))+(t.spaces?.length?0:250)+(t.ring?0:200)+(t.unnamed?130:0)+(t.wsu&&Kr(n.toArray())?-800:0);return Dt.filter(t=>_s(t)&&le.getBounds().contains(t.pos)).sort((t,r)=>e(t)-e(r))[0]}function t3(n){return n.unnamed?"nearby lot":n.name.replace(/^WSU /,"")}var _f=n=>Math.abs(n.lng-$n[0])<.0108&&Math.abs(n.lat-$n[1])<.0048,Dp=()=>Math.max(14.7,Math.min(16.58,Math.log2((innerWidth-(ys()?30:360))*29585e3/512/1120))),jl=()=>({top:0,left:ys()?0:Math.min(310,innerWidth*.29),right:ys()?26:18,bottom:ys()?Math.min(305,innerHeight*.36):0});j2(2);var le=new K2({container:"map",style:yd(vt),center:$n,pitch:45,bearing:-13,zoom:Dp(),minZoom:1.5,maxZoom:22,maxPitch:80,attributionControl:!1,canvasContextAttributes:{antialias:!1},pixelRatio:Math.min(devicePixelRatio,1.6),renderWorldCopies:!0});le.setPadding(jl());var Ve={map:le,mode:"aerial",near:!0,position:$n},ct=null,tt,un,vs=!1,Dt=It,Ai=[],Ri=!1,Zl="",Yl=[],Ep="",Cp,Eo=0,Rp=wp(Ve,()=>yn("aerial")),Up=["aerial","satellite","drive"],n3='<a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a> \xB7 <a href="https://openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> \xB7 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">\xA9 OpenStreetMap contributors</a>',r3=n=>new Ap(n.ring[0],n.ring[0]).extend(n.ring.reduce((e,t)=>e.extend(t),new Ap)),df="",Hr=!1;function Jl(){K("credit").innerHTML=n3,vt.parkingCredit&&!Ve.near&&K("credit").append(" \xB7 "+vt.parkingCredit),!Ve.near&&Kr(le.getCenter().toArray())&&Ve.mode!=="satellite"&&K("credit").append(" \xB7 USDA NAIP / USGS"),vt.vectorCredit&&K("credit").append(" \xB7 "+vt.vectorCredit),Ve.mode==="satellite"?df&&K("credit").append(" \xB7 "+df):Ve.near&&K("credit").append(" \xB7 USDA NAIP / USGS"+(It.some(n=>n.scanYear)?" \xB7 Oakland County, Michigan (2025)":""))}var i3=rd(le,Ve,vt,n=>{df=n,Jl()});function yf(){let n=Hr&&Ve.mode==="satellite";document.body.classList.toggle("photoOnly",n),K("cleanPhoto").textContent=n?"Show overlays":"Photo only",K("cleanPhoto").setAttribute("aria-pressed",String(n));for(let e of["area","edge","highlight","cities","street"])le.setLayoutProperty(e,"visibility",n?"none":"visible");le.getLayer("parking-outline")&&le.setLayoutProperty("parking-outline","visibility",n||Ve.near?"none":"visible"),Po()}K("cleanPhoto").onclick=()=>{Hr=!Hr,yf()};function Po(){for(let n of["spot","spotline"])le.setLayoutProperty(n,"visibility",K("spaces").checked&&!(Ve.mode==="satellite"&&Hr)?"visible":"none");K("spaces").checked||(un=null,Vr(),tt&&Xn())}function Vr(){let n=un||tt?.ring&&Kn(tt.ring);le.getSource("focus").setData(Jt(n?[n]:[]))}function _r(){le.getSource("lots").setData(Jt(Dt.filter(n=>n.ring).map(n=>Sr("Polygon",[n.ring,...n.holes||[]],{id:n.id,access:n.access})))),le.getSource("bays").setData(Jt(Dt.flatMap(n=>n.spaces)))}function Io(){let n=le.getZoom(),e=Ve.mode==="satellite",t=Ve.mode==="drive"||n<12?[]:Dt.filter(s=>le.getBounds().contains(s.pos)&&(!tt||n<16.6||s.id!==tt.id)),r=t.map(s=>s.id+"-"+s.name).join(",")+"-"+tt?.id+"-"+(n>16.85);if(Ep!==r){Yl.forEach(s=>s.marker.remove()),Yl=[],Ep=r;for(let s of t){let o=Ke("button",null,"pin "+(s.access==="private"?"private ":"")+(s.id===tt?.id?"selected":""));o.append(Ke("i","P"),Ke("span",s.name)),o.title=s.name,o.setAttribute("aria-label",s.name),o.onclick=l=>{l.stopPropagation(),Fn(s)};let a=new $l({element:o,anchor:"bottom",offset:[0,-5],subpixelPositioning:!0}).setLngLat(s.pos).addTo(le);Yl.push({lot:s,b:o,marker:a})}}let i=[];for(let{lot:s,b:o}of[...Yl].sort((a,l)=>(l.lot===tt)-(a.lot===tt)||l.lot.spaces.length-a.lot.spaces.length)){let a=le.project(s.pos),c=i.some(u=>Math.abs(u.y-a.y)<37&&Math.abs(u.x-a.x)<86)||n<15.2||!Ip.has(s.id)&&s.unnamed;o.classList.toggle("mini",c&&s!==tt),o.hidden=s!==tt&&i.some(u=>Math.abs(u.y-a.y)<32&&Math.abs(u.x-a.x)<(u.mini?29:55)),o.hidden||i.push({...a,mini:c})}}function Co(){K("autoScan").querySelector("span").textContent=Ve.near?"Scan East crescent":ff()?"Scan "+t3(ff()):"Scan map center",K("autoScan").disabled=!1,K("outline").hidden=Ve.near||!!(vt.satellite&&vt.allowTracing!==!0),K("detail").hidden=!0,K("lots").hidden=K("listTitle").hidden=!1,K("lots").replaceChildren();let n=!Ve.near&&Un?.getLngLat(),e=r=>n.distanceTo(Pp.convert(r.pos)),t=[...Dt].sort((r,i)=>(vs?i.spaces.length-r.spaces.length:0)||(!Ve.near&&Kr(le.getCenter().toArray())?+!!(i.wsu&&!i.unnamed&&i.spaces.length)-+!!(r.wsu&&!r.unnamed&&r.spaces.length):0)||(n&&!vs?e(r)-e(i):0)||Number(r.unnamed||0)-Number(i.unnamed||0)||r.name.localeCompare(i.name,"en",{numeric:!0}));K("count").replaceChildren("Parking areas ",Ke("span",String(t.length))),K("sort").querySelector("span").textContent=vs?"Spaces":n?"Nearest":"Name",t.length||K("lots").append(Ke("p",le.getZoom()<13?"Zoom in to see parking.":"No parking data loaded here. Try zooming in."));for(let r of t){let i=Ke("button",null,"lot"+(r.access==="private"?" restricted":"")),s=Ke("div");if(s.append(Ke("b",r.name),Ke("small",r.spaces.length?r.spaces.length+(r.scanYear?" detected \xB7 2025":" estimated spaces")+(r.access==="private"?" \xB7 Private":""):r.access==="private"?"Private access":r.covered?"Building footprint":Ui(r))),n){let o=e(r);s.lastChild.prepend((o<1e3?Math.round(o)+" m":(o/1e3).toFixed(1)+" km")+" \xB7 ")}i.append(Ke("span","P","badge"),s,Ti(r.access==="private"?"LockKeyhole":"ChevronRight")),i.onclick=()=>Fn(r),K("lots").append(i)}K("caption").textContent=Ve.near?"Estimated layouts \xB7 Occupancy unknown":Dt.some(r=>r.spaces.length)?"Blue spaces are estimates \xB7 Occupancy unknown":n?"Straight-line distance \xB7 Occupancy unknown":"Coverage varies \xB7 Occupancy unknown"}var xr=new WeakMap;function hf(n=tt||(Ve.near?It.find(e=>e.name==="East crescent"):ff()||null)){return hd(n,It.includes(n),(e,t)=>{xr.has(e)||xr.set(e,e.spaces),Eo++,e.spaces=t,Dt.includes(e)||Dt.push(e),It.includes(e)||Lp.set(e.id,e),_r(),Fn(e),wt("Preview only \xB7 Export to save this draft"),window.dispatchEvent(new CustomEvent("smartpark:draft",{detail:e}))},vt,le.getCenter().toArray())}K("autoScan").onclick=()=>hf();function s3(){let n=tt,e=n.ring?Sr("Polygon",[n.ring,...n.holes||[]],{name:n.name,id:n.id,source:n.source,access:n.access}):Sr("Point",n.pos,{name:n.name,id:n.id,source:n.source}),t={...Jt([e,...n.spaces]),attribution:"\xA9 OpenStreetMap contributors (ODbL) \xB7 Oakland County, Michigan (2025) or USDA NAIP / USGS where applicable",osmLicense:"https://opendatacommons.org/licenses/odbl/1-0/",reviewRequired:!0},r=URL.createObjectURL(new Blob([JSON.stringify(t)],{type:"application/geo+json"})),i=Ke("a");i.href=r,i.download="smartpark-"+n.id+".geojson",i.click(),setTimeout(()=>URL.revokeObjectURL(r),5e3),window.dispatchEvent(new CustomEvent("smartpark:export",{detail:t}))}function Xn(){let n=tt;K("autoScan").querySelector("span").textContent=_s(n)?"Scan parking spaces":"Overhead scan unavailable",K("autoScan").disabled=!_s(n),K("outline").hidden=!0,K("lots").hidden=K("listTitle").hidden=!0;let e=K("detail");e.hidden=!1,e.replaceChildren();let t=Ke("button","All parking areas","back");t.prepend(Ti("ArrowLeft")),t.onclick=()=>{Ve.near?ws():(Ms(),le.easeTo({zoom:15}))};let r=Ke("dl"),i=(a,l)=>r.append(Ke("dt",a),Ke("dd",l));un&&i("Space ID",un.properties.id.slice(n.id.length+1).replaceAll("-","\u2013")),i("Spaces",n.spaces.length?n.spaces.length+(xr.has(n)?" in draft":n.scanYear?" detected \xB7 2025":" estimated"):"Unmapped"),un&&i("Method",un.properties.source),n.capacity&&i("OSM capacity",String(n.capacity)),i("Access",{yes:"Public per map",private:"Private",customers:"Customers",permit:"Permit required",no:"Restricted"}[n.access]||"Check signs"),i("Occupancy","Unknown");let s=Ke("button","Drive here","go");s.prepend(Ti("CarFront")),s.onclick=()=>yn("drive");let o=Ke("button","Export GeoJSON","alt");if(o.prepend(Ti("Download")),o.onclick=s3,e.append(t,Ke("h2",n.name),Ke("p",Ui(n)==="Proposed layout"?"Proposed design only. Aisles and spaces are hypothetical.":_s(n)?n.spaces.length?Ui(n).includes("estimates")?Ui(n)[0].toUpperCase()+Ui(n).slice(1)+". Check markings and signs.":"Zoom in and select a space to inspect it.":n.ring?"Scan this lot or add rows from verified measurements.":"Parking point only. Check the photo for neighboring lots.":"A roof or building covers this location. Use a verified floor plan for indoor parking."),r),xr.has(n)){let a=Ke("button","Restore previous layout","alt");a.onclick=()=>{n.spaces=xr.get(n),xr.delete(n),un=null,_r(),Vr(),Xn(),window.dispatchEvent(new CustomEvent("smartpark:draft",{detail:n}))},e.append(a)}else if(_s(n)&&!It.includes(n)&&(!vt.loadLot||n.custom)&&(!vt.satellite||vt.allowTracing===!0)){let a=Ke("button","Map a row of spaces","alt");if(a.onclick=a3,e.append(a),n.spaces.at(-1)?.properties.row){let l=Ke("button","Undo last row","alt");l.onclick=()=>{let c=n.spaces.at(-1).properties.row;n.spaces=n.spaces.filter(u=>u.properties.row!==c),un=null,Sf(n),Vr(),Xn()},e.append(l)}}if(n.ring&&_s(n)&&!It.includes(n)&&!xr.has(n)&&(!vt.satellite||vt.allowTracing===!0)&&(!vt.loadLot||n.custom)){if(!n.spaces.length){let l=Ke("button","Suggest rows from outline","alt");l.onclick=()=>{let c=qf(n);if(!c.length)return wt("No standard rows fit this shape. Mark a drive aisle or use a photo.");xr.set(n,n.spaces),n.spaces=c,window.dispatchEvent(new CustomEvent("smartpark:draft",{detail:n})),_r(),Xn(),wt("Planning proposal only \xB7 Aisles and spaces have not been observed.")},e.insertBefore(l,e.querySelector(".alt"))}let a=Ke("button","Mark a drive aisle","alt");a.onclick=()=>Fp(n),e.insertBefore(a,e.querySelector(".alt"))}if(e.insertBefore(s,e.querySelector(".alt")),e.append(o),n.custom){let a=Ke("button","Remove custom outline","back");a.onclick=()=>{if(confirm("Remove this outline and its local edits from this device?")){Ss.delete(n.id);try{localStorage.removeItem(xf(n))}catch{}e3(),Ms(),Mf()}},e.append(a)}K("caption").textContent=n.source+(n.spaces.length?" \xB7 Review estimates before use":" \xB7 No live availability")}function Fp(n=null){if(le.getZoom()<14)return wt("Zoom closer to the parking area first.");Ve.mode!=="satellite"&&yn("satellite"),ct={draw:!0,lot:n,points:[],pins:[]},K("panel").hidden=!0,K("edit").hidden=!1,K("amount").parentElement.hidden=!0,K("doneOutline").hidden=!!n,K("undoOutline").hidden=!1,le.getCanvas().style.cursor="crosshair",vf()}function vf(){let{points:n,lot:e}=ct;K("editText").textContent=e?"Tap both ends of a drive aisle.":"Tap the lot corners in order \xB7 "+n.length+" points",K("doneOutline").disabled=n.length<3,K("undoOutline").disabled=!n.length;let t=n.length>=2?[Sr("LineString",n.length>2?[...n,n[0]]:n)]:[];le.getSource("focus").setData(Jt(t))}K("outline").onclick=()=>Fp();K("undoOutline").onclick=()=>{ct.points.pop(),ct.pins.pop()?.remove(),vf()};K("doneOutline").onclick=()=>{let n=[...ct.points,ct.points[0]];if(n.length<4||Jr(n)<42||Jr(n)>75e4)return wt("Outline one parking lot with at least three distinct corners.");for(let r=1;r<n.length;r++)for(let i=1;i<r;i++)if(sc(n[i-1],n[i],n[r-1],n[r]))return wt("The outline crosses itself. Undo a point.");let e="drawn-"+Ho(n),t=Ro({id:e,name:"Custom lot "+(Ss.size+1),ring:n,pos:Li(n),source:"User outline",custom:!0});Ss.set(e,t),yr(),Dt=[t,...Dt.filter(r=>r.id!==e)],_r(),Fn(t)};function o3(n){let e=n.toArray();if(ct.lot&&!Bn(e,ct.lot))return wt("Place the aisle inside this lot.");if(ct.points.length>=80)return wt("Finish the outline or undo a point.");ct.points.push(e),ct.pins.push(new $l({element:Ke("span","","corner-pin")}).setLngLat(e).addTo(le)),vf();let{points:t,lot:r}=ct;if(r&&t.length===2){let i=Cs(r,[t]).filter(o=>!r.spaces.some(a=>jn(o.geometry.coordinates[0],a.geometry.coordinates[0])));if(!i.length)return K("undoOutline").click(),wt("No room for new rows. Check the aisle length and clearance.");let s=Date.now();i.forEach((o,a)=>Object.assign(o.properties,{id:r.id+"-manual-aisle-"+s+"-"+a,row:s,source:"Manual aisle estimate",evidence:"User-marked aisle \xB7 assumed spacing"})),r.spaces.push(...i),Sf(r),yr(),K("spaces").checked=!0,Po(),Xn(),wt(i.length+" new estimates \xB7 check against signs and markings")}}function yr(){ct&&(ct.marker?.remove(),ct.draw&&(ct.pins.forEach(n=>n.remove()),K("amount").parentElement.hidden=!1,K("undoOutline").hidden=K("doneOutline").hidden=!0,Vr()),ct=null,le.getCanvas().style.cursor="",K("edit").hidden=!0,K("panel").hidden=Ve.mode==="drive")}function a3(){tt&&(Ve.mode!=="satellite"&&yn("satellite"),ct={lot:tt},K("panel").hidden=!0,K("edit").hidden=!1,K("editText").textContent="Click the midpoint of the first divider.",le.getCanvas().style.cursor="crosshair")}K("stopEdit").onclick=()=>yr();function l3(n){let e=ct.lot;if(!ct.a){ct.a=n,ct.marker=new $l({color:"#35dbac"}).setLngLat(n).addTo(le),K("editText").textContent="Click the midpoint of the last divider.";return}let t=ct.a,r=Number(K("amount").value);if(!Number.isInteger(r)||r<1||r>100)return wt("Use a whole number from 1 to 100.");let i=111320*Math.cos(t.lat*Math.PI/180),s=[(n.lng-t.lng)*i,(t.lat-n.lat)*111320];if(Math.hypot(...s)/r<1.5||Math.hypot(...s)/r>5)return wt("The widths look unusual. Check the number and end point.");let o=Xr([0,0],s,r,5.3),a=Date.now(),l=o.spaces.map((c,u)=>{let d=c.polygon.map(([f,h])=>[t.lng+f/i,t.lat-h/111320]);return Kn([...d,d[0]],{lot:e.id,id:e.id+"-R"+a+"-"+(u+1),row:a,status:"unknown",source:"Manual estimate"})});if(e.ring&&l.some(c=>!Di(c.geometry.coordinates[0].slice(0,4),e)))return wt("Keep the entire row inside the lot.");if(l.some(c=>e.spaces.some(u=>jn(c.geometry.coordinates[0],u.geometry.coordinates[0]))))return wt("This row overlaps existing spaces. Check its position.");e.spaces.push(...l),Sf(e),yr(),K("spaces").checked=!0,Po(),Xn()}function Sf(n){try{localStorage.setItem(xf(n),JSON.stringify(n.spaces))}catch{wt("Local storage unavailable. Export to keep this layout.")}_r(),window.dispatchEvent(new CustomEvent("smartpark:layout",{detail:n}))}function Ms(){yr(),tt=un=null,Eo++,Vr(),Io(),Co()}function Fn(n,e=!0){if(Ri&&(Eo++,yr(),tt=n,un=null,K("panel").classList.remove("compact"),Hr&&(Hr=!1,yf()),n.ring&&e?le.fitBounds(r3(n),{padding:ys()?34:80,maxZoom:19.5,pitch:Ve.mode==="aerial"?31:0,bearing:0,duration:620,linear:!0,retainPadding:!1}):e&&le.easeTo({center:n.pos,zoom:18,duration:620}),K("spaces").checked=!0,Po(),Xn(),Io(),Vr(),window.dispatchEvent(new CustomEvent("smartpark:lot",{detail:n})),!It.includes(n)&&!n.custom&&vt.loadLot&&!xr.has(n))){let t=++Eo;Promise.resolve(vt.loadLot(n)).then(r=>{t!==Eo||tt!==n||!r||(r.ring&&(n.ring=r.ring,n.holes=r.holes||[]),r.spaces&&(n.spaces=r.spaces.map((i,s)=>Kn(i.geometry.coordinates[0],{source:"SmartPark",id:n.id+"-"+(s+1),status:"unknown",lot:n.id}))),_r(),Xn(),Vr())}).catch(()=>wt("Lot detail could not be loaded."))}}function Mf(){if(!Ri||Ve.near||Ve.mode==="drive"||ct)return;let n=le.getBounds(),e=[n.getWest(),n.getSouth(),n.getEast(),n.getNorth()],t=le.getZoom(),r=Un&&n.contains(Un.getLngLat())?Un.getLngLat():le.getCenter(),i=(a,l,c)=>le.getSource(a)?le.querySourceFeatures(a,{sourceLayer:l,...c?{filter:c}:{}}):[],s=t>=13.5&&!le.isMoving();if(!s&&le.isMoving())return;Ai=Zf({sites:s?i("parkingGeometry","sites",["==","kind","parking"]):[],streets:s?i("parkingGeometry","streets",["==","service","parking_aisle"]):[],buildings:s&&t>=14.5?i("parkingGeometry","buildings"):[],points:t>=13?i("world","poi",["==","class","parking"]):[],box:e,anchor:r.toArray(),zoom:t,local:Kl,cache:Lp,prep:Ro});for(let a of Ss.values())n.contains(a.pos)&&Ai.unshift(a);tt&&!Ip.has(tt.id)&&(Ai=[tt,...Ai.filter(a=>a.id!==tt.id)]);let o=Ai.map(a=>[a.id,a.name,a.spaces.length,!!a.covered].join("/")).join("|");o!==uf||Dt.length!==Ai.length?(uf=o,Dt=Ai,_r(),Io(),tt?Xn():Co()):!tt&&!Dt.length&&Co()}function Np(){if(!Ri)return;let n=le.getCenter(),e=_f(n)&&le.getZoom()>=13;!e&&Ve.near&&!Zl&&(K("subtitle").textContent="OpenStreetMap \xB7 Nearby parking"),e!==Ve.near&&(yr(),Ve.near=e,uf="",le.getLayer("parking-outline")&&le.setLayoutProperty("parking-outline","visibility",e||Hr?"none":"visible"),Dt=e?It:[],tt=un=null,K("region").textContent=e?"FARMINGTON HILLS, MI":"WORLD MAP",K("title").textContent=e?"Orchard Ridge":Zl||"Explore parking",K("subtitle").textContent=e?"Oakland Community College":K("subtitle").textContent||"OpenStreetMap \xB7 Nearby parking",_r(),Jl(),Ms());let t=Ve.near||Ve.mode==="satellite"?"none":"visible";le.getLayoutProperty("extruded","visibility")!==t&&le.setLayoutProperty("extruded","visibility",t),Ve.mode!=="drive"&&(e||(Mf(),Jl(),Kr(n.toArray())?K("region").textContent="DETROIT, MI":K("region").textContent="WORLD MAP"),Io())}function yn(n,e=!1){if(yr(),!Ri)return;let t=Ve.mode,r=n==="drive",i=n==="satellite";if(!(t===n&&!e)){t==="drive"&&Rp.stop(),Ve.mode=n;for(let s of Up)K(s).setAttribute("aria-pressed",String(K(s).classList.toggle("active",s===n)));K("dash").hidden=K("touch").hidden=!r,K("panel").hidden=K("tools").hidden=r,le.stop();for(let s of["dragPan","dragRotate","scrollZoom","touchZoomRotate","keyboard","doubleClickZoom"])r?le[s].disable():le[s].enable();le.setPadding(r?{left:0,right:0,top:0,bottom:0}:jl());for(let s of["sat","earth"])le.getLayer(s)&&le.setLayoutProperty(s,"visibility",i?"visible":"none");for(let s of["stripe","pavement"])le.setLayoutProperty(s,"visibility",i?"none":"visible");if(le.setLayoutProperty("photo","visibility",i?"none":"visible"),Hr=!1,yf(),i3.set(i),le.setPaintProperty("photo","raster-brightness-max",i?1:.78),le.setPaintProperty("photo","raster-saturation",i?0:-.18),le.setPaintProperty("area","fill-opacity",i?.16:r?.22:.34),r){Io();let s=tt?.pos||le.getCenter().toArray(),o=le.getBearing();Ve.near&&!tt&&(s=[-83.37373,42.49171],o=88),tt?.access==="private"&&wt("Private lot \xB7 Simulation only"),Rp.start(s,o)}else e||le.easeTo({center:t==="drive"?Ve.position:le.getCenter(),pitch:i?0:45,bearing:i?0:t==="drive"?-13:le.getBearing(),zoom:t==="drive"?17.4:le.getZoom(),duration:550});Jl(),Np()}}function ws(){Ri&&(Gr(),Un?.remove(),Un=null,yn("aerial",!0),Ms(),K("query").value="",K("results").hidden=!0,Zl="",K("panel").classList.remove("compact"),le.easeTo({center:$n,zoom:Dp(),bearing:-13,pitch:45,duration:650}))}function Ci(n,e,t=15.8){Gr(),Un?.remove();let r=Ke("div",null,"destination");r.append(Ti("MapPin")),r.title=e,Un=new $l({element:r,anchor:"bottom"}).setLngLat(n).addTo(le),Ve.mode==="drive"&&yn("aerial"),vs=!1,Ms(),K("results").hidden=!0,Zl=e,K("panel").classList.remove("compact"),K("subtitle").textContent="OpenStreetMap \xB7 Nearby parking",K("query").value="",_f({lng:n[0],lat:n[1]})||(K("title").textContent=e),le.easeTo({center:n,zoom:t,bearing:0,pitch:Ve.mode==="satellite"?0:35,duration:700})}var Dn=K("results"),bs=K("query"),Ei=0,pf,xs,Bp,gr=-1,Un;function Gr(){Ei++,pf?.abort(),clearTimeout(Bp),Dn.hidden=!0,gr=-1}function mf(){Dn.replaceChildren(),Dn.hidden=!1,gr=-1}function To(n,e,t=""){let r=Ke("button");r.type="button";let i=Ke("span");i.append(Ke("strong",n)),t&&i.append(Ke("small",t)),r.append(Ti("MapPin"),i),r.onclick=()=>{Gr(),bs.blur(),e()},Dn.append(r)}function gf(n){let e=n.display_name.startsWith(n.name)?n.display_name.slice(n.name.length).replace(/^,\s*/,""):n.display_name;To(n.name,()=>{Ci([n.lon,n.lat],n.name,n.zoom),e&&!_f({lng:n.lon,lat:n.lat})&&(K("subtitle").textContent=e)},e)}function Op(n,e,t){try{xs??=new Worker("./lookup.worker.js",{type:"module"}),xs.onmessage=r=>{r.data.id===Ei&&e===Ei&&t(r.data.hits)},xs.onerror=()=>{xs.terminate(),xs=null,e===Ei&&t([])},xs.postMessage({q:n,id:e,center:le.getCenter().toArray()})}catch{t([])}}function kp(n){Ve.near?Fn(n):(ws(),le.once("moveend",()=>Fn(n)))}function c3(){Gr(),mf();let n=bs.value.trim(),e=n.toLowerCase(),t=Ei;if((!n||/orchard|oakland community college|^occ$/.test(e))&&To("Orchard Ridge",ws,"Oakland Community College \xB7 Farmington Hills, MI"),!!n){if(ac(n)&&gf(Rs),/^((wayne state|wsu) )?lot \d/i.test(n))for(let r of Kl?.lots||[])r.wsu&&r.name.toLowerCase().includes(e.replace("wayne state","wsu"))&&To(r.name,()=>bf(r),"Wayne State University \xB7 Detroit");for(let r of It.filter(i=>i.name.toLowerCase().includes(e)))To(r.name,()=>kp(r),"Orchard Ridge");To("Search worldwide for \u201C"+n+"\u201D",()=>zp(n)),n.length>=2&&(Bp=setTimeout(()=>Op(n,t,r=>{for(let i of r)gf(i);r.length&&Dn.append(Ke("p","Suggestions \xA9 GeoNames \xB7 CC BY 4.0"))}),170))}}function bf(n){Ci($r,Rs.name,15.8),le.once("moveend",()=>Fn(Ro(n)))}async function zp(n){if(Gr(),ac(n)){Ci($r,Rs.name,Rs.zoom),K("subtitle").textContent="Detroit, Michigan \xB7 Nearby parking";return}let e=Kl?.lots.find(f=>f.wsu&&f.name.toLowerCase()===n.toLowerCase().replace("wayne state","wsu"));if(e)return bf(e);let t=n.match(/^([-+]?\d+(?:\.\d+)?)\s*(?:,|\s)\s*([-+]?\d+(?:\.\d+)?)$/);if(t&&Math.abs(+t[1])<=85&&Math.abs(+t[2])<=180)return Ci([+t[2],+t[1]],"Selected location",16);let r=Ei;mf();let i=[],s=[],o=!0,a=!0,l=!1,c=()=>{if(r!==Ei)return;mf();let f=gd(n,i,s);for(let g of f)gf(g);o?Dn.append(Ke("p","Searching worldwide\u2026")):f.length||Dn.append(Ke("p",a?"Checking local suggestions\u2026":l?"Worldwide search unavailable. Retry or enter latitude, longitude.":"No matching place. Try adding a city or country.")),l&&f.length&&Dn.append(Ke("p","Worldwide search unavailable. Showing saved places."));let h=[];i.length&&h.push(pd(vt)),f.some(g=>g.local)&&h.push("\xA9 GeoNames \xB7 CC BY 4.0"),h.length&&Dn.append(Ke("p",h.join(" \xB7 ")))};c(),Op(n,r,f=>{s=f,a=!1,(o||!i.length)&&c()}),pf=new AbortController;let u=pf,d=setTimeout(()=>u.abort(),8500);try{i=await md(n,vt,u.signal)}catch{l=!0}finally{clearTimeout(d),o=!1,c()}}bs.oninput=bs.onfocus=c3;bs.onkeydown=n=>{if(Dn.hidden||!["ArrowUp","ArrowDown","Enter"].includes(n.key))return;let e=Array.from(Dn.querySelectorAll("button"));if(e.length){if(n.key==="Enter"){gr>=0&&(n.preventDefault(),e[gr].click());return}n.preventDefault(),gr=gr<0?n.key==="ArrowDown"?0:e.length-1:(gr+(n.key==="ArrowDown"?1:-1)+e.length)%e.length,e.forEach((t,r)=>t.classList.toggle("highlight",r===gr)),e[gr].scrollIntoView({block:"nearest"})}};K("search").onsubmit=n=>{n.preventDefault();let e=bs.value.trim(),t=It.find(r=>r.name.toLowerCase()===e.toLowerCase());!e||/^(occ|orchard ridge|oakland community college)$/i.test(e)?ws():t?(Gr(),kp(t)):zp(e)};document.addEventListener("pointerdown",n=>{K("search").contains(n.target)||Gr()});document.addEventListener("keydown",n=>{K("review").open||n.key==="Escape"&&(Gr(),yr())});K("plus").onclick=()=>le.zoomIn();K("minus").onclick=()=>le.zoomOut();K("north").onclick=()=>le.resetNorth();K("locate").onclick=()=>navigator.geolocation?.getCurrentPosition(n=>Ci([n.coords.longitude,n.coords.latitude],"My location"),()=>wt("Location unavailable. Search for a place instead."));K("brand").onclick=K("home").onclick=ws;K("close").onclick=()=>K("info").close();K("about").onclick=()=>K("info").showModal();K("sort").onclick=()=>{vs=!vs,Co()};K("fold").onclick=()=>{K("panel").classList.toggle("compact"),le.easeTo({padding:K("panel").classList.contains("compact")?{left:0,right:0,top:0,bottom:ys()?70:0}:jl(),duration:300})};K("spaces").onchange=Po;for(let n of Up)K(n).onclick=()=>yn(n);K("exit").onclick=()=>yn("aerial");le.on("click",n=>{if(!Ri||Ve.mode==="drive")return;if(ct)return ct.draw?o3(n.lngLat):l3(n.lngLat);let[e]=le.queryRenderedFeatures(n.point,{layers:["spot"]});if(K("spaces").checked&&e&&(le.getZoom()>=17.1||tt?.id===e.properties.lot)){let i=Dt.find(s=>s.id===e.properties.lot);if(i){tt!==i&&Fn(i,!1),un=i.spaces.find(s=>s.properties.id===e.properties.id),Vr(),Xn(),window.dispatchEvent(new CustomEvent("smartpark:space",{detail:un}));return}}let[t]=le.queryRenderedFeatures(n.point,{layers:["area"]}),r=t&&Dt.find(i=>i.id===t.properties.id);r?Fn(r):tt&&Ms()});le.on("move",()=>{K("arrow").style.transform="rotate("+-le.getBearing()+"deg)"});le.on("moveend",Np);le.on("sourcedata",n=>{["world","parkingGeometry"].includes(n.sourceId)&&!Ve.near&&(clearTimeout(Cp),Cp=setTimeout(Mf,200))});le.on("error",n=>{console.warn(n.error.message),!Ve.near&&n.sourceId==="world"&&!Kr(le.getCenter().toArray())&&wt("Map data unavailable. Check your connection or return to Orchard Ridge.")});le.once("style.load",()=>{le.getSource("roads").setData(vd(cf.roads)),le.addLayer(bp(Ve,cf),"cities"),Ri=!0,_r(),Co(),yn("aerial",!0),K("loader").hidden=!0,window.smartPark={map:le,state:Ve,campus:It,select:Fn,go:Ci,goHome:ws,mode:yn,scanImage:(i,s,o,a={})=>{let l=rc(i,{...a,bounds:s,ring:o});return a.includeInferred!==!0&&(l.spaces=l.spaces.filter(c=>c.source!=="inferred")),ko(l,a.lotId,a.attribution)},review:hf,get lots(){return Dt},get selected(){return tt}};let n=new URLSearchParams(location.search);if(n.has("lat")&&n.has("lon")){let i=Number(n.get("lat")),s=Number(n.get("lon"));Math.abs(i)<=85&&Math.abs(s)<=180&&(Ci([s,i],n.get("place")?.slice(0,100)||"Selected location",Math.max(1,Math.min(20,Number(n.get("zoom"))||15.5))),n.get("area")&&(K("subtitle").textContent=n.get("area").slice(0,120)))}n.get("mode")==="satellite"&&(n.has("lat")&&n.has("lon")&&le.isMoving()?le.once("moveend",()=>yn("satellite")):yn("satellite"));let e=Kl?.lots.find(i=>i.id===n.get("lot"));e&&!n.has("lat")&&bf(e);let t=It.find(i=>i.id===n.get("lot"));t&&Fn(t);let r=It.find(i=>i.id===n.get("scan"));r&&hf(r),window.dispatchEvent(new Event("smartpark:ready"))});window.addEventListener("resize",()=>{Ve.mode!=="drive"&&le.setPadding(jl())});
