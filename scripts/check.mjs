import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import vm from 'node:vm';
const site=JSON.parse(await readFile('data/site.json','utf8'));
assert.equal(site.people.length,24,'All 24 family members must be preserved');
assert.equal(new Set(site.people.map(p=>p.id)).size,24,'IDs must be unique');
assert(Array.isArray(site.menu),'Menu must be a list, including when empty');
for(const person of site.people){
  assert.match(person.id,/^[a-z0-9-]+$/);
  assert(person.name && Array.isArray(person.items));
  const {x,y,size}=person.ornament;
  assert(x>0 && x<1100 && y>0 && y<1024 && size>=44,'Ornament must be on the tree');
  for(const item of person.items){
    assert(item.title);
    if(item.image)await access(item.image);
    assert(Array.isArray(item.links),`${person.name}: ${item.title} must have a links array (empty when no link is supplied)`);
    for(const link of item.links)assert.equal(new URL(link.url).protocol,'https:','Shopping links must use HTTPS');
  }
}
// Hit targets may not overlap in the authored photograph's coordinate space.
for(let i=0;i<site.people.length;i++)for(let j=i+1;j<site.people.length;j++){
  const a=site.people[i].ornament,b=site.people[j].ornament;
  assert(Math.hypot(a.x-b.x,a.y-b.y)>(a.size+b.size)/2,`${site.people[i].name}/${site.people[j].name} targets overlap`);
}
new vm.Script(await readFile('assets/app.js','utf8'));
new vm.Script(await readFile('assets/menu-signups.js','utf8'));
const html=await readFile('index.html','utf8');
for(const match of html.matchAll(/(?:src|href)="(assets\/[^"#]+)"/g))await access(match[1]);
for(const file of ['menu.html','local.html'])assert((await readFile(file,'utf8')).includes('index.html#'));
assert(!html.includes('jquery')&&!html.includes('bootstrap'));
console.log(`PASS: ${site.people.length} family members, ${site.people.flatMap(p=>p.items).length} gift ideas, ${site.menu.length} dishes, safe links, distinct ornament targets, JS syntax, local assets and legacy routes.`);
