// Entry point: keyboard and mouse in, one turn at a time; the map and
// panel re-render after every action. ?seed=NAME starts a named pass,
// ?shot=cover|encounter|return|end stages a screenshot scene.
import { newRun, playerAct } from './engine.js';
import { renderMap, renderPanel, renderOverlay } from './render.js';
import { buildShot } from './shots.js';
import { randomSeedText } from './rng.js';

const params = new URLSearchParams(location.search);
const mapEl = document.getElementById('map');
const panelEl = document.getElementById('panel');
const overlayEl = document.getElementById('overlay');

let state = params.get('shot')
  ? buildShot(params.get('shot'), params.get('seed') || 'PASS-4812')
  : newRun(params.get('seed') || randomSeedText());

function draw() {
  mapEl.innerHTML = renderMap(state);
  panelEl.innerHTML = renderPanel(state);
  overlayEl.innerHTML = renderOverlay(state);
  window.__shotReady = true;
}

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up', KeyK: 'up',
  ArrowDown: 'down', KeyS: 'down', KeyJ: 'down',
  ArrowLeft: 'left', KeyA: 'left', KeyH: 'left',
  ArrowRight: 'right', KeyD: 'right', KeyL: 'right',
  KeyY: 'upLeft', KeyU: 'upRight', KeyB: 'downLeft', KeyN: 'downRight',
};

document.addEventListener('keydown', (event) => {
  const code = event.code;
  if (code === 'Enter') {
    if (state.phase === 'title') state.phase = 'playing';
    else if (state.phase === 'dead' || state.phase === 'won') {
      const seed = state.seed;
      state = newRun(seed);
      state.phase = 'playing';
    }
    draw();
    return;
  }
  if (code === 'KeyN' && event.shiftKey) {
    state = newRun(randomSeedText());
    draw();
    return;
  }
  if (state.phase !== 'playing') return;
  let action = null;
  if (KEYMAP[code] && !(code === 'KeyB' && !event.shiftKey) && code !== 'KeyN') action = KEYMAP[code];
  else if (code === 'KeyQ') action = 'dodge';
  else if (code === 'KeyE') action = 'brace';
  else if (code === 'KeyF') action = 'throw';
  else if (code === 'KeyB') action = 'bell';
  else if (code === 'Digit1') action = 'eat';
  else if (code === 'KeyX') action = 'drop';
  else if (code === 'Period') action = 'wait';
  else if (code === 'KeyV') action = 'shove';
  if (action) {
    event.preventDefault();
    playerAct(state, action);
    draw();
  }
});

// Mouse: click a neighbouring tile to step or strike toward it; click
// yourself to wait. Buttons under the map mirror the special actions.
mapEl.addEventListener('click', (event) => {
  if (state.phase !== 'playing') return;
  const rect = mapEl.getBoundingClientRect();
  const cellW = rect.width / 54, cellH = rect.height / 25;
  const x = Math.floor((event.clientX - rect.left) / cellW);
  const y = Math.floor((event.clientY - rect.top) / cellH);
  const dx = Math.sign(x - state.player.x), dy = Math.sign(y - state.player.y);
  const names = {
    '0,-1': 'up', '0,1': 'down', '-1,0': 'left', '1,0': 'right',
    '-1,-1': 'upLeft', '1,-1': 'upRight', '-1,1': 'downLeft', '1,1': 'downRight',
  };
  const action = names[dx + ',' + dy] || 'wait';
  playerAct(state, action);
  draw();
});

for (const btn of document.querySelectorAll('[data-action]')) {
  btn.addEventListener('click', () => {
    if (state.phase === 'title') state.phase = 'playing';
    playerAct(state, btn.dataset.action);
    draw();
  });
}

draw();
