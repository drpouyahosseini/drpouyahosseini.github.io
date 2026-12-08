// One audio element for the entire in-tab visit. Page views only replace its controls.
(() => {
  const audio = document.querySelector('#player');
  const mini = document.querySelector('.mini-player');
  if (!audio || !mini) return;
  const library = [...document.querySelectorAll('.track')].map(link => ({
    url: link.href, title: link.firstElementChild.textContent.trim(),
    cover: new URL(link.dataset.cover, location.href).href, peaks: link.dataset.peaks,
    duration: (link.querySelector('small')?.textContent.trim() || '0:00').split(':').reduce((seconds, part) => seconds * 60 + (Number(part) || 0), 0)
  }));
  if (!library.length) return;
  const miniButton = mini.querySelector('button');
  const miniShuffle = document.createElement('button');
  miniShuffle.type = 'button'; miniShuffle.className = 'mini-shuffle';
  miniButton.classList.add('recording-icon');
  miniShuffle.classList.add('recording-icon');
  const miniRepeat = document.createElement('button');
  miniRepeat.type = 'button'; miniRepeat.className = 'mini-repeat recording-icon';
  mini.append(miniShuffle, miniRepeat);
  let current = 0, queue = [], shuffle = true, repeat = false, started = false, observer, view = null;
  let error = '', visible = false;
  const history = [];
  const session = navigator.mediaSession;
  const icons = {
    play: '<path fill="currentColor" d="M7 4.7a.8.8 0 0 1 1.2-.7l12 7.3a.8.8 0 0 1 0 1.4l-12 7.3a.8.8 0 0 1-1.2-.7z"/>',
    pause: '<rect x="6" y="4" width="4.5" height="16" rx="1" fill="currentColor"/><rect x="13.5" y="4" width="4.5" height="16" rx="1" fill="currentColor"/>',
    repeat: '<g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/></g>',
    shuffle: '<g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h2c5 0 8 12 13 12h3m-4-4 4 4-4 4M3 18h2c1.8 0 3.4-1.7 5-4m4-4c1.5-2.2 2.8-4 4-4h3m-4-4 4 4-4 4"/></g>'
  };
  function setIcon(button, name) {
    if (button.dataset.icon === name) return;
    button.dataset.icon = name;
    button.innerHTML = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">' + icons[name] + '</svg>';
  }
  function publishMetadata() {
    if (!session || typeof MediaMetadata === 'undefined') return;
    const song = library[current];
    const type = /\.png$/i.test(song.cover) ? 'image/png' : /\.webp$/i.test(song.cover) ? 'image/webp' : 'image/jpeg';
    try {
      session.metadata = new MediaMetadata({
        title: song.title, artist: 'Pouya Hosseini',
        artwork: [{ src: song.cover, type }]
      });
    } catch {}
  }
  function syncSessionState() {
    if (!session || !started) return;
    try { session.playbackState = audio.paused || audio.ended ? 'paused' : 'playing'; } catch {}
  }
  function syncSessionPosition() {
    if (!session || !started || typeof session.setPositionState !== 'function') return;
    const duration = audio.duration, rate = audio.playbackRate;
    try {
      if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(rate) || rate <= 0) session.setPositionState();
      else session.setPositionState({
        duration, playbackRate: rate,
        position: Math.min(duration, Math.max(0, audio.currentTime || 0))
      });
    } catch {}
  }
  function seekTo(position, fast = false) {
    if (!Number.isFinite(position) || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const time = Math.max(0, Math.min(audio.duration, position));
    if (fast && typeof audio.fastSeek === 'function') audio.fastSeek(time);
    else audio.currentTime = time;
    syncSessionPosition();
  }
  function registerMediaActions() {
    if (!session || typeof session.setActionHandler !== 'function') return;
    // Register separately because browsers support different subsets of actions.
    for (const [action, handler] of Object.entries({
      play: () => { if (audio.paused || audio.ended) play(); },
      pause: () => audio.pause(),
      stop: () => { audio.pause(); seekTo(0); },
      nexttrack: () => play(nextIndex()),
      previoustrack: previousTrack,
      seekto: details => seekTo(details.seekTime, details.fastSeek)
    })) {
      try { session.setActionHandler(action, handler); } catch {}
    }
  }
  try { shuffle = sessionStorage.getItem('recording-shuffle') !== 'off'; } catch {}
  try { repeat = sessionStorage.getItem('recording-repeat') === 'on'; } catch {}
  audio.loop = repeat;
  // Relocate once, before any playback, and never detach or change src during navigation.
  audio.removeAttribute('controls');
  audio.hidden = true;
  document.body.append(audio, mini);
  audio.id = 'persistent-recording-audio';
  // iOS uses device volume; don't display a nonfunctional software slider.
  let supportsVolume = false;
  try {
    const original = audio.volume;
    audio.volume = original === 0.5 ? 0.6 : 0.5;
    supportsVolume = audio.volume !== original;
    audio.volume = original;
  } catch {}
  function time(seconds) {
    if (!Number.isFinite(seconds)) return '0:00';
    return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
  }
  function refill() {
    queue = library.map((_, i) => i).filter(i => i !== current);
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
  }
  function nextIndex() {
    if (!shuffle) return (current + 1) % library.length;
    if (!queue.length) refill();
    return queue.shift() ?? current;
  }
  function previousTrack() {
    if (history.length) {
      const previous = history.pop();
      if (shuffle) queue = [current, ...queue.filter(i => i !== current && i !== previous)];
      play(previous, false, false);
    } else if (!shuffle) {
      play((current + library.length - 1) % library.length, false, false);
    } else {
      seekTo(0);
      if (audio.paused || audio.ended) play();
    }
  }
  function refreshShuffle() {
    for (const button of [miniShuffle, view?.shuffle]) {
      if (!button) continue;
      button.setAttribute('aria-pressed', String(shuffle));
      button.setAttribute('aria-label', 'Shuffle ' + (shuffle ? 'on' : 'off'));
      button.title = 'Shuffle ' + (shuffle ? 'on' : 'off');
      setIcon(button, 'shuffle');
    }
  }
  function toggleShuffle() {
    shuffle = !shuffle; refill();
    try { sessionStorage.setItem('recording-shuffle', shuffle ? 'on' : 'off'); } catch {}
    refreshShuffle();
  }
  function refreshRepeat() {
    for (const button of [miniRepeat, view?.repeat]) {
      if (!button) continue;
      button.setAttribute('aria-pressed', String(repeat));
      button.setAttribute('aria-label', 'Repeat current track');
      button.title = 'Repeat current track ' + (repeat ? 'on' : 'off');
      setIcon(button, 'repeat');
    }
  }
  function toggleRepeat() {
    repeat = !repeat;
    audio.loop = repeat;
    try { sessionStorage.setItem('recording-repeat', repeat ? 'on' : 'off'); } catch {}
    refreshRepeat();
  }
  function renderProgress() {
    syncSessionPosition();
    if (!view) return;
    const metadataReady = audio.readyState >= 1 && Number.isFinite(audio.duration) && audio.duration > 0;
    const duration = metadataReady ? audio.duration : library[current].duration;
    const fraction = duration ? audio.currentTime / duration : 0;
    view.seek.disabled = !metadataReady;
    view.seek.max = duration || 1;
    view.seek.value = audio.currentTime || 0;
    view.seek.setAttribute('aria-valuetext', time(audio.currentTime) + ' of ' + time(duration));
    view.time.textContent = time(audio.currentTime) + ' / ' + time(duration);
    view.bars.forEach((bar, i) => bar.classList.toggle('elapsed', i < Math.round(view.bars.length * fraction)));
  }
  function renderPlayback() {
    const playing = !audio.paused && !audio.ended;
    syncSessionState();
    const song = library[current];
    if (view) {
      view.state.textContent = playing ? 'Now playing' : started ? 'Paused' : 'Selected track';
      setIcon(view.play, playing ? 'pause' : 'play');
      view.play.title = (playing ? 'Pause ' : 'Play ') + song.title;
      view.play.setAttribute('aria-label', (playing ? 'Pause ' : 'Play ') + song.title);
      view.links.forEach(link => link.classList.toggle('playing', playing && link.href === song.url));
      view.message.textContent = error; view.message.hidden = !error;
      view.volume.value = audio.volume;
    }
    mini.hidden = !started || visible;
    document.body.classList.toggle('with-mini', !mini.hidden);
    mini.querySelector('img').src = song.cover;
    mini.querySelector('strong').textContent = song.title;
    mini.querySelector('small').textContent = error ? 'Playback unavailable' : playing ? 'Now playing' : 'Paused';
    setIcon(miniButton, playing ? 'pause' : 'play');
    miniButton.title = (playing ? 'Pause ' : 'Play ') + song.title;
    miniButton.setAttribute('aria-label', (playing ? 'Pause ' : 'Play ') + song.title);
    refreshShuffle(); refreshRepeat();
  }
  function renderTrack() {
    const song = library[current];
    audio.setAttribute('aria-label', song.title);
    if (view) {
      view.cover.src = song.cover; view.cover.alt = song.title + ' cover artwork';
      view.caption.textContent = song.title;
      if (view.note) view.note.hidden = song.title !== 'Esfahan Waltz';
      view.links.forEach(link => {
        if (link.href === song.url) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      });
      view.bars = song.peaks.split(',').map(value => {
        const bar = document.createElement('i');
        bar.style.height = Math.max(4, Number(value)) + '%'; return bar;
      });
      view.waveform.replaceChildren(...view.bars);
    }
    renderPlayback(); renderProgress();
  }
  async function play(index = current, manual = false, remember = true) {
    error = '';
    if (remember && index !== current) history.push(current);
    const changed = index !== current;
    if (manual) {
      // A new manual selection starts a fresh shuffle cycle.
      if (index !== current) { current = index; refill(); }
    } else current = index;
    if (audio.src !== library[current].url) {
      audio.src = library[current].url;
      try { session?.setPositionState?.(); } catch {}
    } else if (audio.error) audio.load();
    if (changed || !started || !session?.metadata) publishMetadata();
    renderTrack();
    try { await audio.play(); }
    catch (e) {
      if (e.name !== 'AbortError' && current === index) {
        error = 'Playback could not start. Press Play or select another recording.';
        started = true; renderPlayback();
      }
    }
  }
  function toggle() { if (audio.paused || audio.ended) play(); else audio.pause(); }
  function mount() {
    observer?.disconnect(); view = null; visible = false;
    const room = document.querySelector('#recordings');
    const native = room?.querySelector('#player');
    const previous = room?.querySelector('.recording-controls');
    if (!room) { renderPlayback(); return; }
    const controls = document.createElement('div');
    controls.className = 'recording-controls';
    controls.innerHTML = '<div class="recording-control-row"><button type="button" class="button primary recording-play recording-icon" aria-label="Play recording"></button><button type="button" class="button shuffle-toggle recording-icon" aria-label="Shuffle on" aria-pressed="true"></button><button type="button" class="button repeat-toggle recording-icon" aria-label="Repeat current track" aria-pressed="false"></button></div><input class="recording-seek" type="range" min="0" max="1" value="0" step="0.1" aria-label="Seek recording"><div class="recording-control-row"><span class="recording-time">0:00 / 0:00</span><label class="recording-volume">Volume <input type="range" min="0" max="1" step="0.05" value="1" aria-label="Volume"></label></div>';
    if (native) native.replaceWith(controls);
    else if (previous) previous.replaceWith(controls);
    else room.querySelector('#play-message').before(controls);
    view = { controls, play: controls.querySelector('.recording-play'), shuffle: controls.querySelector('.shuffle-toggle'), repeat: controls.querySelector('.repeat-toggle'),
      seek: controls.querySelector('.recording-seek'), time: controls.querySelector('.recording-time'),
      volume: controls.querySelector('.recording-volume input'), links: [...room.querySelectorAll('.track')],
      state: room.querySelector('#play-state'), cover: room.querySelector('#track-cover'),
      caption: room.querySelector('#current-track'), waveform: room.querySelector('.waveform'),
      note: room.querySelector('#esfahan-note'), message: room.querySelector('#play-message'), bars: [] };
    view.volume.closest('label').hidden = !supportsVolume;
    view.play.addEventListener('click', toggle);
    view.shuffle.addEventListener('click', toggleShuffle);
    view.repeat.addEventListener('click', toggleRepeat);
    view.seek.addEventListener('input', () => { if (Number.isFinite(audio.duration)) audio.currentTime = Number(view.seek.value); });
    view.volume.addEventListener('input', () => { audio.volume = Number(view.volume.value); });
    for (const link of view.links) link.addEventListener('click', e => {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const index = library.findIndex(song => song.url === link.href);
      if (index < 0) return;
      e.preventDefault();
      if (index === current && !audio.paused && !audio.ended) audio.pause();
      else play(index, true);
    });
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; renderPlayback(); });
      observer.observe(controls);
    }
    renderTrack();
  }
  refill();
  registerMediaActions();
  audio.addEventListener('play', () => {
    started = true; error = '';
    publishMetadata();
    renderPlayback(); syncSessionPosition();
  });
  audio.addEventListener('pause', renderPlayback);
  audio.addEventListener('ended', () => { if (audio.ended) play(repeat ? current : nextIndex()); });
  audio.addEventListener('error', () => { error = 'Playback unavailable. Select another recording or try again.'; renderPlayback(); });
  for (const name of ['timeupdate', 'durationchange', 'loadedmetadata', 'seeking', 'seeked', 'ratechange']) audio.addEventListener(name, renderProgress);
  audio.addEventListener('volumechange', renderPlayback);
  miniButton.addEventListener('click', toggle);
  miniShuffle.addEventListener('click', toggleShuffle);
  miniRepeat.addEventListener('click', toggleRepeat);
  mini.querySelector('a').href = new URL('music.html#recordings', location.href).href;
  window.portfolioRecording = { audio, mini, mount };
  mount();
})();
