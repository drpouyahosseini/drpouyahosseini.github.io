const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const origin = 'http://127.0.0.1:8000';
(async () => {
 const browser = await chromium.launch({headless:true});
 try {
  const page = await browser.newPage({viewport:{width:1280,height:850}});
  const direct = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin+'/', {waitUntil:'domcontentloaded'});
  await page.locator('.recording-time').waitFor();
  assert.match(await page.locator('.recording-time').innerText(), /^0:00 \/ 3:17$/);
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.textContent.trim()), 'Skip to content');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>document.activeElement.id), 'main');
  assert.equal(await page.locator('main .hero').count(),1);
  console.log('PASS skip link includes hero and initial track duration');
  await page.goto(origin+'/', {waitUntil:'domcontentloaded'});
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('.recording-time').waitFor();
  let tabbed=false;
  for(let i=0;i<20;i++){
    await page.keyboard.press('Tab');
    if(await page.evaluate(()=>document.activeElement.matches('.site-nav a[href="publications.html"]'))){tabbed=true;break;}
  }
  assert.ok(tabbed,'Publications must be keyboard reachable');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/publications.html');
  await page.waitForFunction(()=>document.querySelector('main h1')?.textContent==='Publications' && document.activeElement===document.querySelector('main h1'));
  const metadata=()=>[...document.head.querySelectorAll('link[rel="canonical"],meta[name="description"],meta[name="robots"],meta[property^="og:"],meta[name^="twitter:"],script[type="application/ld+json"]')].map(n=>n.outerHTML).sort();
  await direct.goto(origin+'/publications.html',{waitUntil:'domcontentloaded'});
  assert.deepEqual(await page.evaluate(metadata),await direct.evaluate(metadata));
  console.log('PASS Tab/Enter, destination focus, direct/client-side metadata equivalence');
  await page.goBack();
  await page.waitForFunction(()=>location.pathname==='/' && document.activeElement.id==='name');
  assert.equal(await page.locator('meta[property="og:image:width"]').getAttribute('content'),'940');
  assert.match(await page.locator('meta[property="og:image"]').getAttribute('content'),/profile-roomy\.webp$/);
  await page.evaluate(()=>{const a=document.createElement('a');a.href='/research.html#controlling-confinement';a.id='test-deep-link';a.textContent='Test deep link';document.querySelector('main').prepend(a);});
  await page.locator('#test-deep-link').click();
  await page.waitForFunction(()=>document.activeElement.id==='controlling-confinement');
  assert.ok(await page.locator('#controlling-confinement').evaluate(n=>n.closest('details').open));
  console.log('PASS browser Back and deep-link focus inside disclosure');
  await page.locator('.site-nav a[href="music.html"]').click();
  await page.waitForURL('**/music.html');
  await page.locator('.recording-time').waitFor();
  await page.locator('.track').filter({hasText:'Reverie'}).click();
  await page.waitForFunction(()=>document.querySelector('#track-cover')?.complete && document.querySelector('#track-cover')?.naturalWidth>0 && document.querySelector('#track-cover').src.endsWith('reverie-cover.webp'));
  await page.waitForFunction(()=>document.querySelector('#persistent-recording-audio')?.currentTime>0, {timeout:15000});
  await page.locator('.site-nav a[href="about.html"]').click();
  await page.waitForURL('**/about.html');
  await page.waitForFunction(()=>!document.querySelector('#persistent-recording-audio').paused && document.querySelector('#persistent-recording-audio').currentTime>0);
  assert.equal(await page.locator('a[href="https://www.mpie.de/person/122577/2763397"]').count(),1);
  console.log('PASS optimized cover, actual playback across pages, institutional contact');
  assert.deepEqual(errors,[]);
  const mobile = await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:2,hasTouch:true});
  await mobile.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await mobile.locator('.menu-toggle').click();
  await mobile.locator('.site-nav a[href="projects.html"]').click();
  await mobile.waitForURL('**/projects.html');
  await mobile.waitForFunction(()=>document.querySelector('main h1')?.textContent==='Projects');
  assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Mobile page overflows');
  console.log('PASS mobile menu and page navigation');
 } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exit(1);});
