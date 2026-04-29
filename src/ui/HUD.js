import { MapUI } from './MapUI.js';

/**
 * HUD — HTML/CSS overlay.
 * Elements: crosshair, compass, wind, weapon panel, track log, day clock.
 */
export class HUD {
  constructor(container, terrain) {
    this.container = container || document.getElementById('hud');
    this.terrain = terrain;
    this._trackMessages = [];
    this._build();
  }

  _build() {
    this.container.innerHTML = `
      <!-- Crosshair -->
      <svg id="hud-crosshair" width="30" height="30"
           style="position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;z-index:51;">
        <circle cx="15" cy="15" r="7" stroke="rgba(255,255,255,0.8)" stroke-width="1.5" fill="none"/>
        <circle cx="15" cy="15" r="1.5" fill="rgba(255,255,255,0.9)"/>
        <line x1="15" y1="4"  x2="15" y2="9"  stroke="rgba(255,255,255,0.8)" stroke-width="1.5"/>
        <line x1="15" y1="21" x2="15" y2="26" stroke="rgba(255,255,255,0.8)" stroke-width="1.5"/>
        <line x1="4"  y1="15" x2="9"  y2="15" stroke="rgba(255,255,255,0.8)" stroke-width="1.5"/>
        <line x1="21" y1="15" x2="26" y2="15" stroke="rgba(255,255,255,0.8)" stroke-width="1.5"/>
      </svg>

      <!-- Compass rose (bottom-right, left of weapon panel) -->
      <canvas id="hud-compass" width="88" height="88"
        style="position:fixed;bottom:22px;right:180px;width:80px;height:80px;border-radius:50%;display:block;"></canvas>

      <!-- Day/time (top-right) -->
      <div id="hud-time" style="
        position:fixed;top:16px;right:20px;
        background:rgba(0,0,0,0.45);border-radius:4px;padding:4px 10px;
        font-family:monospace;font-size:13px;color:#e8d890;">
        06:00
      </div>

      <!-- Wind indicator (top-center) -->
      <div id="hud-wind" style="
        position:fixed;top:16px;left:50%;transform:translateX(-50%);
        background:rgba(0,0,0,0.4);border-radius:4px;padding:3px 10px;
        font-family:monospace;font-size:12px;color:#c8d8e8;letter-spacing:0.06em;">
        Wind: N 5 mph
      </div>

      <!-- Weapon panel -->
      <div id="hud-weapon" style="
        position:fixed;bottom:22px;right:22px;
        background:rgba(0,0,0,0.5);border-radius:6px;padding:10px 16px;min-width:140px;
        font-family:monospace;color:#e8e0d0;">
        <div id="hud-weapon-name" style="font-size:14px;letter-spacing:0.08em;color:#c8a96e;margin-bottom:4px;">Rifle</div>
        <div id="hud-ammo" style="font-size:18px;letter-spacing:0.05em;">5 / 5</div>
        <div id="hud-reload-bar" style="
          margin-top:6px;height:3px;background:#333;border-radius:2px;overflow:hidden;display:none;">
          <div id="hud-reload-fill" style="height:100%;width:0%;background:#c8a96e;transition:width 0.1s;"></div>
        </div>
      </div>

      <!-- Track log -->
      <div id="hud-track-log" style="
        position:fixed;bottom:22px;left:22px;max-width:260px;
        font-family:monospace;font-size:12px;color:#a8c890;
        display:flex;flex-direction:column-reverse;gap:4px;pointer-events:none;">
      </div>

      <!-- Stats container (top-left) -->
      <div style="position:fixed;top:16px;left:22px;display:flex;flex-direction:column;gap:6px;">
        <!-- Money counter -->
        <div id="hud-money" style="
          background:rgba(0,0,0,0.45);border-radius:4px;padding:4px 10px;
          font-family:monospace;font-size:14px;color:#85bb65;border-left:3px solid #85bb65;">
          $0
        </div>
        <!-- Kill counter -->
        <div id="hud-kills" style="
          background:rgba(0,0,0,0.45);border-radius:4px;padding:4px 10px;
          font-family:monospace;font-size:13px;color:#e8b060;">
          0 / 0 harvested
        </div>
        <!-- Inventory counter -->
        <div id="hud-inventory" style="
          background:rgba(0,0,0,0.45);border-radius:4px;padding:4px 10px;
          font-family:monospace;font-size:12px;color:#c8d8e8;display:none;">
          Bag: 0
        </div>
      </div>

      <!-- Focus mode overlay -->
      <div id="hud-focus" style="
        position:fixed;top:90px;left:50%;transform:translateX(-50%);
        background:rgba(0,0,0,0.35);border-radius:4px;padding:3px 12px;
        font-family:monospace;font-size:11px;color:#98b880;letter-spacing:0.1em;display:none;">
        FOCUS MODE
      </div>
    `;

    // Hunter sense container (populated dynamically)
    const senseEl = document.createElement('div');
    senseEl.id = 'hud-sense';
    senseEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:52;';
    this.container.appendChild(senseEl);
    this._senseEl = senseEl;

    this._compass   = document.getElementById('hud-compass');
    this._compCtx   = this._compass.getContext('2d');
    this._windEl    = document.getElementById('hud-wind');
    this._timeEl    = document.getElementById('hud-time');
    this._weaponName = document.getElementById('hud-weapon-name');
    this._ammoEl    = document.getElementById('hud-ammo');
    this._reloadBar = document.getElementById('hud-reload-bar');
    this._reloadFill = document.getElementById('hud-reload-fill');
    this._trackLog  = document.getElementById('hud-track-log');
    this._killsEl   = document.getElementById('hud-kills');
    this._moneyEl   = document.getElementById('hud-money');
    this._inventoryEl = document.getElementById('hud-inventory');
    this._focusEl   = document.getElementById('hud-focus');

    // Map UI
    this.map = new MapUI(this.container, this.terrain);

    // Wind state
    this._windAngle = 0;   // radians
    this._windSpeed = 5;   // mph
    this._windChangeTimer = 0;
    this._kills = 0;
  }

  show() { document.getElementById('hud').classList.add('visible'); }
  hide() { document.getElementById('hud').classList.remove('visible'); }

  /**
   * Main update call — every frame.
   * @param {number} yaw    - camera yaw radians
   * @param {object} weapon - current Weapon instance
   * @param {number} dayTime - 0..1
   * @param {number} dt
   * @param {boolean} focus
   */
  update(yaw, weapon, dayTime, dt, focus = false, playerPos = null) {
    this._drawCompass(yaw);
    this._updateWind(dt);
    this._updateTime(dayTime);
    this._updateWeapon(weapon);
    this._focusEl.style.display = focus ? 'block' : 'none';

    if (this.map.visible && playerPos) {
      this.map.update(playerPos, yaw);
    }
  }

  toggleMap() {
    this.map.toggle();
  }

  _drawCompass(yaw) {
    const ctx = this._compCtx;
    const S = 88, cx = 44, cy = 44, r = 40;
    ctx.clearRect(0, 0, S, S);

    // Dark filled circle background
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,169,110,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Rotate so camera-forward direction points to top.
    // yaw=0 means looking +Z (our "North"), rotate by -yaw.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-yaw);

    // Tick marks — 16 positions
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const isCardinal = i % 4 === 0;
      const isOrdinal  = i % 2 === 0;
      const innerR = isCardinal ? r * 0.58 : isOrdinal ? r * 0.72 : r * 0.84;
      const sa = Math.sin(angle), ca = Math.cos(angle);
      ctx.beginPath();
      ctx.moveTo(sa * innerR, -ca * innerR);
      ctx.lineTo(sa * (r - 4), -ca * (r - 4));
      ctx.strokeStyle = isCardinal ? 'rgba(200,169,110,0.95)'
                      : isOrdinal  ? 'rgba(180,180,160,0.55)'
                      :              'rgba(140,140,120,0.3)';
      ctx.lineWidth = isCardinal ? 1.5 : 0.8;
      ctx.stroke();
    }

    // Cardinal + ordinal labels
    const cardinals = [
      ['N', 0, '#ff6060'],
      ['E', Math.PI / 2, '#c8a96e'],
      ['S', Math.PI, '#c8a96e'],
      ['W', -Math.PI / 2, '#c8a96e'],
    ];
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labelR = r * 0.44;
    for (const [label, angle, color] of cardinals) {
      const sa = Math.sin(angle), ca = Math.cos(angle);
      ctx.fillStyle = color;
      ctx.fillText(label, sa * labelR, -ca * labelR);
    }

    ctx.restore();

    // Fixed forward-direction marker: small white triangle at top edge, outside the rotation
    ctx.beginPath();
    ctx.moveTo(cx, cy - r + 2);
    ctx.lineTo(cx - 4, cy - r + 11);
    ctx.lineTo(cx + 4, cy - r + 11);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();
  }

  _updateWind(dt) {
    this._windChangeTimer -= dt;
    if (this._windChangeTimer <= 0) {
      this._windChangeTimer = 20 + Math.random() * 40;
      this._windAngle += (Math.random() - 0.5) * Math.PI * 0.5;
      this._windSpeed = 3 + Math.random() * 12;
    }
    const dirs = ['N','NE','E','SE','S','SW','W','NW'];
    const idx = Math.round(((this._windAngle % (Math.PI*2)) + Math.PI*2) / (Math.PI/4)) % 8;
    this._windEl.textContent = `Wind: ${dirs[idx]} ${Math.round(this._windSpeed)} mph`;
  }

  _updateTime(dayTime) {
    const totalMin = Math.floor(dayTime * 24 * 60);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    this._timeEl.textContent = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
  }

  _updateWeapon(weapon) {
    if (!weapon) return;
    this._weaponName.textContent = weapon.name;
    this._ammoEl.textContent = `${weapon.ammo} / ${weapon.maxAmmo}`;
    if (weapon.isReloading) {
      this._reloadBar.style.display = 'block';
      this._reloadFill.style.width = `${weapon.reloadProgress * 100}%`;
    } else {
      this._reloadBar.style.display = 'none';
    }
  }

  addTrackLog(msg) {
    const el = document.createElement('div');
    el.textContent = msg;
    el.style.cssText = 'background:rgba(0,0,0,0.5);padding:3px 8px;border-radius:3px;animation:fadeOut 5s forwards;';
    this._trackLog.prepend(el);
    setTimeout(() => el.remove(), 5500);

    // CSS animation (inject once)
    if (!document.getElementById('hud-style')) {
      const s = document.createElement('style');
      s.id = 'hud-style';
      s.textContent = `@keyframes fadeOut{0%{opacity:1}80%{opacity:1}100%{opacity:0}}`;
      document.head.appendChild(s);
    }
  }

  setKills(killed, total) {
    this._killsEl.textContent = `${killed} / ${total} harvested`;
  }

  setMoney(amount) {
    this._moneyEl.textContent = `$${Math.floor(amount)}`;
  }

  setInventory(count) {
    if (count > 0) {
      this._inventoryEl.style.display = 'block';
      this._inventoryEl.textContent = `Bag: ${count} animal${count > 1 ? 's' : ''}`;
    } else {
      this._inventoryEl.style.display = 'none';
    }
  }

  /**
   * Project each living animal to screen space and render name+distance labels.
   * Call every frame while Q is held.
   * @param {Animal[]} animals
   * @param {THREE.Camera} camera
   */
  updateHunterSense(animals, camera) {
    this._senseEl.innerHTML = '';
    const W = window.innerWidth, H = window.innerHeight;

    for (const animal of animals) {
      if (animal.isDead) continue;

      // Project world position (above head) to NDC
      const worldPos = animal.position.clone();
      worldPos.y += 2.0;
      worldPos.project(camera);

      if (worldPos.z > 1) continue; // behind camera

      const sx = (worldPos.x + 1) / 2 * W;
      const sy = (-worldPos.y + 1) / 2 * H;
      const onScreen = sx >= 0 && sx <= W && sy >= 0 && sy <= H;

      // Clamp to screen edge for off-screen animals
      const cx = Math.max(8, Math.min(W - 8, sx));
      const cy = Math.max(8, Math.min(H - 8, sy));

      const dx = animal.position.x - camera.position.x;
      const dz = animal.position.z - camera.position.z;
      const dist = Math.round(Math.sqrt(dx * dx + dz * dz));

      const el = document.createElement('div');
      el.style.cssText = `
        position:absolute;
        left:${cx}px;top:${cy}px;
        transform:translate(-50%,-50%);
        background:rgba(0,0,0,0.65);
        border:1px solid ${onScreen ? '#c8a96e' : '#e07030'};
        border-radius:3px;
        padding:2px 7px;
        font-family:monospace;
        font-size:11px;
        color:${onScreen ? '#e8d090' : '#e07030'};
        letter-spacing:0.05em;
        white-space:nowrap;
      `;
      el.textContent = `${animal.species} ${dist}m`;
      this._senseEl.appendChild(el);
    }
  }

  clearHunterSense() {
    if (this._senseEl) this._senseEl.innerHTML = '';
  }

  /** Return current wind direction as {x, z} unit vector. */
  get windDir() {
    return { x: Math.sin(this._windAngle), z: Math.cos(this._windAngle) };
  }

  get windAngle() { return this._windAngle; }
}
