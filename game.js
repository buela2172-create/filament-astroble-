(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const targetCanvas = document.getElementById("target-canvas");
  const tCtx = targetCanvas.getContext("2d");

  const levelDisplay = document.getElementById("level-display");
  const alignedDisplay = document.getElementById("aligned-display");
  const movesDisplay = document.getElementById("moves-display");
  const parDisplay = document.getElementById("par-display");
  const timerDisplay = document.getElementById("timer-display");
  const scoreDisplay = document.getElementById("score-display");
  const heatBar = document.getElementById("heat-bar");
  const progressBar = document.getElementById("progress-bar");
  const progressText = document.getElementById("progress-text");
  const winOverlay = document.getElementById("win-overlay");
  const winTitle = document.getElementById("win-title");
  const winSummary = document.getElementById("win-summary");
  const victoryOverlay = document.getElementById("victory-overlay");
  const victorySummary = document.getElementById("victory-summary");
  const victoryReplayBtn = document.getElementById("victory-replay-btn");
  const victoryMenuBtn = document.getElementById("victory-menu-btn");

  const menuOverlay = document.getElementById("menu-overlay");
  const instructionsOverlay = document.getElementById("instructions-overlay");
  const levelsOverlay = document.getElementById("levels-overlay");
  const pauseOverlay = document.getElementById("pause-overlay");
  const levelsGrid = document.getElementById("levels-grid");

  const startGameBtn = document.getElementById("start-game-btn");
  const levelSelectBtn = document.getElementById("level-select-btn");
  const instructionsBtn = document.getElementById("instructions-btn");
  const instructionsBackBtn = document.getElementById("instructions-back-btn");
  const levelsBackBtn = document.getElementById("levels-back-btn");
  const menuBtn = document.getElementById("menu-btn");
  const pauseBtn = document.getElementById("pause-btn");
  const resumeBtn = document.getElementById("resume-btn");
  const pauseRestartBtn = document.getElementById("pause-restart-btn");
  const pauseMenuBtn = document.getElementById("pause-menu-btn");

  const nextLevelBtn = document.getElementById("next-level-btn");
  const replayBtn = document.getElementById("replay-btn");
  const prevLevelBtn = document.getElementById("prev-level-btn");
  const resetBtn = document.getElementById("reset-btn");
  const nextNavBtn = document.getElementById("next-nav-btn");
  const soundBtn = document.getElementById("sound-btn");
  const ringControlsEl = document.getElementById("ring-controls");

  const CX = canvas.width / 2;
  const CY = canvas.height / 2;

  // 8 angular slots (45 deg each)
  const SLOTS = 8;
  const STEP_RAD = (Math.PI * 2) / SLOTS;

  // Handcrafted constellations:
  // targetRay: radial angles (in slot indices 0..7) that must be aligned from center to outer star
  // rings: { radius, startSlot, nodes: [slotOffsets] }
  // outerStars: [slotIndex] fixed glowing stars on the celestial rim
  const LEVELS = [
    {
      name: "First Light",
      par: 2,
      outerStars: [0, 4],
      rings: [
        { radius: 135, startSlot: 2, nodes: [0, 4] }
      ]
    },
    {
      name: "Twin Meridian",
      par: 3,
      outerStars: [0, 2, 4],
      rings: [
        { radius: 100, startSlot: 2, nodes: [0, 2, 4] },
        { radius: 170, startSlot: 7, nodes: [0, 2, 4] }
      ]
    },
    {
      name: "Astrolabe Cross",
      par: 5,
      outerStars: [0, 2, 4, 6],
      rings: [
        { radius: 85, startSlot: 1, nodes: [0, 2, 4, 6] },
        { radius: 145, startSlot: 3, nodes: [0, 2, 4, 6] },
        { radius: 205, startSlot: 5, nodes: [0, 2, 4, 6] }
      ]
    },
    {
      name: "The Golden Crown",
      par: 5,
      heatGain: 32,
      outerStars: [0, 2, 4, 6],
      rings: [
        { radius: 90, startSlot: 2, nodes: [0, 2, 4, 6] },
        { radius: 155, startSlot: 6, nodes: [0, 2, 4, 6] },
        { radius: 220, startSlot: 4, nodes: [0, 2, 4, 6] }
      ]
    },
    {
      name: "Celestial Nexus (Final)",
      par: 7,
      heatGain: 28,
      empInterval: 2,
      outerStars: [0, 1, 3, 4, 6],
      rings: [
        { radius: 80, startSlot: 2, nodes: [0, 1, 3, 4, 6] },
        { radius: 135, startSlot: 5, nodes: [0, 1, 3, 4, 6] },
        { radius: 190, startSlot: 7, nodes: [0, 1, 3, 4, 6] },
        { radius: 245, startSlot: 4, nodes: [0, 1, 3, 4, 6] }
      ]
    }
  ];

  // Background twinkling stars
  const bgStars = Array.from({ length: 110 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: Math.random() * 1.6 + 0.4,
    phase: Math.random() * Math.PI * 2,
    speed: Math.random() * 0.02 + 0.008
  }));

  let currentLevelIdx = 0;
  let moves = 0;
  let hoveredRingIdx = -1;
  let levelWon = false;
  let ringsState = [];
  let particles = [];
  let empLockedRingIdx = -1;
  let empUnlockAt = 0;
  let empIntervalId = null;
  let heat = 0;
  let elapsedSeconds = 0;
  let score = 0;
  let scoredStars = new Set();
  let completedLevels = new Set();

  // Web Audio API: Simple ambient background music & button SFX
  let audioCtx = null;
  let soundEnabled = true;
  let musicStarted = false;
  let musicTimer = null;

  function ensureAudio() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) audioCtx = new AudioContextClass();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    if (audioCtx && !musicStarted) {
      startBackgroundMusic();
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = "sine", volume = 0.08) {
    const ctxAudio = ensureAudio();
    if (!ctxAudio || !soundEnabled) return;
    const osc = ctxAudio.createOscillator();
    const gain = ctxAudio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctxAudio.currentTime);
    gain.gain.setValueAtTime(volume, ctxAudio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctxAudio.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctxAudio.destination);
    osc.start();
    osc.stop(ctxAudio.currentTime + duration);
  }

  function playButtonSfx() {
    playTone(540, 0.08, "triangle", 0.07);
  }

  function playWinSfx() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      setTimeout(() => playTone(f, 0.35, "sine", 0.09), i * 90);
    });
  }

  function startBackgroundMusic() {
    if (musicStarted || !audioCtx) return;
    musicStarted = true;
    const chords = [
      [220, 277.18, 329.63],
      [196, 246.94, 293.66],
      [174.61, 220, 261.63],
      [164.81, 207.65, 246.94]
    ];
    let step = 0;
    const playChord = () => {
      if (!soundEnabled || !audioCtx) return;
      const chord = chords[step % chords.length];
      chord.forEach((freq) => playTone(freq, 2.4, "sine", 0.022));
      step += 1;
    };
    playChord();
    musicTimer = setInterval(playChord, 2600);
  }

  soundBtn.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    soundBtn.textContent = soundEnabled ? "Sound: On" : "Sound: Off";
    if (soundEnabled) {
      ensureAudio();
      playButtonSfx();
    }
  });

  document.addEventListener("click", (e) => {
    if (e.target.closest("button") && e.target !== soundBtn) {
      playButtonSfx();
    }
  });

  function loadLevel(idx) {
    currentLevelIdx = (idx + LEVELS.length) % LEVELS.length;
    const lvl = LEVELS[currentLevelIdx];
    moves = 0;
    heat = 0;
    elapsedSeconds = 0;
    levelWon = false;
    scoredStars = new Set();
    clearEmpLock();
    updateHeatBar();
    updateTimerDisplay();
    winOverlay.classList.add("hidden");
    victoryOverlay.classList.add("hidden");
    pauseOverlay.classList.add("hidden");

    ringsState = lvl.rings.map((r) => ({
      radius: r.radius,
      slot: r.startSlot,
      visualAngle: r.startSlot * STEP_RAD,
      nodes: [...r.nodes]
    }));

    buildRingControls();
    drawTargetReference();
    updateHUD();
  }

  function clearEmpLock() {
    empLockedRingIdx = -1;
    empUnlockAt = 0;
    if (empIntervalId) {
      clearInterval(empIntervalId);
      empIntervalId = null;
    }
    updateRingControlStates();
  }

  function triggerEmpLock() {
    if (levelWon || ringsState.length < 2) return;
    empLockedRingIdx = Math.floor(Math.random() * ringsState.length);
    empUnlockAt = Date.now() + 4000;
    updateRingControlStates();

    if (empIntervalId) clearInterval(empIntervalId);
    empIntervalId = setInterval(() => {
      if (Date.now() >= empUnlockAt || levelWon) {
        clearEmpLock();
      } else {
        updateRingControlStates();
      }
    }, 250);
  }

  function updateRingControlStates() {
    const groups = ringControlsEl.querySelectorAll(".ring-control-group");
    const now = Date.now();
    groups.forEach((group, idx) => {
      const ring = ringsState[idx];
      if (!ring) return;
      const aligned = isRingAligned(ring);
      const locked = idx === empLockedRingIdx && now < empUnlockAt;
      group.classList.toggle("ring-aligned", aligned && !locked);
      group.classList.toggle("ring-misaligned", !aligned && !locked);
      group.classList.toggle("ring-locked", locked);

      group.querySelectorAll("button").forEach((btn) => {
        btn.disabled = locked;
      });

      let badge = group.querySelector(".emp-badge");
      if (locked) {
        const secs = Math.ceil((empUnlockAt - now) / 1000);
        if (!badge) {
          badge = document.createElement("span");
          badge.className = "emp-badge";
          group.appendChild(badge);
        }
        badge.textContent = `⚡${secs}s`;
      } else if (badge) {
        badge.remove();
      }
    });
  }

  function drawTargetReference() {
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = 38;
    const lvl = LEVELS[currentLevelIdx];

    tCtx.clearRect(0, 0, w, h);

    // Subtle reference ring
    tCtx.strokeStyle = "rgba(212, 164, 72, 0.28)";
    tCtx.lineWidth = 1;
    tCtx.beginPath();
    tCtx.arc(cx, cy, r, 0, Math.PI * 2);
    tCtx.stroke();

    // Target constellation lines
    tCtx.strokeStyle = "rgba(142, 246, 255, 0.65)";
    tCtx.lineWidth = 1.5;
    tCtx.beginPath();
    lvl.outerStars.forEach((slot, i) => {
      const a = slot * STEP_RAD - Math.PI / 2;
      const sx = cx + Math.cos(a) * r;
      const sy = cy + Math.sin(a) * r;
      if (i === 0) tCtx.moveTo(sx, sy);
      else tCtx.lineTo(sx, sy);
    });
    tCtx.closePath();
    tCtx.stroke();

    // Target star dots
    lvl.outerStars.forEach((slot) => {
      const a = slot * STEP_RAD - Math.PI / 2;
      const sx = cx + Math.cos(a) * r;
      const sy = cy + Math.sin(a) * r;
      tCtx.fillStyle = "#ffd97d";
      tCtx.beginPath();
      tCtx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      tCtx.fill();
    });

    // Center dot
    tCtx.fillStyle = "#fff7dc";
    tCtx.beginPath();
    tCtx.arc(cx, cy, 3, 0, Math.PI * 2);
    tCtx.fill();
  }

  function buildRingControls() {
    ringControlsEl.innerHTML = "";
    ringsState.forEach((_, idx) => {
      const group = document.createElement("div");
      group.className = "ring-control-group";

      const label = document.createElement("span");
      label.className = "ring-control-label";
      label.textContent = `Ring ${idx + 1}`;

      const ccwBtn = document.createElement("button");
      ccwBtn.className = "btn btn-secondary btn-arrow";
      ccwBtn.textContent = "◀";
      ccwBtn.title = `Rotate Ring ${idx + 1} counter-clockwise`;
      ccwBtn.addEventListener("click", () => rotateRing(idx, -1));

      const cwBtn = document.createElement("button");
      cwBtn.className = "btn btn-secondary btn-arrow";
      cwBtn.textContent = "▶";
      cwBtn.title = `Rotate Ring ${idx + 1} clockwise`;
      cwBtn.addEventListener("click", () => rotateRing(idx, 1));

      group.append(label, ccwBtn, cwBtn);
      ringControlsEl.appendChild(group);
    });
    updateRingControlStates();
  }

  function formatTime(secs) {
    const m = String(Math.floor(secs / 60)).padStart(2, "0");
    const s = String(secs % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function updateTimerDisplay() {
    timerDisplay.textContent = formatTime(elapsedSeconds);
  }

  setInterval(() => {
    const isMenuOpen = !menuOverlay.classList.contains("hidden") ||
      !instructionsOverlay.classList.contains("hidden") ||
      !levelsOverlay.classList.contains("hidden") ||
      !pauseOverlay.classList.contains("hidden");
    if (!levelWon && !isMenuOpen) {
      elapsedSeconds += 1;
      updateTimerDisplay();
    }
  }, 1000);

  function updateProgressBar() {
    const done = completedLevels.size;
    const total = LEVELS.length;
    const pct = Math.round((done / total) * 100);
    progressBar.style.width = `${pct}%`;
    progressText.textContent = `${done} / ${total} Completed (${pct}%)`;
  }

  function updateHUD() {
    const lvl = LEVELS[currentLevelIdx];
    const alignedCount = lvl.outerStars.filter((s) => isRayAligned(s)).length;
    levelDisplay.textContent = `${currentLevelIdx + 1} / ${LEVELS.length}`;
    alignedDisplay.textContent = `${alignedCount} / ${lvl.outerStars.length}`;
    movesDisplay.textContent = String(moves);
    parDisplay.textContent = String(lvl.par);
    scoreDisplay.textContent = String(score);
  }

  function modSlots(n) {
    return ((n % SLOTS) + SLOTS) % SLOTS;
  }

  function isRingAligned(ring) {
    const lvl = LEVELS[currentLevelIdx];
    return lvl.outerStars.every((starSlot) =>
      ring.nodes.some((offset) => modSlots(ring.slot + offset) === starSlot)
    );
  }

  function isRayAligned(starSlot) {
    return ringsState.every((ring) =>
      ring.nodes.some((offset) => modSlots(ring.slot + offset) === starSlot)
    );
  }

  function checkWin() {
    const lvl = LEVELS[currentLevelIdx];

    // Award points for newly aligned stars
    lvl.outerStars.forEach((starSlot) => {
      if (isRayAligned(starSlot) && !scoredStars.has(starSlot)) {
        scoredStars.add(starSlot);
        score += 50;
      }
    });
    scoreDisplay.textContent = String(score);

    const allAligned = lvl.outerStars.every((starSlot) => isRayAligned(starSlot));
    if (allAligned && !levelWon) {
      levelWon = true;
      completedLevels.add(currentLevelIdx);
      updateProgressBar();
      const parBonus = Math.max(0, (lvl.par - moves) * 50);
      const completionBonus = 200 + parBonus;
      score += completionBonus;
      scoreDisplay.textContent = String(score);

      spawnCelebration();
      playWinSfx();
      if (currentLevelIdx === LEVELS.length - 1) {
        victorySummary.textContent = `You aligned all 5 constellations! Final Score: ${score} pts (${moves} moves, ${formatTime(elapsedSeconds)}).`;
        setTimeout(() => {
          victoryOverlay.classList.remove("hidden");
        }, 450);
      } else {
        winTitle.textContent = `Success! ${lvl.name}`;
        winSummary.textContent = `Matched in ${moves} moves (${formatTime(elapsedSeconds)}) · +${completionBonus} pts · Total: ${score}`;
        setTimeout(() => {
          winOverlay.classList.remove("hidden");
        }, 450);
      }
    }
  }

  function spawnCelebration() {
    const lvl = LEVELS[currentLevelIdx];
    lvl.outerStars.forEach((slot) => {
      const angle = slot * STEP_RAD - Math.PI / 2;
      const sx = CX + Math.cos(angle) * 275;
      const sy = CY + Math.sin(angle) * 275;
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = Math.random() * 2.5 + 0.8;
        particles.push({
          x: sx,
          y: sy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 1,
          color: Math.random() > 0.4 ? "#ffd97d" : "#8ef6ff"
        });
      }
    });
  }

  function updateHeatBar() {
    heatBar.style.width = `${Math.min(100, Math.max(0, heat))}%`;
  }

  setInterval(() => {
    if (heat > 0) {
      heat = Math.max(0, heat - 2);
      updateHeatBar();
    }
  }, 150);

  function rotateRing(ringIdx, dir) {
    if (levelWon || ringIdx < 0 || ringIdx >= ringsState.length) return;
    if (ringIdx === empLockedRingIdx && Date.now() < empUnlockAt) return;
    ringsState[ringIdx].slot = modSlots(ringsState[ringIdx].slot + dir);
    playButtonSfx();
    moves += 1;
    const heatStep = LEVELS[currentLevelIdx].heatGain || 18;
    heat = Math.min(100, heat + heatStep);
    updateHeatBar();
    updateHUD();
    updateRingControlStates();
    checkWin();
    const empFreq = LEVELS[currentLevelIdx].empInterval || 3;
    if (!levelWon && currentLevelIdx >= 2 && moves % empFreq === 0) {
      triggerEmpLock();
    }
  }

  function getRingAtPoint(x, y) {
    const dx = x - CX;
    const dy = y - CY;
    const dist = Math.hypot(dx, dy);
    let bestIdx = -1;
    let bestDiff = 26; // hit tolerance in px

    ringsState.forEach((ring, idx) => {
      const diff = Math.abs(dist - ring.radius);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }

  function canvasCoords(evt) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (evt.clientX - rect.left) * scaleX,
      y: (evt.clientY - rect.top) * scaleY
    };
  }

  canvas.addEventListener("mousemove", (evt) => {
    const { x, y } = canvasCoords(evt);
    hoveredRingIdx = getRingAtPoint(x, y);
  });

  canvas.addEventListener("mouseleave", () => {
    hoveredRingIdx = -1;
  });

  canvas.addEventListener("click", (evt) => {
    const { x, y } = canvasCoords(evt);
    const idx = getRingAtPoint(x, y);
    if (idx !== -1) {
      rotateRing(idx, evt.shiftKey ? -1 : 1);
    }
  });

  canvas.addEventListener("contextmenu", (evt) => {
    evt.preventDefault();
    const { x, y } = canvasCoords(evt);
    const idx = getRingAtPoint(x, y);
    if (idx !== -1) {
      rotateRing(idx, -1);
    }
  });

  nextLevelBtn.addEventListener("click", () => loadLevel(currentLevelIdx + 1));
  replayBtn.addEventListener("click", () => loadLevel(currentLevelIdx));
  prevLevelBtn.addEventListener("click", () => loadLevel(currentLevelIdx - 1));
  resetBtn.addEventListener("click", () => loadLevel(currentLevelIdx));
  nextNavBtn.addEventListener("click", () => loadLevel(currentLevelIdx + 1));
  victoryReplayBtn.addEventListener("click", () => {
    score = 0;
    completedLevels.clear();
    updateProgressBar();
    loadLevel(0);
    showOverlay(null);
  });
  victoryMenuBtn.addEventListener("click", () => {
    score = 0;
    completedLevels.clear();
    updateProgressBar();
    victoryOverlay.classList.add("hidden");
    showOverlay(menuOverlay);
  });

  function showOverlay(target) {
    [menuOverlay, instructionsOverlay, levelsOverlay, pauseOverlay].forEach((el) => {
      el.classList.toggle("hidden", el !== target);
    });
  }

  function buildLevelGrid() {
    levelsGrid.innerHTML = "";
    LEVELS.forEach((lvl, idx) => {
      const tile = document.createElement("button");
      tile.className = "level-tile";
      tile.innerHTML = `
        <div class="tile-num">Constellation ${idx + 1}</div>
        <div class="tile-name">${lvl.name}</div>
        <div class="tile-par">Par ${lvl.par} moves · ${lvl.rings.length} rings</div>
      `;
      tile.addEventListener("click", () => {
        loadLevel(idx);
        showOverlay(null);
      });
      levelsGrid.appendChild(tile);
    });
  }

  startGameBtn.addEventListener("click", () => {
    loadLevel(0);
    showOverlay(null);
  });

  instructionsBtn.addEventListener("click", () => showOverlay(instructionsOverlay));
  instructionsBackBtn.addEventListener("click", () => showOverlay(menuOverlay));
  levelSelectBtn.addEventListener("click", () => {
    buildLevelGrid();
    showOverlay(levelsOverlay);
  });
  levelsBackBtn.addEventListener("click", () => showOverlay(menuOverlay));
  menuBtn.addEventListener("click", () => showOverlay(menuOverlay));
  pauseBtn.addEventListener("click", () => {
    if (!levelWon && menuOverlay.classList.contains("hidden")) {
      showOverlay(pauseOverlay);
    }
  });
  resumeBtn.addEventListener("click", () => showOverlay(null));
  pauseRestartBtn.addEventListener("click", () => {
    loadLevel(currentLevelIdx);
    showOverlay(null);
  });
  pauseMenuBtn.addEventListener("click", () => showOverlay(menuOverlay));

  function drawStar(x, y, radius, glowColor, coreColor, pulse = 1) {
    ctx.save();
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius * 2.8 * pulse);
    grad.addColorStop(0, coreColor);
    grad.addColorStop(0.35, glowColor);
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius * 2.8 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // 4-point starflare
    ctx.fillStyle = coreColor;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? radius * 1.45 : radius * 0.42;
      const a = (i * Math.PI) / 4;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function render(time) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 1. Twinkling background stars
    bgStars.forEach((s) => {
      s.phase += s.speed;
      const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(s.phase));
      ctx.fillStyle = `rgba(210, 228, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    });

    const lvl = LEVELS[currentLevelIdx];

    // 2. Outer celestial astrolabe bezel
    ctx.save();
    ctx.strokeStyle = "rgba(255, 217, 125, 0.28)";
    ctx.shadowColor = "rgba(255, 217, 125, 0.35)";
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(CX, CY, 275, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Cardinal astrolabe ticks
    for (let c = 0; c < 8; c++) {
      const ca = c * STEP_RAD - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(CX + Math.cos(ca) * 267, CY + Math.sin(ca) * 267);
      ctx.lineTo(CX + Math.cos(ca) * 283, CY + Math.sin(ca) * 283);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Target star pattern & filaments for aligned rays
    if (lvl.outerStars.length >= 2) {
      ctx.save();
      ctx.strokeStyle = levelWon ? "rgba(142, 246, 255, 0.75)" : "rgba(255, 217, 125, 0.14)";
      ctx.lineWidth = levelWon ? 2.2 : 1.2;
      if (!levelWon) ctx.setLineDash([5, 6]);
      if (levelWon) {
        ctx.shadowColor = "#8ef6ff";
        ctx.shadowBlur = 14;
      }
      ctx.beginPath();
      lvl.outerStars.forEach((slot, i) => {
        const angle = slot * STEP_RAD - Math.PI / 2;
        const ox = CX + Math.cos(angle) * 275;
        const oy = CY + Math.sin(angle) * 275;
        if (i === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
      });
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    lvl.outerStars.forEach((slot) => {
      const aligned = isRayAligned(slot);
      const angle = slot * STEP_RAD - Math.PI / 2;
      const ox = CX + Math.cos(angle) * 275;
      const oy = CY + Math.sin(angle) * 275;

      if (aligned) {
        ctx.save();
        ctx.strokeStyle = "#8ef6ff";
        ctx.shadowColor = "#8ef6ff";
        ctx.shadowBlur = 16;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(CX, CY);
        ctx.lineTo(ox, oy);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.strokeStyle = "rgba(142, 246, 255, 0.08)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(CX, CY);
        ctx.lineTo(ox, oy);
        ctx.stroke();
        ctx.restore();
      }
    });

    // 4. Golden astrolabe rings
    const isMenuVisible = !menuOverlay.classList.contains("hidden");
    ringsState.forEach((ring, idx) => {
      if (isMenuVisible) {
        // Gentle ambient rotation on the main menu
        const dir = idx % 2 === 0 ? 1 : -1;
        ring.visualAngle += dir * (0.0025 + idx * 0.0012);
      } else {
        const targetAngle = ring.slot * STEP_RAD;
        // Smooth angular interpolation
        let diff = targetAngle - ring.visualAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        ring.visualAngle += diff * 0.2;
      }

      const isHovered = idx === hoveredRingIdx && !levelWon;
      const ringAligned = isRingAligned(ring);
      const isEmpLocked = idx === empLockedRingIdx && Date.now() < empUnlockAt;

      ctx.save();
      ctx.translate(CX, CY);
      ctx.rotate(ring.visualAngle);

      // Ring body (EMP-locked purple, hovered gold, misaligned coral, or default gold)
      if (isEmpLocked) {
        ctx.strokeStyle = "#b388ff";
        ctx.shadowColor = "rgba(179, 136, 255, 0.7)";
      } else if (isHovered) {
        ctx.strokeStyle = "#ffd97d";
        ctx.shadowColor = "rgba(255, 217, 125, 0.65)";
      } else if (!isMenuVisible && !ringAligned) {
        ctx.strokeStyle = "#d97b54";
        ctx.shadowColor = "rgba(255, 107, 107, 0.35)";
      } else {
        ctx.strokeStyle = "#c79438";
        ctx.shadowColor = "rgba(212, 164, 72, 0.25)";
      }
      ctx.lineWidth = isHovered ? 5 : 3.5;
      ctx.shadowBlur = isHovered ? 14 : 6;
      ctx.beginPath();
      ctx.arc(0, 0, ring.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Engraved degree ticks
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255, 217, 125, 0.35)";
      ctx.lineWidth = 1;
      for (let t = 0; t < 24; t++) {
        const a = (t * Math.PI * 2) / 24;
        const inner = ring.radius - (t % 3 === 0 ? 7 : 4);
        const outer = ring.radius + (t % 3 === 0 ? 7 : 4);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
        ctx.stroke();
      }

      // Prism nodes on the ring
      ring.nodes.forEach((offset) => {
        const a = offset * STEP_RAD - Math.PI / 2;
        const nx = Math.cos(a) * ring.radius;
        const ny = Math.sin(a) * ring.radius;
        ctx.fillStyle = "#ffd97d";
        ctx.beginPath();
        ctx.arc(nx, ny, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#1a1306";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });

      ctx.restore();
    });

    // 5. Outer glowing stars
    const pulse = 1 + 0.08 * Math.sin(time * 0.004);
    lvl.outerStars.forEach((slot) => {
      const aligned = isRayAligned(slot);
      const angle = slot * STEP_RAD - Math.PI / 2;
      const sx = CX + Math.cos(angle) * 275;
      const sy = CY + Math.sin(angle) * 275;
      drawStar(
        sx,
        sy,
        aligned ? 11 : 8,
        aligned ? "rgba(142, 246, 255, 0.75)" : "rgba(255, 217, 125, 0.45)",
        aligned ? "#ffffff" : "#ffd97d",
        pulse
      );
    });

    // 6. Central astrolabe sun/core star with rotating corona
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(time * 0.0005);
    ctx.strokeStyle = "rgba(255, 217, 125, 0.4)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 22 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    drawStar(CX, CY, 15, "rgba(255, 217, 125, 0.85)", "#fff9e6", pulse);

    // 7. Celebration particles
    particles = particles.filter((p) => p.life > 0.02);
    particles.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.life *= 0.94;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.life;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    });

    requestAnimationFrame(render);
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "r" || e.key === "R") {
      if (menuOverlay.classList.contains("hidden")) {
        loadLevel(currentLevelIdx);
      }
    } else if (e.key === "Escape") {
      const isMenuHidden = menuOverlay.classList.contains("hidden");
      showOverlay(isMenuHidden ? menuOverlay : null);
    }
  });

  loadLevel(1);
  requestAnimationFrame(render);
})();
