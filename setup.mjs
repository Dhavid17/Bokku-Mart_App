import { readFileSync as R, writeFileSync as W } from 'node:fs';
const all=[];
for(const f of ['1_tables','2_functions','3_seed']){
  const t=R(`server/db/${f}.sql`,'utf8').split('\n').filter(l=>!/^\s*--/.test(l)).map(l=>l.trim()).filter(Boolean).join('\n');
  let cur='',q=false;
  for(const l of t.split('\n')){cur+=(cur?'\n':'')+l; q=((cur.match(/\$\$/g)||[]).length%2)===1; if(!q&&l.endsWith(';')){all.push(cur.slice(0,-1));cur='';}}
  if(cur) throw new Error('left '+cur.slice(0,80));
}
W('all.json',JSON.stringify(all));
