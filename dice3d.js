(function () {
  const PIP_MAP = {
    1: [5],
    2: [3, 7],
    3: [3, 5, 7],
    4: [1, 3, 7, 9],
    5: [1, 3, 5, 7, 9],
    6: [1, 3, 4, 6, 7, 9],
  };

  // 각 눈금이 정면을 향하도록 하는 (rotateX, rotateY)
  const FACE_ROTATIONS = {
    1: { x: 0, y: 0 },
    2: { x: 0, y: -90 },
    3: { x: -90, y: 0 },
    4: { x: 90, y: 0 },
    5: { x: 0, y: 90 },
    6: { x: 0, y: 180 },
  };

  window.createDiceUnit = function createDiceUnit(labelText, showChrome = true) {
    const unit = document.createElement("div");
    unit.className = "dice-unit";

    if (showChrome) {
      const tag = document.createElement("span");
      tag.className = "dice-round-tag";
      tag.textContent = labelText || "주사위";
      unit.appendChild(tag);
    }

    const scene = document.createElement("div");
    scene.className = "dice-scene";

    const cube = document.createElement("div");
    cube.className = "dice-cube";
    cube.dataset.spinX = "-20";
    cube.dataset.spinY = "25";

    for (let f = 1; f <= 6; f++) {
      const faceEl = document.createElement("div");
      faceEl.className = `dice-face face-${f}`;
      const activeCells = PIP_MAP[f];
      for (let cell = 1; cell <= 9; cell++) {
        const slot = document.createElement("span");
        if (activeCells.includes(cell)) {
          slot.className = "pip";
        }
        faceEl.appendChild(slot);
      }
      cube.appendChild(faceEl);
    }

    scene.appendChild(cube);
    unit.appendChild(scene);

    if (showChrome) {
      const badge = document.createElement("span");
      badge.className = "dice-result-badge";
      badge.textContent = "";
      unit.appendChild(badge);
    }

    return unit;
  };

  window.rollDiceUnit = function rollDiceUnit(unit, targetFace, delayMs = 0) {
    return new Promise((resolve) => {
      const cube = unit.querySelector(".dice-cube");
      const badge = unit.querySelector(".dice-result-badge");
      unit.classList.remove("hit", "miss");
      if (badge) {
        badge.className = "dice-result-badge";
        badge.textContent = "회전 중";
      }

      setTimeout(() => {
        const prevX = parseInt(cube.dataset.spinX || "0", 10);
        const prevY = parseInt(cube.dataset.spinY || "0", 10);

        const base = FACE_ROTATIONS[targetFace];
        const extraX = (2 + Math.floor(Math.random() * 2)) * 360;
        const extraY = (2 + Math.floor(Math.random() * 2)) * 360;

        const baseRoundX = Math.ceil(prevX / 360) * 360;
        const baseRoundY = Math.ceil(prevY / 360) * 360;
        const nextX = baseRoundX + extraX + base.x;
        const nextY = baseRoundY + extraY + base.y;

        cube.dataset.spinX = String(nextX);
        cube.dataset.spinY = String(nextY);

        cube.classList.remove("rolling");
        void cube.offsetWidth;
        cube.classList.add("rolling");
        cube.style.transform = `rotateX(${nextX}deg) rotateY(${nextY}deg)`;

        setTimeout(() => {
          cube.classList.remove("rolling");
          resolve(targetFace);
        }, 1260);
      }, delayMs);
    });
  };

  window.launchConfetti = function launchConfetti(count = 38) {
    const layer = document.getElementById("confetti-layer");
    if (!layer) return;
    const colors = ["#eab308", "#22c55e", "#38bdf8", "#a855f7", "#ef4444"];
    for (let i = 0; i < count; i++) {
      const piece = document.createElement("div");
      piece.className = "confetti-piece";
      piece.style.left = `${Math.random() * 100}vw`;
      piece.style.top = `${-10 - Math.random() * 20}px`;
      piece.style.backgroundColor = colors[i % colors.length];
      piece.style.animationDelay = `${Math.random() * 0.25}s`;
      piece.style.transform = `rotate(${Math.random() * 360}deg)`;
      layer.appendChild(piece);
      setTimeout(() => piece.remove(), 2100);
    }
  };
})();
