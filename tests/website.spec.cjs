const { test, expect } = require('@playwright/test');
const pages = ["index.html","cv.html","research.html","publications.html","projects.html","music.html","about.html","legal.html"];
test('all pages load without page errors and fit mobile viewport', async ({page}) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  for (const width of [1440,390,320]) {
    await page.setViewportSize({width,height:900});
    for (const file of pages) {
      const response = await page.goto('/'+file);
      expect(response.status(), file).toBe(200);
      await expect(page.locator('h1')).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth+2);
      expect(overflow, file+' at '+width).toBe(false);
    }
  }
  expect(errors).toEqual([]);
});
test('publications are displayed in a clean chronological bibliography', async ({page}) => {
  await page.goto('/publications.html');
  await expect(page.locator('.publication-controls')).toHaveCount(0);
  await expect(page.locator('#bibliography .venue')).toHaveCount(38);
  await expect(page.locator('#bibliography ol.bibliography > li').first()).toBeVisible();
});
test('home navigation and recordings', async ({page}) => {
  await page.goto('/');
  await expect(page.locator('.affiliation')).toContainText('Research Scientist');
  await expect(page.locator('.affiliation')).toContainText('Max Planck Institute for Sustainable Materials');
  await expect(page.locator('.affiliation')).not.toContainText('effective');
  await expect(page.locator('.track')).toHaveCount(17);
  await expect(page.getByLabel('Playback mode')).toHaveCount(0);
  await expect(page.locator('#recording-query')).toHaveCount(0);
  await page.locator('.nav-cv').click();
  await expect(page.locator('.cv-intro h1')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#name')).toBeVisible();
});
test('projects and galleries', async ({page}) => {
  await page.goto('/projects.html');
  await expect(page.locator('a.world-atlas-open[href="https://worldmusicscalesatlas.github.io/"]')).toBeVisible();
  await expect(page.locator('.atlas-catalog-stat')).toContainText(/\d+\s+regional tuning models/);
  for(const [id,src] of [['globe','atlas-current-globe-optimized.webp'],['comparison','atlas-current-comparison-optimized.webp'],['open-span','atlas-current-open-span-optimized.webp']]){
    await page.locator('label[for="atlas-view-'+id+'"]').click();
    const img=page.locator('img[src="'+src+'"]');
    await expect(img).toBeVisible();
    await expect.poll(()=>img.evaluate(el=>el.complete&&el.naturalWidth>0)).toBe(true);
  }
  await expect(page.locator('.world-atlas-actions a[href*="comparison=mode-dorian"]')).toBeVisible();
});

test('Reverie retains the existing audio and displays its new artwork', async ({page}) => {
  for(const path of ['/','/music.html']) {
    await page.goto(path);
    const track=page.locator('#delangiz');
    await expect(track).toContainText('Reverie');
    await expect(track).toHaveAttribute('href','delangiz.mp3');
    await expect(track).toHaveAttribute('data-cover','reverie-cover.webp');
    await page.evaluate(()=>{HTMLMediaElement.prototype.play=()=>Promise.resolve();});
    await track.click();
    await expect(page.locator('#current-track')).toHaveText('Reverie');
    await expect(page.locator('#track-cover')).toHaveAttribute('src', /reverie-cover\.webp$/);
    await expect.poll(()=>page.locator('#track-cover').evaluate(el=>el.complete&&el.naturalWidth===768&&el.naturalHeight===768)).toBe(true);
    await expect(page.locator('#persistent-recording-audio')).toHaveAttribute('src', /delangiz\.mp3$/);
  }
});

test('featured performance has a responsive embedded video and one external watch button', async ({page}) => {
  await page.route('https://www.youtube-nocookie.com/**', route=>route.fulfill({contentType:'text/html',body:'<html><body>Embedded video test</body></html>'}));
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:900});
    for(const url of ['/','/music.html']){
      await page.goto(url);
      const section=page.locator('.music-feature');
      const video=section.locator('iframe.performance-video');
      await video.scrollIntoViewIfNeeded();
      await expect(video).toBeVisible();
      await expect(video).toHaveAttribute('src','https://www.youtube-nocookie.com/embed/prpls-ZqFvQ');
      await expect(section.locator('a[href="https://youtu.be/prpls-ZqFvQ"]')).toHaveCount(1);
      const b=await video.boundingBox();
      expect(Math.abs(b.width/b.height-16/9)).toBeLessThan(.03);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
    }
  }
});

test('illustrated XPS showcase preserves the research identity and CV depth', async ({page}) => {
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:900});
    for(const url of ['/','/research.html']){
      await page.goto(url);
      const section=page.locator('#xps-expertise');
      await expect(section.locator('#xps-title')).toHaveText('XPS & Surface Analysis');
      await expect(section.locator('.xps-focus > div')).toHaveCount(3);
      await expect(section.locator('.xps-summary')).toContainText('since 2016');
      const img=section.locator('.xps-art img');
      await img.scrollIntoViewIfNeeded();
      await expect(img).toBeVisible();
      await expect.poll(()=>img.evaluate(el=>el.complete&&el.naturalWidth>0&&Math.abs(el.naturalWidth/el.naturalHeight-683/566)<.015)).toBe(true);
      await expect(section.locator('figcaption')).toContainText('not experimental data');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
    }
  }
  await page.goto('/');
  await page.locator('#xps-expertise #xps-publications summary').click();
  await expect(page.locator('#xps-publications a').first()).toBeVisible();
  await page.locator('#xps-expertise a[href="research.html#xps-expertise"]').click();
  await expect(page).toHaveURL(/research\.html#xps-expertise$/);
  await expect(page.locator('#xps-publications')).toBeVisible();
  await page.locator('#xps-publications summary').click();
  await expect(page.locator('#xps-publications a').first()).toBeVisible();
  await page.locator('#xps-expertise a[href="cv.html#xps-expertise"]').click();
  await expect(page.locator('#xps-expertise')).toContainText('vacuum troubleshooting');
  await expect(page.locator('#xps-expertise')).toContainText('multiplet splitting');
  await expect(page.locator('.affiliation')).toContainText('Research Scientist');
});

test('portfolio directory, plain bibliography and standalone navigation', async ({page}) => {
  await page.goto('/');
  await expect(page.locator('.directory-grid a')).toHaveCount(4);
  await page.locator('.directory-grid a[href="publications.html"]').click();
  await expect(page.locator('.publication-controls')).toHaveCount(0);
  await expect(page.locator('#bibliography ol.bibliography > li:visible')).toHaveCount(38);
  await page.setViewportSize({width:320,height:800});
  await expect(page.locator('#standalone-menu')).toBeHidden();
  await page.locator('.standalone-toggle').click();
  await expect(page.locator('#standalone-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#standalone-menu')).toBeHidden();
});
test('simple recording list and direct track selection preserve audio assets', async ({page}) => {
  await page.goto('/music.html');
  await expect(page.locator('#recording-query')).toHaveCount(0);
  await expect(page.getByLabel('Playback mode')).toHaveCount(0);
  await expect(page.locator('.track:visible')).toHaveCount(17);
  await page.evaluate(()=>{HTMLMediaElement.prototype.play=()=>Promise.resolve();});
  await expect(page.getByRole('button',{name:'Next track',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Previous track',exact:true})).toHaveCount(0);
  await page.locator('#delangiz').click();
  await expect(page.locator('#current-track')).toHaveText('Reverie');
  await expect(page.locator('#persistent-recording-audio')).toHaveAttribute('src', /delangiz\.mp3$/);
  await page.locator('.track[href="esfahan-waltz.mp3"]').click();
  await expect(page.locator('#current-track')).toHaveText('Esfahan Waltz');
  await expect(page.locator('#persistent-recording-audio')).toHaveAttribute('src', /esfahan-waltz\.mp3$/);
});
test('structured portfolio metadata contains all 17 recordings and the registered apps', async ({page}) => {
  await page.goto('/');
  const graph=await page.locator('script[type="application/ld+json"]').evaluate(el=>JSON.parse(el.textContent)['@graph']);
  expect(graph.filter(x=>x['@type']==='MusicRecording')).toHaveLength(17);
  expect(graph.filter(x=>x['@type']==='WebApplication')).toHaveLength(4);
  for(const path of ['/cv.html','/research.html','/publications.html','/projects.html','/music.html','/about.html','/legal.html']){
    await page.goto(path);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content','summary_large_image');
    expect(await page.locator('script[type="application/ld+json"]').evaluate(el=>JSON.parse(el.textContent).url)).toBe('https://drpouyahosseini.github.io'+path);
  }
});

test('CV omits the redundant independent project link', async ({page}) => {
  await page.goto('/cv.html');
  await expect(page.getByText('Persian Music Scales Visualization', {exact:true})).toHaveCount(0);
});


test('mobile introduction omits decorative dash and redundant XPS link', async ({page}) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({width, height: 900});
    await page.goto('/');
    await expect(page.locator('#name')).toHaveText('Pouya Hosseini');
    expect(await page.locator('.hero-role').evaluate(el => getComputedStyle(el, '::before').display)).toBe('none');
    await expect(page.locator('#about a[href="research.html#xps-expertise"]')).toHaveCount(0);
    await expect(page.locator('#xps-expertise')).toBeVisible();
    await expect(page.locator('#about .links a')).toHaveCount(4);
    await page.goto('/about.html');
    await expect(page.locator('#about a[href="research.html#xps-expertise"]')).toHaveCount(0);
    await expect(page.locator('#about .links a')).toHaveCount(3);
  }
});


test('native media session and icon-only controls stay synchronized', async ({page}) => {
  await page.addInitScript(() => {
    const handlers = {};
    const session = {metadata:null, playbackState:'none', position:null,
      setActionHandler(action, handler) { handlers[action] = handler; },
      setPositionState(position) { this.position = position || null; }};
    Object.defineProperty(navigator,'mediaSession',{configurable:true,value:session});
    window.MediaMetadata = class { constructor(data) { Object.assign(this,data); } };
    window.testMediaActions = handlers;
    Object.defineProperty(HTMLMediaElement.prototype,'paused',{configurable:true,get(){return !this.testPlaying;}});
    HTMLMediaElement.prototype.play = function(){this.testPlaying=true;this.dispatchEvent(new Event('play'));return Promise.resolve();};
    HTMLMediaElement.prototype.pause = function(){this.testPlaying=false;this.dispatchEvent(new Event('pause'));};
  });
  await page.setViewportSize({width:320,height:900});
  await page.goto('/music.html');
  const controls = page.locator('.recording-controls');
  const shuffle = controls.locator('.shuffle-toggle');
  const repeat = controls.locator('.repeat-toggle');
  const miniRepeat = page.locator('.mini-repeat');
  const audio = page.locator('#persistent-recording-audio');
  await expect(repeat).toHaveAttribute('aria-pressed','false');
  await expect(repeat.locator('svg')).toHaveCount(1);
  await expect(repeat).toHaveText('');
  await repeat.click();
  await expect(repeat).toHaveAttribute('aria-pressed','true');
  await expect(miniRepeat).toHaveAttribute('aria-pressed','true');
  expect(await audio.evaluate(el=>el.loop)).toBe(true);
  const play = controls.locator('.recording-play');
  await expect(shuffle).toHaveAttribute('aria-pressed','true');
  await expect(shuffle.locator('svg')).toHaveCount(1);
  await expect(play.locator('svg')).toHaveCount(1);
  await expect(play).toHaveText('');
  await expect(shuffle).toHaveText('');
  await shuffle.click();
  await expect(shuffle).toHaveAttribute('aria-pressed','false');
  await page.locator('#delangiz').click();
  await expect(play).toHaveAttribute('data-icon','pause');
  expect(await page.evaluate(()=>navigator.mediaSession.metadata.title)).toBe('Reverie');
  expect(await page.evaluate(()=>navigator.mediaSession.metadata.artist)).toBe('Pouya Hosseini');
  expect(await page.evaluate(()=>navigator.mediaSession.metadata.artwork[0].src)).toMatch(/reverie-cover\.webp$/);
  expect(await page.evaluate(()=>navigator.mediaSession.playbackState)).toBe('playing');
  await page.evaluate(()=>window.testMediaActions.pause());
  await expect(play).toHaveAttribute('data-icon','play');
  expect(await page.evaluate(()=>navigator.mediaSession.playbackState)).toBe('paused');
  await page.evaluate(()=>window.testMediaActions.play());
  await expect(play).toHaveAttribute('data-icon','pause');
  await page.evaluate(()=>window.testMediaActions.nexttrack());
  await expect(page.locator('#current-track')).toHaveText('Beautiful Autumn');
  expect(await audio.evaluate(el=>el.loop)).toBe(true);
  await repeat.click();
  await expect(repeat).toHaveAttribute('aria-pressed','false');
  await expect(miniRepeat).toHaveAttribute('aria-pressed','false');
  expect(await audio.evaluate(el=>el.loop)).toBe(false);
  expect(await page.evaluate(()=>navigator.mediaSession.metadata.title)).toBe('Beautiful Autumn');
  await page.evaluate(()=>window.testMediaActions.previoustrack());
  await expect(page.locator('#current-track')).toHaveText('Reverie');
  await shuffle.click();
  await expect(shuffle).toHaveAttribute('aria-pressed','true');
  await page.evaluate(()=>window.testMediaActions.nexttrack());
  await expect(page.locator('#current-track')).not.toHaveText('Reverie');
  await page.evaluate(()=>window.testMediaActions.previoustrack());
  await expect(page.locator('#current-track')).toHaveText('Reverie');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
  const controlWidth=await controls.evaluate(el=>el.getBoundingClientRect().width);
  const parentWidth=await controls.evaluate(el=>el.parentElement.clientWidth-parseFloat(getComputedStyle(el.parentElement).paddingLeft)-parseFloat(getComputedStyle(el.parentElement).paddingRight));
  expect(controlWidth).toBeGreaterThan(parentWidth-3);
});

test('ElectroChem Atlas is linked from the independent portfolio and research pages',async({page})=>{for(const path of ['/','/projects.html','/research.html']){await page.goto(path);await expect(page.getByRole('link',{name:'Open ElectroChem Atlas ↗',exact:true})).toHaveAttribute('href','https://electrochematlas.github.io/');}await page.goto('/projects.html');await expect(page.locator('#electrochem-atlas .electrochem-mark')).toBeVisible();await expect.poll(()=>page.locator('#electrochem-atlas .electrochem-mark').evaluate(el=>el.complete&&el.naturalWidth>0)).toBe(true);});

test('Iranian History Atlas authentic screenshot loads and fits the portfolio',async({page})=>{
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:900});
    for(const url of ['/','/projects.html']){
      await page.goto(url);
      const figure=page.locator('#iranian-history-atlas .history-screenshot');
      const img=figure.locator('img');
      await img.scrollIntoViewIfNeeded();
      await expect(img).toBeVisible();
      await expect.poll(()=>img.evaluate(el=>el.complete&&el.naturalWidth===1440&&el.naturalHeight===920)).toBe(true);
      const box=await img.boundingBox();
      expect(Math.abs(box.width/box.height-1440/920)).toBeLessThan(.02);
      await expect(figure.locator('figcaption')).toContainText('500 BCE');
      await expect(figure.locator('a.history-screenshot-link')).toHaveAttribute('href','https://iranianhistoryatlas.github.io/');
      await expect(page.locator('#iranian-history-atlas .actions a')).toHaveAttribute('href','https://iranianhistoryatlas.github.io/');
      await expect(figure.locator('figcaption a[href$="CREDITS.md"]')).toHaveAttribute('href','https://iranianhistoryatlas.github.io/CREDITS.md');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
    }
  }
});

test('ElectroChem Atlas release screenshot and specialist links fit desktop and mobile',async({page})=>{
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:900});
    for(const url of ['/','/projects.html']){
      await page.goto(url);
      const project=page.locator('#electrochem-atlas'),figure=project.locator('.electrochem-preview'),img=figure.locator('img');
      await img.scrollIntoViewIfNeeded();
      await expect(img).toBeVisible();
      await expect.poll(()=>img.evaluate(el=>el.complete&&el.naturalWidth>0&&Math.abs(el.naturalWidth/el.naturalHeight-1440/1000)<.015)).toBe(true);
      const box=await img.boundingBox();expect(Math.abs(box.width/box.height-1440/1000)).toBeLessThan(.02);
      await expect(figure.locator('figcaption')).toContainText('v0.6');
      await expect(figure.locator('.electrochem-preview-link')).toHaveAttribute('href','https://electrochematlas.github.io/');
      for(const path of ['virtual-lab','materials','characterization','research'])await expect(figure.locator('a[href="https://electrochematlas.github.io/'+path+'/"]')).toHaveCount(1);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
    }
  }
});

test('Persian Music Scales uses a compact responsive gallery and retains all four views', async ({page}) => {
  // Measure settled geometry, not intermediate frames of the scroll-arrival animation.
  await page.emulateMedia({reducedMotion:'reduce'});
  for (const width of [1440, 800, 390, 320]) {
    await page.setViewportSize({width,height:900});
    for (const url of ['/', '/projects.html']) {
      await page.goto(url);
      const card=page.locator('#music-projects > .project-card');
      const gallery=card.locator('.scale-gallery');
      const copy=card.locator('.project-text');
      await card.scrollIntoViewIfNeeded();
      await expect(copy.getByRole('heading',{name:'Persian Music Scales'})).toBeVisible();
      const {g,c,b}=await card.evaluate(el=>{
        const rect=node=>{const {x,y,width,height}=node.getBoundingClientRect();return {x,y,width,height};};
        return {g:rect(el.querySelector('.scale-gallery')),c:rect(el.querySelector('.project-text')),b:rect(el)};
      });
      if(width>768){
        expect(g.width/b.width).toBeLessThan(.45);
        expect(Math.abs(g.y-c.y)).toBeLessThan(3);
        expect(c.x).toBeGreaterThanOrEqual(g.x+g.width-2);
        expect(g.height).toBeLessThan(500);
      }else{
        expect(c.y).toBeGreaterThanOrEqual(g.y+g.height-2);
      }
      for(const [id,src] of [['shur','shur-optimized.webp'],['bayat-tork','bayat-tork-new-optimized.webp'],['scale-notes','scale-notes-optimized.webp'],['track-analyzer','track-analyzer-new-optimized.webp']]){
        const label=gallery.locator('label[for="view-'+id+'"]');
        await label.click();
        await expect(gallery.locator('input:checked')).toHaveAttribute('id','view-'+id);
        await expect(gallery.locator('img:visible')).toHaveCount(1);
        const image=gallery.locator('img[src="'+src+'"]');
        await expect(image).toBeVisible();
        await expect.poll(()=>image.evaluate(el=>el.complete&&el.naturalWidth>0)).toBe(true);
        expect((await label.boundingBox()).height).toBeGreaterThanOrEqual(44);
      }
      await expect(copy.locator('.actions a')).toHaveCount(4);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
    }
  }
});


test('accessible portfolio navigation, metadata, skip target, and preprint deep link', async ({page,context})=>{
  await page.goto('/');
  await expect(page.locator('.recording-time')).toHaveText('0:00 / 3:17');
  await page.keyboard.press('Tab');
  await expect(page.locator('a.skip')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  await expect(page.locator('main .hero')).toHaveCount(1);
  await page.goto('/');
  await page.reload();
  const pub=page.locator('.site-nav a[href="publications.html"]');
  for(let i=0;i<20 && !(await pub.evaluate(e=>document.activeElement===e));i++) await page.keyboard.press('Tab');
  await expect(pub).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/publications\.html$/);
  await expect(page.locator('main h1')).toBeFocused();
  const metadata=()=>[...document.head.querySelectorAll('link[rel="canonical"],meta[name="description"],meta[name="robots"],meta[property^="og:"],meta[name^="twitter:"],script[type="application/ld+json"]')].map(n=>n.outerHTML).sort();
  const direct=await context.newPage();
  await direct.goto('/publications.html');
  expect(await page.evaluate(metadata)).toEqual(await direct.evaluate(metadata));
  await direct.close();
  await page.goBack();
  await expect(page.locator('#name')).toBeFocused();
  await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute('content','928');
  await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute('content','928');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/pouya-profile-seo\.jpg$/);
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', /\/pouya-profile-seo\.jpg$/);
  const profileDimensions=await page.evaluate(async()=>{
    const image=new Image();
    image.src=new URL(document.querySelector('meta[property="og:image"]').content).pathname;
    await image.decode();
    return [image.naturalWidth,image.naturalHeight];
  });
  expect(profileDimensions).toEqual([928,928]);
  const structuredPortrait=await page.evaluate(()=>{
    const graph=JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
    const portrait=graph.find(node=>node['@type']==='ImageObject' && node['@id'].endsWith('#portrait'));
    return [portrait.contentUrl,portrait.url,portrait.width,portrait.height];
  });
  const imageUrl=await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(structuredPortrait).toEqual([imageUrl,imageUrl,928,928]);
  await page.evaluate(()=>{const a=document.createElement('a');a.href='/research.html#controlling-confinement';a.id='test-preprint-link';a.textContent='Test deep link';document.querySelector('main').prepend(a);});
  await page.locator('#test-preprint-link').click();
  await expect(page.locator('#controlling-confinement')).toBeFocused();
  await expect(page.locator('#controlling-confinement')).toBeVisible();
  await expect(page.locator('#controlling-confinement')).toContainText('Preprint');
});

test('responsive image optimization preserves original media, artwork and contact',async({page,request})=>{
  // Exercise the real static fallback when the optional animation cannot load.
  await page.route(/\/living-portrait-v\d+\.js(?:\?.*)?$/,route=>route.abort());
  await page.goto('/');
  const portrait=page.locator('.hero-art .portrait > img');
  await expect(portrait).toHaveAttribute('src','pouya-portrait.webp');
  await expect(portrait).toBeVisible();
  expect(await portrait.evaluate(async image=>{await image.decode();return [image.naturalWidth,image.naturalHeight];})).toEqual([1100,1375]);
  const portraitResponse=await request.get('/pouya-portrait.webp');
  expect(portraitResponse.ok()).toBe(true);
  expect((await portraitResponse.body()).byteLength).toBeLessThan(220000);
  for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
    await page.setViewportSize(viewport);
    const box=await portrait.boundingBox();
    expect(box).not.toBeNull();
    expect(box.width).toBeGreaterThan(0);
    expect(box.x).toBeGreaterThanOrEqual(-1);
    expect(box.x+box.width).toBeLessThanOrEqual(viewport.width+1);
    expect(Math.abs(box.width/box.height-0.8)).toBeLessThan(0.03);
  }
  await page.setViewportSize({width:1280,height:900});
  const cover=await request.get('/reverie-cover.webp');
  expect(cover.ok()).toBe(true);
  expect((await cover.body()).byteLength).toBeLessThan(200000);
  const xps=await request.get('/xps-approved-artwork-optimized.webp');
  expect(xps.ok()).toBe(true);
  expect((await xps.body()).byteLength).toBeLessThan(200000);
  await expect(page.locator('.xps-art a')).toHaveAttribute('href','xps-approved-artwork.png');
  await page.goto('/about.html');
  await expect(page.locator('a[href="https://www.mpie.de/person/122577/2763397"]')).toBeVisible();
  await page.goto('/404.html');
  await expect(page.locator('h1')).toHaveText('This page is not available.');
  for(const path of ['/','/research.html','/publications.html','/about.html']) await expect(page.locator('main a[href="'+path+'"]')).toBeVisible();
});

test('living portrait assembles, reveals the musician, restores and remounts on navigation',async({page})=>{
  await page.setViewportSize({width:1280,height:900});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  const stage=page.locator('.lp-stage'), tiles=stage.locator('.lp-tile'), musician=stage.locator('.lp-musician');
  await expect(stage).toBeVisible();
  await expect(tiles).toHaveCount(225);
  await expect(page.locator('.hero-art .portrait > img')).toBeHidden();
  const displacement=()=>tiles.evaluateAll(nodes=>Math.max(...nodes.map(n=>{const m=new DOMMatrix(getComputedStyle(n).transform);return Math.hypot(m.m41,m.m42)})));
  await expect.poll(displacement).toBeGreaterThan(20);
  await expect(musician).toHaveCSS('opacity','0');
  await expect(stage).toHaveAttribute('data-phase','interactive',{timeout:8000});
  // The assembled desktop portrait now drifts gently instead of freezing.
  await expect.poll(displacement).toBeLessThan(2.5);
  const idlePosition=()=>tiles.nth(112).evaluate(n=>{const m=new DOMMatrix(getComputedStyle(n).transform);return [m.m41,m.m42]});
  const firstIdle=await idlePosition();
  await expect.poll(async()=>{const p=await idlePosition();return Math.hypot(p[0]-firstIdle[0],p[1]-firstIdle[1]);}).toBeGreaterThan(0.15);
  await expect(musician).toHaveCSS('opacity','0');
  const texture=await tiles.nth(112).getAttribute('src');
  await stage.hover();
  await expect(musician).toHaveClass(/lp-revealed/);
  await expect.poll(displacement).toBeGreaterThan(15);
  await expect(tiles.nth(112)).toHaveAttribute('src',texture);
  await page.mouse.move(1,1);
  await expect(musician).toHaveCSS('opacity','0');
  await expect.poll(displacement).toBeLessThan(2.5);
  await page.locator('.site-nav a[href="research.html"]').click();
  await expect(stage).toHaveCount(0);
  await page.goBack();
  await expect(stage).toBeVisible();
  await expect(tiles).toHaveCount(225);
  // A direct landing on a different page must also initialize the component.
  await page.goto('/research.html');
  await page.locator('.site-nav a[href="/"],.site-nav a[href="./"],.site-nav a[href="index.html"]').first().click();
  await expect(stage).toBeVisible();
  await expect(tiles).toHaveCount(225);
  expect(errors).toEqual([]);
});

test('desktop idle drift respects reduced motion and pauses outside the viewport',async({page})=>{
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/');
  const stage=page.locator('.lp-stage'), world=stage.locator('.lp-world');
  await expect(stage).toHaveAttribute('data-phase','interactive',{timeout:8000});
  await expect(world).toHaveClass(/lp-moving/);
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  await expect(world).not.toHaveClass(/lp-moving/);
  await page.evaluate(()=>window.scrollTo(0,0));
  await expect(world).toHaveClass(/lp-moving/);
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(world).not.toHaveClass(/lp-moving/);
  const displacement=await stage.locator('.lp-tile').evaluateAll(nodes=>Math.max(...nodes.map(n=>{const m=new DOMMatrix(getComputedStyle(n).transform);return Math.hypot(m.m41,m.m42)})));
  expect(displacement).toBeLessThan(0.01);
});

test('living portrait supports reduced motion and keyboard reveal on mobile',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  const stage=page.locator('.lp-stage'), musician=stage.locator('.lp-musician');
  await expect(stage).toBeVisible();
  await expect(stage).toHaveAttribute('data-phase','interactive');
  await expect(stage.locator('.lp-tile')).toHaveCount(225);
  await expect(musician).toHaveCSS('opacity','0');
  await stage.focus();
  await page.keyboard.press('Enter');
  await expect(musician).toHaveClass(/lp-revealed/);
  await page.keyboard.press('Escape');
  await expect(musician).toHaveCSS('opacity','0');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
});

test.describe('phone-only living portrait',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
  test('touch portrait reveals musician and blocks scrolling locally while the rest of the page scrolls',async({page})=>{
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('/');
    const stage=page.locator('.lp-stage'), musician=stage.locator('.lp-musician');
    await expect(stage).toBeVisible();
    await expect(stage).toHaveAttribute('data-phase','interactive',{timeout:8000});
    expect(await page.evaluate(()=>matchMedia('(hover: none) and (pointer: coarse)').matches)).toBe(true);
    await expect(stage).toHaveCSS('user-select','none');
    await expect(stage).toHaveCSS('touch-action','none');
    const figure=page.locator('.hero-art .portrait--editorial.lp-active');
    await expect(figure).toHaveCSS('touch-action','none');
    await expect(stage.locator('.lp-tile')).toHaveCount(225);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
    await stage.tap();
    await expect(musician).toHaveClass(/lp-revealed/);
    await expect(musician).not.toHaveClass(/lp-revealed/,{timeout:3000});
    await expect(musician).toHaveCSS('opacity','0');
    // Real Chromium touch input: verify the invisible margin and gesture isolation,
    // rather than merely asserting a CSS value.
    const box=await figure.boundingBox();
    const margin={x:Math.round(box.x-6),y:Math.round(box.y+box.height/2)};
    expect(await figure.evaluate((el,p)=>el.contains(document.elementFromPoint(p.x,p.y)),margin)).toBe(true);
    await page.touchscreen.tap(margin.x,margin.y);
    await expect(musician).toHaveClass(/lp-revealed/);
    await expect(musician).not.toHaveClass(/lp-revealed/,{timeout:3000});
    const cdp=await page.context().newCDPSession(page);
    const startScroll=await page.evaluate(()=>scrollY);
    async function drag(x,y,dy,checkDuring){
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      try{
        for(let i=1;i<=8;i++){
          await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+dy*i/8}]});
          await page.waitForTimeout(25);
        }
        if(checkDuring)await checkDuring();
      }finally{
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      }
    }
    await drag(Math.round(box.x+box.width/2),Math.round(box.y+box.height*.7),-80,async()=>{
      await expect(musician).toHaveClass(/lp-revealed/);
      expect(await page.evaluate(()=>scrollY)).toBe(startScroll);
    });
    await expect(musician).not.toHaveClass(/lp-revealed/,{timeout:3000});
    expect(await page.evaluate(()=>scrollY)).toBe(startScroll);
    await drag(margin.x,margin.y,-60,async()=>{
      await expect(musician).toHaveClass(/lp-revealed/);
      expect(await page.evaluate(()=>scrollY)).toBe(startScroll);
    });
    await expect(musician).not.toHaveClass(/lp-revealed/,{timeout:3000});
    // A gesture starting outside the portrait must still scroll normally.
    await drag(12,Math.round((await page.evaluate(()=>innerHeight))*.8),-150);
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(startScroll+40);
    await cdp.detach();
    expect(errors).toEqual([]);
  });
});
