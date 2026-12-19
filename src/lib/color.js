export const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
export const toHex=a=>'#'+a.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
export const mix=(a,b,t)=>{const A=rgb(a),B=rgb(b);return toHex(A.map((v,i)=>v+(B[i]-v)*t))};
export const hexA=(h,a)=>'rgba('+rgb(h).join(',')+','+a+')';
export const lum=h=>{const[r,g,b]=rgb(h);return(.299*r+.587*g+.114*b)/255};
export function rgb2hsl(r,g,b){r/=255;g/=255;b/=255;const M=Math.max(r,g,b),n=Math.min(r,g,b),l=(M+n)/2,d=M-n;if(!d)return[0,0,l];const s=d/(1-Math.abs(2*l-1));let h=M==r?((g-b)/d)%6:M==g?(b-r)/d+2:(r-g)/d+4;h=(h/6+1)%1;return[h,s,l]}
export function hsl2hex(h,s,l){const f=n=>{const k=(n+h*12)%12,a=s*Math.min(l,1-l);return(l-a*Math.max(-1,Math.min(k-3,9-k,1)))*255};return toHex([f(0),f(8),f(4)])}
