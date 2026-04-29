import { OpenMountain } from './maps/OpenMountain.js';
import { MixedBoreal  } from './maps/MixedBoreal.js';
import { MarshyRiver  } from './maps/MarshyRiver.js';
import { WinterHighlands } from './maps/WinterHighlands.js';
import { Desert         } from './maps/Desert.js';
import { Game          } from './game/Game.js';

const MAPS = {
  mountain: OpenMountain,
  boreal:   MixedBoreal,
  marshy:   MarshyRiver,
  winter:   WinterHighlands,
  desert:   Desert,
};

let currentGame = null;
let selectedMap    = 'mountain';
let selectedWeapon = 'rifle';

// ── Map card selection ──────────────────────────────────────────────
function updateMapSelection() {
  document.querySelectorAll('.map-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.map-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedMap = card.dataset.map;
    });
  });
}
updateMapSelection();

// Re-run whenever DOM might change (though here it's static)
// document.addEventListener('DOMContentLoaded', updateMapSelection);

// ── Weapon selection ────────────────────────────────────────────────
document.querySelectorAll('.weapon-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.weapon-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    selectedWeapon = btn.dataset.weapon;
  });
});

// ── Settings ────────────────────────────────────────────────────────
const settingsOverlay = document.getElementById('settings-overlay');
const sensSlider      = document.getElementById('sens-slider');
const sensValue       = document.getElementById('sens-value');

function showSettings(fromMenuId) {
  settingsOverlay.style.display = 'flex';
  settingsOverlay.dataset.parent = fromMenuId;
  document.getElementById(fromMenuId).style.display = 'none';
}

function hideSettings() {
  const parentId = settingsOverlay.dataset.parent;
  settingsOverlay.style.display = 'none';
  if (parentId) {
    document.getElementById(parentId).style.display = 'flex';
  }
}

document.getElementById('main-settings-btn').addEventListener('click', () => showSettings('menu'));
document.getElementById('pause-settings-btn').addEventListener('click', () => showSettings('pause-overlay'));
document.getElementById('settings-back-btn').addEventListener('click', hideSettings);

sensSlider.addEventListener('input', () => {
  const val = parseFloat(sensSlider.value).toFixed(1);
  sensValue.textContent = val;
  if (currentGame && currentGame.player) {
    currentGame.player.sensitivity = parseFloat(val);
  }
});

// ── Start game ──────────────────────────────────────────────────────
document.getElementById('start-btn').addEventListener('click', () => {
  if (currentGame) {
    currentGame.dispose();
    currentGame = null;
  }

  const mapConfig = MAPS[selectedMap];
  const sensitivity = parseFloat(sensSlider.value || '1.0');
  
  // Initialize game first (synchronous)
  currentGame = new Game(mapConfig, selectedWeapon, sensitivity);
  currentGame.start();

  // Hide menu to reveal the canvas
  document.getElementById('menu').style.display = 'none';

  // Request pointer lock immediately within the user gesture.
  // Using a synchronous call here is crucial for Firefox, as it
  // strictly enforces that the Pointer Lock API be triggered directly
  // from a user-initiated event.
  if (currentGame.player) {
    currentGame.player.lock();
  }
});
