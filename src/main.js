import { OpenMountain } from './maps/OpenMountain.js';
import { MixedBoreal  } from './maps/MixedBoreal.js';
import { Game          } from './game/Game.js';

const MAPS = {
  mountain: OpenMountain,
  boreal:   MixedBoreal,
};

let currentGame = null;
let selectedMap    = 'mountain';
let selectedWeapon = 'rifle';

// ── Map card selection ──────────────────────────────────────────────
document.querySelectorAll('.map-card').forEach(card => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.map-card').forEach(c => c.classList.remove('selected'));
    card.classList.add('selected');
    selectedMap = card.dataset.map;
  });
});

// ── Weapon selection ────────────────────────────────────────────────
document.querySelectorAll('.weapon-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.weapon-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    selectedWeapon = btn.dataset.weapon;
  });
});

// ── Start game ──────────────────────────────────────────────────────
document.getElementById('start-btn').addEventListener('click', () => {
  if (currentGame) {
    currentGame.dispose();
    currentGame = null;
  }

  const mapConfig = MAPS[selectedMap];
  document.getElementById('menu').style.display = 'none';

  // Small delay so UI hides before heavy init
  setTimeout(() => {
    currentGame = new Game(mapConfig, selectedWeapon);
    currentGame.start();

    // Pointer lock to start
    const canvas = document.querySelector('canvas');
    if (canvas) {
      canvas.addEventListener('click', () => {
        currentGame?.player?.lock();
      }, { once: false });
    }
  }, 50);
});
