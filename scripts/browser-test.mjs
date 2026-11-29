import {createRequire} from 'node:module';
import {mkdir,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({channel:'msedge',headless:true});
const base=process.env.TEST_URL||'http://127.0.0.1:4173';
const data=JSON.parse(await readFile('data/site.json','utf8'));
await mkdir('test-results',{recursive:true});
const errors=[];
const page=await browser.newPage({viewport:{width:1536,height:1100},reducedMotion:'reduce'});
page.on('pageerror',error=>errors.push(error.message));
try{
  await page.goto(base);await page.waitForSelector('.ornament');
  assert.equal(await page.locator('.ornament').count(),24);
  assert.equal(await page.locator('#family-picker option').count(),25);
  for(const person of data.people){
    await page.getByRole('button',{name:`Open ${person.name}’s wishlist`,exact:true}).click();
    assert.equal(await page.locator('#wishlist-title').textContent(),`${person.name}’s wishlist`);
    assert.equal(await page.locator('#gift-items .button').count(),0);
    assert.equal(await page.locator('#gift-items .gift-name-link').count(),person.items.filter(i=>i.links.length).length);
    for(const link of await page.locator('#gift-items a').evaluateAll(nodes=>nodes.map(n=>({href:n.href,target:n.target,rel:n.rel})))){
      assert(link.href.startsWith('https://'));assert.equal(link.target,'_blank');assert(link.rel.includes('noopener'));
    }
    await page.getByRole('button',{name:'Close wishlist',exact:true}).click();
  }
  await page.getByRole('button',{name:'Open Adam’s wishlist',exact:true}).click();
  await page.screenshot({path:'test-results/desktop.png',fullPage:true});
  await page.keyboard.press('Escape');assert(await page.locator('#wishlist-panel').isHidden());
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.person),'adam');
  await page.keyboard.press('Enter');assert(await page.locator('#wishlist-panel').isVisible());
  await page.getByRole('button',{name:'Close wishlist',exact:true}).click();
  await page.getByRole('link',{name:'Where',exact:true}).click();
  await page.waitForSelector('#gathering-view:not([hidden])');assert.equal(await page.locator('#event-date').textContent(),'To be confirmed');
  await page.getByRole('link',{name:'Menu',exact:true}).click();
  await page.waitForSelector('#menu-view:not([hidden])');assert.equal(await page.locator('#menu-items tr').count(),data.menu.length);
  await page.screenshot({path:'test-results/menu.png',fullPage:true});
  await page.goBack();await page.waitForSelector('#gathering-view:not([hidden])');
  await page.goto(base+'/menu.html');await page.waitForSelector('#menu-view:not([hidden])');
  await page.goto(base+'/local.html');await page.waitForSelector('#gathering-view:not([hidden])');
  for(const {width,height} of [{width:320,height:568},{width:390,height:844},{width:667,height:375},{width:760,height:900},{width:768,height:900},{width:1024,height:900}]){
    await page.setViewportSize({width,height});await page.goto(base);await page.waitForSelector('.ornament');
    const fits=await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);assert(fits,`Page overflows at ${width}px`);
    const centered=await page.locator('.tree-canvas').evaluate(node=>{const rect=node.getBoundingClientRect();return Math.abs(rect.left+rect.width/2-innerWidth/2)<1;});assert(centered,'Tree canvas must be centered');
    assert(await page.locator('.tree-quote').evaluate(node=>{const quote=node.getBoundingClientRect(),scene=document.querySelector('.christmas-scene').getBoundingClientRect(),footer=document.querySelector('.site-footer').getBoundingClientRect();return quote.top>=scene.bottom-1&&quote.bottom<=footer.top+1;}),'Quote must sit beneath tree and above footer');
    await page.selectOption('#family-picker','sheila');assert.equal(await page.locator('#wishlist-title').textContent(),'Sheila’s wishlist');
    if(width<=760){
      const boxes=await page.locator('.ornament').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,name:n.textContent}}));
      assert(await page.locator('#wishlist-panel').evaluate(node=>node.matches(':modal')),'Mobile wishlist must be a modal');
      await page.getByRole('button',{name:'Close wishlist',exact:true}).click();
      assert(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),'Entire mobile tree view must fit vertically');
      assert(await page.locator('#tree-window').evaluate(node=>node.scrollWidth<=node.clientWidth),'Tree must not need swiping');
      for(const b of boxes){assert(b.x>=0&&b.x+b.w<=width+1&&b.y>=0&&b.y+b.h<=height+1,`${b.name} must fit in ${width}×${height}`);}
      // Buttons are circles: diagonal bounding-box corners are outside their hit regions.
      for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];assert(Math.hypot(a.x+a.w/2-b.x-b.w/2,a.y+a.h/2-b.y-b.h/2)>(a.w+b.w)/2,`Circular touch targets overlap at ${width}: ${a.name}/${b.name}`);}
      await page.getByRole('button',{name:'Open Onyx’s wishlist',exact:true}).click();assert.equal(await page.locator('#wishlist-title').textContent(),'Onyx’s wishlist');
      await page.getByRole('button',{name:'Close wishlist',exact:true}).click();
      await page.getByRole('button',{name:'Open Jeannie’s wishlist',exact:true}).click();assert.equal(await page.locator('#wishlist-title').textContent(),'Jeannie’s wishlist');
      await page.keyboard.press('Escape');assert(await page.locator('#wishlist-panel').isHidden());
    }
    if(width===390){await page.screenshot({path:'test-results/mobile.png',fullPage:true});await page.selectOption('#family-picker','adam');await page.screenshot({path:'test-results/mobile-wishlist.png',fullPage:true});await page.getByRole('button',{name:'Close wishlist',exact:true}).click();}
  }
  const failPage=await browser.newPage();await failPage.route('**/data/site.json',route=>route.fulfill({status:500,body:'Unavailable'}));await failPage.goto(base);await failPage.waitForSelector('#load-error:not([hidden])');await failPage.close();
  assert.deepEqual(errors,[]);console.log('PASS: all 24 ornament clicks, every item link, keyboard open/close, navigation/back, legacy links, 320–1536px layouts, mobile target spacing, and data failure state.');
}catch(error){await page.screenshot({path:'test-results/failure.png',fullPage:true});throw error;}finally{await browser.close();}
