(function () {
  const TOTAL_ROUNDS = 12;
  const EXP1_ROUND_ALLOWANCE = 5000;
  const EXP2_START_BALANCE = 60000;
  const WIN_MULTIPLIER = 2.5; // 순수익 2.5배 (원금 포함 3.5배)

  const state = {
    experiment: null, // 'exp1' | 'exp2'
    exp1Mode: null,   // 'immediate' | 'bundled'
    round: 1,         // 1..12
    balance: 0,
    totalWon: 0,
    totalLost: 0,
    selectedFaces: [],
    betAmount: 0,
    betPercent: null, // exp2에서 % 버튼 선택 시 비율 유지용
    isRolling: false,
    roundFinished: false,
    isBankrupt: false,
    history: [],      // { round, faces, bet, rolled, hit, profit, balanceAfter, maxBudget }
    diceUnits: [],
  };

  // DOM 요소
  const screens = {
    home: document.getElementById("screen-home"),
    exp1Mode: document.getElementById("screen-exp1-mode"),
    game: document.getElementById("screen-game"),
    result: document.getElementById("screen-result"),
    sim: document.getElementById("screen-sim"),
  };

  const btnHomeNav = document.getElementById("btn-home-nav");
  const btnFullscreenToggle = document.getElementById("btn-fullscreen-toggle");
  const homeFloatingDice = document.getElementById("home-floating-dice");

  // 모달 요소
  const helpModal = document.getElementById("help-modal");
  const modalBadge = document.getElementById("modal-badge");
  const modalTitle = document.getElementById("modal-title");
  const modalBody = document.getElementById("modal-body");
  const modalTabs = document.querySelectorAll(".modal-tab");
  let activeModalExp = "exp1";
  let activeModalLevel = "kid";

  // 게임 HUD & 컨트롤 요소
  const hudRound = document.getElementById("hud-round");
  const hudModeLabel = document.getElementById("hud-mode-label");
  const hudBalanceLabel = document.getElementById("hud-balance-label");
  const hudBalance = document.getElementById("hud-balance");
  const hudTotalWon = document.getElementById("hud-total-won");
  const hudTotalLost = document.getElementById("hud-total-lost");
  const hudNetBet = document.getElementById("hud-net-bet");

  const stageCard = document.getElementById("stage-card");
  const diceArena = document.getElementById("dice-arena");
  const outcomeBanner = document.getElementById("outcome-banner");

  const faceButtons = document.querySelectorAll(".face-btn");
  const betTitle = document.getElementById("bet-title");
  const betAmountDisplay = document.getElementById("bet-amount-display");
  const betSlider = document.getElementById("bet-slider");
  const betNumber = document.getElementById("bet-number");
  const quickBetRow = document.getElementById("quick-bet-row");
  const betPreviewRow = document.getElementById("bet-preview-row");
  const btnRoll = document.getElementById("btn-roll");
  const btnNextRound = document.getElementById("btn-next-round");

  function formatWon(num) {
    const rounded = Math.round(num);
    return `${rounded.toLocaleString("ko-KR")}코인`;
  }

  function formatSignedWon(num) {
    const rounded = Math.round(num);
    if (rounded > 0) return `+${rounded.toLocaleString("ko-KR")}코인`;
    if (rounded < 0) return `-${Math.abs(rounded).toLocaleString("ko-KR")}코인`;
    return "0코인";
  }

  function showScreen(name) {
    Object.values(screens).forEach((s) => s.classList.remove("active"));
    screens[name].classList.add("active");
    if (name === "home") {
      btnHomeNav.classList.add("hidden");
    } else {
      btnHomeNav.classList.remove("hidden");
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function isTabletDevice() {
    const hasTouch =
      (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
      navigator.maxTouchPoints > 0;
    const minSide = Math.min(window.screen.width, window.screen.height);
    return hasTouch && minSide >= 600;
  }

  function enterTabletFullscreen() {
    if (!isTabletDevice()) return;
    if (document.fullscreenElement || document.webkitFullscreenElement) return;
    const el = document.documentElement;
    try {
      if (el.requestFullscreen) {
        const res = el.requestFullscreen();
        if (res && typeof res.catch === "function") res.catch(() => {});
      } else if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      }
    } catch (_) {
      // 일부 브라우저 정책상 미지원 시 무시
    }
  }

  function isFullscreenActive() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function updateFullscreenIcon() {
    if (!btnFullscreenToggle) return;
    const isFs = isFullscreenActive();
    const expandIcon = btnFullscreenToggle.querySelector(".icon-expand");
    const compressIcon = btnFullscreenToggle.querySelector(".icon-compress");
    if (expandIcon) expandIcon.classList.toggle("hidden", isFs);
    if (compressIcon) compressIcon.classList.toggle("hidden", !isFs);
    btnFullscreenToggle.title = isFs ? "창모드" : "전체화면";
    btnFullscreenToggle.setAttribute("aria-label", isFs ? "창모드" : "전체화면");
  }

  function toggleFullscreen() {
    const el = document.documentElement;
    try {
      if (isFullscreenActive()) {
        if (document.exitFullscreen) {
          const res = document.exitFullscreen();
          if (res && typeof res.catch === "function") res.catch(() => {});
        } else if (document.webkitExitFullscreen) {
          document.webkitExitFullscreen();
        }
      } else {
        if (el.requestFullscreen) {
          const res = el.requestFullscreen();
          if (res && typeof res.catch === "function") res.catch(() => {});
        } else if (el.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
        }
      }
    } catch (_) {
      // 일부 브라우저 정책상 미지원 시 무시
    }
  }

  if (btnFullscreenToggle) {
    const canFs = Boolean(
      document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen
    );
    if (!canFs) {
      btnFullscreenToggle.classList.add("hidden");
    } else {
      btnFullscreenToggle.addEventListener("click", toggleFullscreen);
      document.addEventListener("fullscreenchange", updateFullscreenIcon);
      document.addEventListener("webkitfullscreenchange", updateFullscreenIcon);
      updateFullscreenIcon();
    }
  }

  if (homeFloatingDice) {
    homeFloatingDice.appendChild(window.createDiceUnit("", false));
  }

  // ==================== 모달 로직 ====================
  function renderModalContent() {
    const data = window.EXPLANATIONS[activeModalExp];
    if (!data) return;
    modalBadge.textContent = data.badge;
    modalTitle.textContent = data.title;
    modalBody.innerHTML = data[activeModalLevel];
    modalTabs.forEach((t) => {
      t.classList.toggle("active", t.dataset.level === activeModalLevel);
    });
  }

  function openHelpModal(expKey) {
    activeModalExp = expKey;
    activeModalLevel = "kid";
    renderModalContent();
    helpModal.classList.remove("hidden");
  }

  function closeHelpModal() {
    helpModal.classList.add("hidden");
  }

  document.querySelectorAll(".help-q-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openHelpModal(btn.dataset.help);
    });
  });

  document.getElementById("btn-close-modal").addEventListener("click", closeHelpModal);
  helpModal.addEventListener("click", (e) => {
    if (e.target === helpModal) closeHelpModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !helpModal.classList.contains("hidden")) {
      closeHelpModal();
    }
  });

  modalTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      activeModalLevel = tab.dataset.level;
      renderModalContent();
    });
  });

  // ==================== 네비게이션 ====================
  btnHomeNav.addEventListener("click", () => {
    showScreen("home");
  });

  document.getElementById("btn-choose-exp1").addEventListener("click", () => {
    enterTabletFullscreen();
    showScreen("exp1Mode");
  });

  document.getElementById("btn-choose-exp2").addEventListener("click", () => {
    enterTabletFullscreen();
    startGame("exp2", null);
  });

  document.getElementById("btn-exp1-immediate").addEventListener("click", () => {
    startGame("exp1", "immediate");
  });

  document.getElementById("btn-exp1-bundled").addEventListener("click", () => {
    startGame("exp1", "bundled");
  });

  document.getElementById("btn-play-again").addEventListener("click", () => {
    startGame(state.experiment, state.exp1Mode);
  });

  document.getElementById("btn-back-home").addEventListener("click", () => {
    showScreen("home");
  });

  // ==================== 게임 시작 & 라운드 준비 ====================
  function isBundled() {
    return state.experiment === "exp1" && state.exp1Mode === "bundled";
  }

  function getMaxBet() {
    if (state.experiment === "exp1") {
      return EXP1_ROUND_ALLOWANCE;
    }
    return Math.max(0, Math.floor(state.balance));
  }

  function startGame(experiment, exp1Mode) {
    state.experiment = experiment;
    state.exp1Mode = exp1Mode;
    state.round = 1;
    state.balance = experiment === "exp1" ? 0 : EXP2_START_BALANCE;
    state.totalWon = 0;
    state.totalLost = 0;
    state.selectedFaces = [];
    state.betAmount = 0;
    state.betPercent = experiment === "exp2" ? 0 : null;
    state.isRolling = false;
    state.roundFinished = false;
    state.isBankrupt = false;
    state.history = [];

    showScreen("game");
    setupRoundUI();
  }

  function setupRoundUI() {
    state.roundFinished = false;
    state.isRolling = false;

    const bundled = isBundled();
    const maxBet = getMaxBet();

    // 실험 2에서 퍼센트가 고정되어 있으면 현재 보유 코인 기준으로 자동 재계산
    if (state.experiment === "exp2" && state.betPercent !== null) {
      state.betAmount = Math.round(maxBet * (state.betPercent / 100));
    }
    if (state.betAmount > maxBet) {
      state.betAmount = maxBet;
    }

    // 무대 초기화 (레이아웃 시프트 방지를 위해 visibility로 숨김)
    stageCard.classList.remove("win-state", "lose-state");
    outcomeBanner.className = "outcome-banner is-empty";
    outcomeBanner.textContent = "\u00A0";

    // 주사위 생성 (즉각/실험2: 1개, 묶음: 3개)
    diceArena.innerHTML = "";
    state.diceUnits = [];
    if (bundled) {
      for (let i = 0; i < 3; i++) {
        const unit = window.createDiceUnit(`${state.round + i}R`, true);
        diceArena.appendChild(unit);
        state.diceUnits.push(unit);
      }
    } else {
      const unit = window.createDiceUnit("", false);
      diceArena.appendChild(unit);
      state.diceUnits.push(unit);
    }

    // HUD 업데이트
    updateHUD();

    // 슬라이더 & 입력창 설정
    betSlider.min = "0";
    betSlider.max = String(maxBet);
    betSlider.step = state.experiment === "exp1" ? "500" : maxBet >= 10000 ? "500" : "100";
    betNumber.min = "0";
    betNumber.max = String(maxBet);
    betNumber.step = "100";

    betTitle.textContent = bundled
      ? "2. 회당 사용할 코인 결정 (3라운드 동일 적용)"
      : "2. 사용할 코인 결정";

    renderQuickBetButtons(maxBet);
    syncBetValue(state.betAmount);
    faceButtons.forEach((b) => b.classList.remove("rolled-hit", "rolled-miss"));
    updateFaceButtonsUI();

    btnRoll.textContent = bundled
      ? `${state.round}~${state.round + 2}라운드 주사위 굴리기`
      : `${state.round}라운드 주사위 굴리기`;
    btnRoll.classList.remove("hidden");
    btnNextRound.classList.add("hidden");
    setControlsEnabled(true);
    updateRollButtonState();
  }

  function updateHUD() {
    const bundled = isBundled();
    if (bundled) {
      const blockNum = Math.floor((state.round - 1) / 3) + 1;
      hudRound.textContent = `${state.round}~${state.round + 2} / 12`;
      hudModeLabel.textContent = `실험 1 · 3라운드 묶음 (${blockNum}/4 블록)`;
    } else {
      hudRound.textContent = `${state.round} / ${TOTAL_ROUNDS}`;
      hudModeLabel.textContent =
        state.experiment === "exp1" ? "실험 1 · 즉각 결과 확인" : "실험 2 · 60,000코인 스타트";
    }

    if (state.experiment === "exp1") {
      hudBalanceLabel.textContent = "현재 누적 코인";
    } else {
      hudBalanceLabel.textContent = "현재 보유 코인";
    }

    hudBalance.textContent = formatWon(state.balance);
    hudTotalWon.textContent = `+${formatWon(state.totalWon)}`;
    hudTotalLost.textContent = `-${formatWon(state.totalLost)}`;
    const net = state.totalWon - state.totalLost;
    hudNetBet.textContent = formatSignedWon(net);
    hudNetBet.className = `hud-pnl-value ${net > 0 ? "gain-text" : net < 0 ? "loss-text" : ""}`;
    renderLiveHistory();
  }

  function renderLiveHistory() {
    const tbody = document.getElementById("live-history-body");
    const countEl = document.getElementById("live-history-count");
    if (!tbody || !countEl) return;
    countEl.textContent = `${state.history.length} / ${TOTAL_ROUNDS}`;
    if (state.history.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="color: var(--text-muted);">기록 없음</td></tr>`;
      return;
    }
    tbody.innerHTML = state.history
      .map((h) => {
        const resClass = h.profit > 0 ? "gain-text" : h.profit < 0 ? "loss-text" : "";
        const profitText = h.bet === 0 ? "0코인" : formatSignedWon(h.profit);
        return `
          <tr>
            <td>${h.round}R</td>
            <td>[${h.faces}]</td>
            <td>${formatWon(h.bet)}</td>
            <td><strong>${h.rolled}</strong></td>
            <td class="${resClass}"><strong>${profitText}</strong></td>
            <td>${formatWon(h.balanceAfter)}</td>
          </tr>
        `;
      })
      .join("");
    const scrollBox = tbody.closest(".live-table-scroll");
    if (scrollBox) {
      scrollBox.scrollTop = scrollBox.scrollHeight;
    }
  }

  function renderQuickBetButtons(maxBet) {
    quickBetRow.innerHTML = "";
    quickBetRow.className = `quick-bet-row ${state.experiment === "exp1" ? "cols-4" : "cols-3"}`;
    const presets =
      state.experiment === "exp1"
        ? [
            { label: "0", val: 0 },
            { label: "1,000", val: 1000 },
            { label: "2,500", val: 2500 },
            { label: "5,000", val: 5000 },
          ]
        : [
            { label: "0%", pct: 0, val: 0 },
            { label: "5%", pct: 5, val: Math.round(maxBet * 0.05) },
            { label: "10%", pct: 10, val: Math.round(maxBet * 0.1) },
            { label: "25%", pct: 25, val: Math.round(maxBet * 0.25) },
            { label: "50%", pct: 50, val: Math.round(maxBet * 0.5) },
            { label: "100%", pct: 100, val: maxBet, danger: true },
          ];

    presets.forEach((p) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `quick-bet-btn${p.danger ? " danger" : ""}`;
      btn.dataset.val = String(p.val);
      if (p.pct !== undefined) btn.dataset.pct = String(p.pct);
      btn.textContent = p.label;
      btn.addEventListener("click", () => {
        if (state.isRolling || state.roundFinished) return;
        if (state.experiment === "exp2" && p.pct !== undefined) {
          state.betPercent = p.pct;
        } else {
          state.betPercent = null;
        }
        syncBetValue(Math.min(maxBet, Math.max(0, p.val)));
      });
      quickBetRow.appendChild(btn);
    });
  }

  function syncBetValue(raw) {
    const maxBet = getMaxBet();
    let val = Number.isFinite(raw) ? Math.floor(raw) : 0;
    val = Math.max(0, Math.min(maxBet, val));
    state.betAmount = val;
    betSlider.value = String(val);
    betNumber.value = String(val);
    if (isBundled()) {
      betAmountDisplay.textContent = `회당 ${formatWon(val)} (총 ${formatWon(val * 3)})`;
    } else if (state.experiment === "exp2" && state.betPercent !== null) {
      betAmountDisplay.textContent = `${formatWon(val)} (${state.betPercent}%)`;
    } else {
      betAmountDisplay.textContent = formatWon(val);
    }
    quickBetRow.querySelectorAll(".quick-bet-btn").forEach((btn) => {
      if (state.experiment === "exp2") {
        btn.classList.toggle(
          "active",
          state.betPercent !== null && Number(btn.dataset.pct) === state.betPercent
        );
      } else {
        btn.classList.toggle("active", Number(btn.dataset.val) === val);
      }
    });
    updateBetPreview();
  }

  function updateBetPreview() {
    const b = state.betAmount;
    if (isBundled()) {
      const unbetTotal = (EXP1_ROUND_ALLOWANCE - b) * 3;
      const win1 = b * WIN_MULTIPLIER - b * 2;
      const win3 = b * WIN_MULTIPLIER * 3;
      betPreviewRow.innerHTML = `
        <span>남겨둔 코인: <strong>${formatWon(unbetTotal)}</strong></span>
        <span>적중 시 수익: <strong class="win-num">1회 ${formatSignedWon(win1)} / 3회 ${formatSignedWon(win3)}</strong></span>
        <span>모두 실패 시 손실: <strong class="lose-num">${formatSignedWon(-b * 3)}</strong></span>
      `;
    } else if (state.experiment === "exp1") {
      const keep = EXP1_ROUND_ALLOWANCE - b;
      betPreviewRow.innerHTML = `
        <span>남겨둔 코인: <strong>${formatWon(keep)}</strong></span>
        <span>적중 시 수익: <strong class="win-num">+${formatWon(b * WIN_MULTIPLIER)}</strong></span>
        <span>실패 시 손실: <strong class="lose-num">-${formatWon(b)}</strong></span>
      `;
    } else {
      const pct = state.balance > 0 ? ((b / state.balance) * 100).toFixed(1) : "0.0";
      betPreviewRow.innerHTML = `
        <span>보유 코인 대비 비율: <strong>${pct}%</strong></span>
        <span>적중 시 수익: <strong class="win-num">+${formatWon(b * WIN_MULTIPLIER)}</strong></span>
        <span>실패 시 손실: <strong class="lose-num">-${formatWon(b)}</strong></span>
      `;
    }
  }

  // ==================== 눈금 2개 선택 ====================
  function updateFaceButtonsUI() {
    faceButtons.forEach((btn) => {
      const face = Number(btn.dataset.face);
      btn.classList.toggle("selected", state.selectedFaces.includes(face));
    });
    updateRollButtonState();
  }

  faceButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.isRolling || state.roundFinished) return;
      const face = Number(btn.dataset.face);
      const idx = state.selectedFaces.indexOf(face);
      if (idx >= 0) {
        state.selectedFaces.splice(idx, 1);
      } else {
        if (state.selectedFaces.length >= 2) {
          state.selectedFaces.shift();
        }
        state.selectedFaces.push(face);
      }
      updateFaceButtonsUI();
    });
  });

  betSlider.addEventListener("input", () => {
    if (state.isRolling || state.roundFinished) return;
    state.betPercent = null;
    syncBetValue(Number(betSlider.value));
  });

  betNumber.addEventListener("input", () => {
    if (state.isRolling || state.roundFinished) return;
    state.betPercent = null;
    syncBetValue(Number(betNumber.value));
  });

  function setControlsEnabled(enabled) {
    faceButtons.forEach((b) => (b.disabled = !enabled));
    betSlider.disabled = !enabled;
    betNumber.disabled = !enabled;
    quickBetRow.querySelectorAll("button").forEach((b) => (b.disabled = !enabled));
  }

  function updateRollButtonState() {
    btnRoll.disabled = state.isRolling || state.roundFinished || state.selectedFaces.length !== 2;
  }

  // ==================== 주사위 굴리기 실행 ====================
  btnRoll.addEventListener("click", async () => {
    if (state.isRolling || state.roundFinished || state.selectedFaces.length !== 2) return;

    state.isRolling = true;
    setControlsEnabled(false);
    updateRollButtonState();
    stageCard.classList.remove("win-state", "lose-state");
    outcomeBanner.className = "outcome-banner is-empty";
    outcomeBanner.textContent = "\u00A0";

    const chosen = [...state.selectedFaces].sort((a, b) => a - b);
    const bet = state.betAmount;
    const bundled = isBundled();

    if (bundled) {
      const rolls = [1, 2, 3].map(() => 1 + Math.floor(Math.random() * 6));
      await Promise.all(
        state.diceUnits.map((unit, idx) => window.rollDiceUnit(unit, rolls[idx], idx * 180))
      );

      let blockNet = 0;
      let hitCount = 0;

      rolls.forEach((rolled, idx) => {
        const hit = chosen.includes(rolled);
        const unit = state.diceUnits[idx];
        const profit = bet === 0 ? 0 : hit ? bet * WIN_MULTIPLIER : -bet;

        const faceBtn = document.querySelector(`.face-btn[data-face="${rolled}"]`);
        if (faceBtn) {
          faceBtn.classList.add(hit ? "rolled-hit" : "rolled-miss");
        }

        if (hit) {
          hitCount++;
          unit.classList.add("hit");
        } else {
          unit.classList.add("miss");
        }

        if (profit > 0) state.totalWon += profit;
        if (profit < 0) state.totalLost += Math.abs(profit);
        blockNet += profit;

        // 라운드별 누적 자산 기록
        state.balance += EXP1_ROUND_ALLOWANCE + profit;
        state.history.push({
          round: state.round + idx,
          faces: chosen.join(", "),
          bet,
          rolled,
          hit,
          profit,
          balanceAfter: state.balance,
          maxBudget: EXP1_ROUND_ALLOWANCE,
        });
      });

      if (bet === 0) {
        outcomeBanner.className = "outcome-banner neutral";
        outcomeBanner.innerHTML = `미투입 완료<br />+15,000코인`;
      } else if (blockNet > 0) {
        stageCard.classList.add("win-state");
        outcomeBanner.className = "outcome-banner win";
        outcomeBanner.innerHTML = `3회 중 ${hitCount}회 적중<br />${formatSignedWon(blockNet)}`;
        window.launchConfetti(42);
      } else {
        stageCard.classList.add("lose-state");
        outcomeBanner.className = "outcome-banner lose";
        outcomeBanner.innerHTML = `3회 모두 미적중<br />${formatSignedWon(blockNet)}`;
      }
    } else {
      // 단일 라운드 (실험 1 즉각 or 실험 2)
      const rolled = 1 + Math.floor(Math.random() * 6);
      await window.rollDiceUnit(state.diceUnits[0], rolled, 0);

      const hit = chosen.includes(rolled);
      const unit = state.diceUnits[0];
      const profit = bet === 0 ? 0 : hit ? bet * WIN_MULTIPLIER : -bet;
      const maxBudget = getMaxBet();

      const faceBtn = document.querySelector(`.face-btn[data-face="${rolled}"]`);
      if (faceBtn) {
        faceBtn.classList.add(hit ? "rolled-hit" : "rolled-miss");
      }

      if (hit) {
        unit.classList.add("hit");
      } else {
        unit.classList.add("miss");
      }

      if (profit > 0) state.totalWon += profit;
      if (profit < 0) state.totalLost += Math.abs(profit);

      if (state.experiment === "exp1") {
        state.balance += EXP1_ROUND_ALLOWANCE + profit;
      } else {
        state.balance += profit;
      }

      state.history.push({
        round: state.round,
        faces: chosen.join(", "),
        bet,
        rolled,
        hit,
        profit,
        balanceAfter: state.balance,
        maxBudget,
      });

      if (bet === 0) {
        outcomeBanner.className = "outcome-banner neutral";
        outcomeBanner.textContent =
          state.experiment === "exp1"
            ? "미투입 완료 · 기본 코인 +5,000코인 적립"
            : "미투입 완료 · 관전 처리";
      } else if (hit) {
        stageCard.classList.add("win-state");
        outcomeBanner.className = "outcome-banner win";
        outcomeBanner.textContent = `적중 · 수익 ${formatSignedWon(profit)}`;
        window.launchConfetti(36);
      } else {
        stageCard.classList.add("lose-state");
        outcomeBanner.className = "outcome-banner lose";
        if (state.experiment === "exp2" && state.balance <= 0) {
          state.balance = 0;
          state.isBankrupt = true;
          outcomeBanner.textContent = `파산 · 전액 ${formatWon(bet)} 손실 (잔여 0코인)`;
        } else {
          outcomeBanner.textContent = `미적중 · 손실 -${formatWon(bet)}`;
        }
      }
    }

    state.isRolling = false;
    state.roundFinished = true;
    updateHUD();

    btnRoll.classList.add("hidden");
    btnNextRound.classList.remove("hidden");
    const step = bundled ? 3 : 1;
    const isLast = state.round + step > TOTAL_ROUNDS || state.isBankrupt;
    btnNextRound.textContent = isLast ? "최종 결과" : "다음 라운드";
  });

  btnNextRound.addEventListener("click", () => {
    const step = isBundled() ? 3 : 1;
    if (state.round + step > TOTAL_ROUNDS || state.isBankrupt) {
      showResultScreen();
    } else {
      state.round += step;
      setupRoundUI();
    }
  });

  // ==================== 최종 결과 화면 ====================
  function showResultScreen() {
    showScreen("result");

    const expTag = document.getElementById("result-exp-tag");
    const resTitle = document.getElementById("result-title");
    const resFinalBalance = document.getElementById("res-final-balance");
    const resNetProfit = document.getElementById("res-net-profit");
    const resWinCount = document.getElementById("res-win-count");
    const resAvgBetPct = document.getElementById("res-avg-bet-pct");
    const insightBox = document.getElementById("result-insight-box");

    if (state.experiment === "exp1") {
      expTag.textContent =
        state.exp1Mode === "immediate"
          ? "실험 1 · 즉각 결과 확인"
          : "실험 1 · 3라운드 묶음 확인";
    } else {
      expTag.textContent = "실험 2 · 자금 관리 (켈리 기준)";
    }

    resTitle.textContent = state.isBankrupt
      ? `${state.history.length}라운드 파산`
      : "12라운드 실험 완료";

    const netVsBase = state.balance - 60000;
    const winCount = state.history.filter((h) => h.hit).length;
    const avgPct =
      state.history.reduce((acc, h) => acc + (h.maxBudget > 0 ? h.bet / h.maxBudget : 0), 0) /
      Math.max(1, state.history.length);

    resFinalBalance.textContent = formatWon(state.balance);
    resNetProfit.textContent = formatSignedWon(netVsBase);
    resNetProfit.style.color = netVsBase >= 0 ? "var(--win)" : "var(--lose)";
    resWinCount.textContent = `${winCount} / ${state.history.length}`;
    resAvgBetPct.textContent = `${(avgPct * 100).toFixed(1)}%`;

    if (state.experiment === "exp1") {
      const modeText =
        state.exp1Mode === "immediate"
          ? "매 라운드 결과를 바로 확인하는 방식"
          : "3라운드를 묶어서 결과를 확인하는 방식";
      insightBox.innerHTML = `
        <strong>실험 1 분석 (${modeText})</strong><br />
        매 라운드 5,000코인 한도 대비 평균 투입 비율: <strong>${(avgPct * 100).toFixed(1)}%</strong><br />
        ${
          state.exp1Mode === "immediate"
            ? "즉각 확인 방식과 3라운드 묶음 방식 간 코인 투입 비율 차이 비교 권장"
            : "3라운드 묶음 확인 시 손실 체감 빈도 감소에 따른 투입 비율 변화 확인"
        }
      `;
    } else {
      insightBox.innerHTML = `
        <strong>실험 2 분석 (켈리 기준 최적 비율: 6.67%)</strong><br />
        보유 코인 대비 평균 투입 비율: <strong>${(avgPct * 100).toFixed(1)}%</strong><br />
        ${
          state.isBankrupt
            ? "양의 기댓값(+16.7%) 구조에서도 과도한 투입·전부 걸기로 인한 파산 발생"
            : avgPct > 0.133
              ? "켈리 기준 2배(13.3%) 초과 구간: 장기 반복 시 음의 복리 성장 위험 구간"
              : "켈리 기준(6.67%) 부근의 안정적 코인 관리 달성"
        }
      `;
    }

    renderResultChart();
    renderHistoryTable();
  }

  function renderResultChart() {
    const wrap = document.getElementById("result-chart-wrap");
    const legendEl = document.getElementById("result-chart-legend");
    if (!wrap || !legendEl) return;

    const isExp1 = state.experiment === "exp1";
    const points = [isExp1 ? 0 : EXP2_START_BALANCE];
    const baseline = [isExp1 ? 0 : EXP2_START_BALANCE];

    state.history.forEach((h, idx) => {
      points.push(h.balanceAfter);
      baseline.push(isExp1 ? (idx + 1) * EXP1_ROUND_ALLOWANCE : EXP2_START_BALANCE);
    });

    legendEl.innerHTML = `
      <span class="legend-item">
        <span class="legend-line" style="background-color: #fcd535;"></span>
        <span>${isExp1 ? "내 누적 코인" : "내 보유 코인"}</span>
      </span>
      <span class="legend-item">
        <span class="legend-line dashed"></span>
        <span>${isExp1 ? "미투입 기준선 (+5,000코인/R)" : "시작 기준선 (60,000코인)"}</span>
      </span>
      <span class="legend-item">
        <span class="legend-box" style="background-color: rgba(252, 213, 53, 0.25);"></span>
        <span>라운드별 투입 비율</span>
      </span>
    `;

    const width = 760;
    const height = 240;
    const padL = 64;
    const padR = 24;
    const padT = 20;
    const padB = 34;
    const plotH = height - padT - padB;

    const maxVal = Math.max(65000, ...points, ...baseline) * 1.08;
    const minVal = 0;
    const span = Math.max(1000, maxVal - minVal);

    const xStep = (width - padL - padR) / Math.max(1, points.length - 1);
    const getX = (i) => padL + i * xStep;
    const getY = (v) => padT + ((maxVal - v) / span) * plotH;

    // 하단 투입 비율 막대 (최대 차트 높이의 32% 사용)
    const barW = Math.min(24, Math.max(10, xStep * 0.42));
    const bars = state.history
      .map((h, idx) => {
        const ratio = h.maxBudget > 0 ? Math.min(1, h.bet / h.maxBudget) : 0;
        const barH = ratio * (plotH * 0.32);
        const cx = getX(idx + 1);
        const y = height - padB - barH;
        return `<rect x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="3" fill="rgba(252, 213, 53, 0.2)">
          <title>${h.round}R 투입: ${(ratio * 100).toFixed(0)}% (${formatWon(h.bet)})</title>
        </rect>`;
      })
      .join("");

    const basePoly = baseline.map((v, i) => `${getX(i).toFixed(1)},${getY(v).toFixed(1)}`).join(" ");
    const mainPoly = points.map((v, i) => `${getX(i).toFixed(1)},${getY(v).toFixed(1)}`).join(" ");

    const circles = points
      .map(
        (v, i) =>
          `<circle cx="${getX(i).toFixed(1)}" cy="${getY(v).toFixed(1)}" r="4.5" fill="#fcd535" stroke="#0b0e11" stroke-width="2">
             <title>${i}R: ${formatWon(v)}</title>
           </circle>`
      )
      .join("");

    const xLabels = points
      .map(
        (_, i) =>
          `<text x="${getX(i).toFixed(1)}" y="${height - 10}" fill="#929aa5" font-size="11" text-anchor="middle">${i}R</text>`
      )
      .join("");

    const midVal = Math.round(maxVal / 2 / 1000) * 1000;
    const yTicks = [0, midVal, Math.round(maxVal / 1000) * 1000];
    const gridLines = yTicks
      .map((val) => {
        const y = getY(val).toFixed(1);
        const label = val === 0 ? "0" : `${(val / 1000).toLocaleString("ko-KR")}천`;
        return `
          <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#2b3139" stroke-width="1" />
          <text x="${padL - 8}" y="${Number(y) + 4}" fill="#707a8a" font-size="11" text-anchor="end">${label}</text>
        `;
      })
      .join("");

    wrap.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
        ${gridLines}
        ${bars}
        <polyline fill="none" stroke="#707a8a" stroke-width="2" stroke-dasharray="6 5" opacity="0.85" points="${basePoly}" />
        <polyline fill="none" stroke="#fcd535" stroke-width="3" stroke-linejoin="round" points="${mainPoly}" />
        ${circles}
        ${xLabels}
      </svg>
    `;
  }

  function renderHistoryTable() {
    const tbody = document.getElementById("result-history-body");
    tbody.innerHTML = state.history
      .map((h) => {
        const resClass = h.profit > 0 ? "gain-text" : h.profit < 0 ? "loss-text" : "";
        const resLabel =
          h.bet === 0 ? "미투입 (0코인)" : h.hit ? `적중 (${formatSignedWon(h.profit)})` : `실패 (${formatSignedWon(h.profit)})`;
        return `
          <tr>
            <td>${h.round}R</td>
            <td>[${h.faces}]</td>
            <td>${formatWon(h.bet)}</td>
            <td><strong>${h.rolled}</strong></td>
            <td class="${resClass}"><strong>${resLabel}</strong></td>
            <td>${formatWon(h.balanceAfter)}</td>
          </tr>
        `;
      })
      .join("");
  }

  // ==================== 조작 실험 (시뮬레이션) ====================
  const simState = {
    experiment: "exp1",
    faces: [1, 2],
    value: 2500, // exp1: 코인 수량, exp2: 퍼센트(%)
    count: 100,
    rafId: null,
  };

  const simTitleEl = document.getElementById("sim-title");
  const simRulePill = document.getElementById("sim-rule-pill");
  const simFaceBtns = document.querySelectorAll(".sim-face-btn");
  const simAmountTitle = document.getElementById("sim-amount-title");
  const simAmountDisplay = document.getElementById("sim-amount-display");
  const simSlider = document.getElementById("sim-slider");
  const simNumber = document.getElementById("sim-number");
  const simUnitLabel = document.getElementById("sim-unit-label");
  const simQuickRow = document.getElementById("sim-quick-row");
  const simCountBtns = document.querySelectorAll(".sim-count-btn");
  const btnRunSim = document.getElementById("btn-run-sim");
  const simStatAvg = document.getElementById("sim-stat-avg");
  const simStatMed = document.getElementById("sim-stat-med");
  const simStatAbove = document.getElementById("sim-stat-above");
  const simStatExpected = document.getElementById("sim-stat-expected");
  const simStatMax = document.getElementById("sim-stat-max");
  const simStatMin = document.getElementById("sim-stat-min");
  const simStatStd = document.getElementById("sim-stat-std");
  const simStatTailLabel = document.getElementById("sim-stat-tail-label");
  const simStatTailTip = document.getElementById("sim-stat-tail-tip");
  const simStatTail = document.getElementById("sim-stat-tail");
  const simProgressLabel = document.getElementById("sim-progress-label");
  const simListCount = document.getElementById("sim-list-count");
  const simResultsGrid = document.getElementById("sim-results-grid");
  const simChartWrap = document.getElementById("sim-chart-wrap");
  const simCanvas = document.getElementById("sim-canvas");
  const simTooltip = document.getElementById("sim-tooltip");

  let simLastSlice = null;
  let simBarsMeta = [];
  let simHoverIdx = -1;

  document.getElementById("btn-sim-exp1").addEventListener("click", () => {
    enterTabletFullscreen();
    openSimulation("exp1");
  });

  document.getElementById("btn-sim-exp2").addEventListener("click", () => {
    enterTabletFullscreen();
    openSimulation("exp2");
  });

  function openSimulation(experiment) {
    if (simState.rafId) {
      cancelAnimationFrame(simState.rafId);
      simState.rafId = null;
    }
    simState.experiment = experiment;
    simState.faces = [1, 2];
    simState.value = experiment === "exp1" ? 2500 : 6.7;

    if (experiment === "exp1") {
      simTitleEl.textContent = "실험 1 시뮬레이션";
      simRulePill.textContent = "라운드당 5,000코인 · 이월 불가";
      simAmountTitle.textContent = "2. 회당 투입 코인 고정";
      simSlider.min = "0";
      simSlider.max = "5000";
      simSlider.step = "500";
      simNumber.min = "0";
      simNumber.max = "5000";
      simNumber.step = "100";
      simUnitLabel.textContent = "코인";
      simStatTailLabel.textContent = "8만코인 이상";
      if (simStatTailTip) simStatTailTip.dataset.tip = "80,000코인 이상 달성한 시행 비율";
    } else {
      simTitleEl.textContent = "실험 2 시뮬레이션";
      simRulePill.textContent = "60,000코인 스타트 · 복리";
      simAmountTitle.textContent = "2. 회당 투입 비율 고정";
      simSlider.min = "0";
      simSlider.max = "100";
      simSlider.step = "0.5";
      simNumber.min = "0";
      simNumber.max = "100";
      simNumber.step = "0.1";
      simUnitLabel.textContent = "%";
      simStatTailLabel.textContent = "파산 (0코인)";
      if (simStatTailTip) simStatTailTip.dataset.tip = "보유 코인이 0이 된 파산 시행 비율";
    }

    renderSimQuickButtons();
    resetSimResultsUI();
    syncSimValue(simState.value);
    updateSimFacesUI();
    showScreen("sim");
  }

  function renderSimQuickButtons() {
    simQuickRow.innerHTML = "";
    const isExp1 = simState.experiment === "exp1";
    simQuickRow.className = `quick-bet-row ${isExp1 ? "cols-4" : "cols-3"}`;
    const presets = isExp1
      ? [
          { label: "0", val: 0 },
          { label: "1,000", val: 1000 },
          { label: "2,500", val: 2500 },
          { label: "5,000", val: 5000 },
        ]
      : [
          { label: "6.7% (켈리)", val: 6.7 },
          { label: "10%", val: 10 },
          { label: "25%", val: 25 },
          { label: "50%", val: 50 },
          { label: "75%", val: 75 },
          { label: "100%", val: 100, danger: true },
        ];

    presets.forEach((p) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `quick-bet-btn${p.danger ? " danger" : ""}`;
      btn.dataset.val = String(p.val);
      btn.textContent = p.label;
      btn.addEventListener("click", () => syncSimValue(p.val));
      simQuickRow.appendChild(btn);
    });
  }

  function getSimExpectedValue() {
    return simState.experiment === "exp1"
      ? 60000 + 2 * simState.value
      : 60000 * Math.pow(1 + simState.value / 600, TOTAL_ROUNDS);
  }

  function syncSimValue(raw) {
    const maxVal = simState.experiment === "exp1" ? 5000 : 100;
    let v = Number.isFinite(raw) ? raw : 0;
    v = Math.max(0, Math.min(maxVal, v));
    if (simState.experiment === "exp1") {
      v = Math.round(v);
      simAmountDisplay.textContent = formatWon(v);
    } else {
      v = Math.round(v * 10) / 10;
      simAmountDisplay.textContent = `${v}%`;
    }
    simState.value = v;
    simSlider.value = String(v);
    simNumber.value = String(v);
    simQuickRow.querySelectorAll(".quick-bet-btn").forEach((btn) => {
      btn.classList.toggle("active", Math.abs(Number(btn.dataset.val) - v) < 0.05);
    });
    simStatExpected.textContent = formatWon(getSimExpectedValue());
  }

  function updateSimFacesUI() {
    simFaceBtns.forEach((btn) => {
      const face = Number(btn.dataset.face);
      btn.classList.toggle("selected", simState.faces.includes(face));
    });
    btnRunSim.disabled = simState.faces.length !== 2;
  }

  simFaceBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const face = Number(btn.dataset.face);
      const idx = simState.faces.indexOf(face);
      if (idx >= 0) {
        simState.faces.splice(idx, 1);
      } else {
        if (simState.faces.length >= 2) simState.faces.shift();
        simState.faces.push(face);
      }
      updateSimFacesUI();
    });
  });

  simSlider.addEventListener("input", () => syncSimValue(Number(simSlider.value)));
  simNumber.addEventListener("input", () => syncSimValue(Number(simNumber.value)));

  simCountBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      simState.count = Number(btn.dataset.count);
      simCountBtns.forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  function resetSimResultsUI() {
    simStatAvg.textContent = "-";
    simStatMed.textContent = "-";
    simStatAbove.textContent = "-";
    simStatExpected.textContent = formatWon(getSimExpectedValue());
    simStatMax.textContent = "-";
    simStatMin.textContent = "-";
    simStatStd.textContent = "-";
    simStatTail.textContent = "-";
    simProgressLabel.textContent = "대기";
    simListCount.textContent = "0건";
    simResultsGrid.innerHTML = "";
    simLastSlice = null;
    simBarsMeta = [];
    simHoverIdx = -1;
    if (simTooltip) simTooltip.classList.add("hidden");
    if (simCanvas) {
      const ctx = simCanvas.getContext("2d");
      ctx.clearRect(0, 0, simCanvas.width, simCanvas.height);
    }
  }

  function runSingleTrial() {
    const f1 = simState.faces[0];
    const f2 = simState.faces[1];
    if (simState.experiment === "exp1") {
      let bal = 0;
      const bet = simState.value;
      for (let r = 0; r < TOTAL_ROUNDS; r++) {
        const roll = 1 + Math.floor(Math.random() * 6);
        if (roll === f1 || roll === f2) {
          bal += EXP1_ROUND_ALLOWANCE + bet * WIN_MULTIPLIER;
        } else {
          bal += EXP1_ROUND_ALLOWANCE - bet;
        }
      }
      return Math.round(bal);
    } else {
      let bal = EXP2_START_BALANCE;
      const ratio = simState.value / 100;
      for (let r = 0; r < TOTAL_ROUNDS; r++) {
        if (bal <= 0) return 0;
        const bet = Math.round(bal * ratio);
        const roll = 1 + Math.floor(Math.random() * 6);
        if (roll === f1 || roll === f2) {
          bal += bet * WIN_MULTIPLIER;
        } else {
          bal -= bet;
        }
      }
      return Math.max(0, Math.round(bal));
    }
  }

  function formatShortBean(val) {
    const r = Math.round(val);
    if (r === 0) return "0";
    if (r >= 10000) {
      const man = r / 10000;
      return Number.isInteger(man) ? `${man}만` : `${man.toFixed(1)}만`;
    }
    return r.toLocaleString("ko-KR");
  }

  function drawTopRoundedBar(ctx, x, y, w, h, r) {
    if (h <= 0 || w <= 0) return;
    const rad = Math.min(r, w / 2, h);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();
  }

  function drawSimHistogram(resultsSlice, hoverIdx = -1) {
    if (!simCanvas || !simChartWrap || resultsSlice.length === 0) return;
    const rect = simChartWrap.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (simCanvas.width !== Math.round(w * dpr) || simCanvas.height !== Math.round(h * dpr)) {
      simCanvas.width = Math.round(w * dpr);
      simCanvas.height = Math.round(h * dpr);
    }

    const ctx = simCanvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const padL = 44;
    const padR = 24;
    const padT = 24;
    const padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    simBarsMeta = [];

    // 평균 계산 (평균선 표시용)
    let sum = 0;
    for (let i = 0; i < resultsSlice.length; i++) sum += resultsSlice[i];
    const avgVal = sum / resultsSlice.length;

    const drawYGrid = (maxBin) => {
      ctx.font = "500 10px Pretendard, sans-serif";
      ctx.textAlign = "right";
      for (let g = 0; g <= 3; g++) {
        const ratio = g / 3;
        const gy = padT + plotH - ratio * plotH;
        ctx.strokeStyle = g === 0 ? "#2b3139" : "rgba(43, 49, 57, 0.7)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padL, gy);
        ctx.lineTo(padL + plotW, gy);
        ctx.stroke();
        ctx.fillStyle = "#707a8a";
        ctx.fillText(String(Math.round(maxBin * ratio)), padL - 6, gy + 3.5);
      }
    };

    if (simState.experiment === "exp1") {
      const bet = simState.value;
      const nTotal = resultsSlice.length;

      if (bet === 0) {
        drawYGrid(nTotal);
        const bw = Math.min(80, plotW * 0.15);
        const bx = padL + plotW / 2 - bw / 2;
        ctx.fillStyle = hoverIdx === 0 ? "#f0b90b" : "#fcd535";
        drawTopRoundedBar(ctx, bx, padT, bw, plotH, 6);
        simBarsMeta.push({
          x: bx,
          y: padT,
          w: bw,
          h: plotH,
          title: "60,000코인 (미투입 고정)",
          detail: `${nTotal.toLocaleString("ko-KR")}건 (100.0%)`,
          sub: "12라운드 전액 보유",
        });
        ctx.fillStyle = "#fcd535";
        ctx.font = "600 11px Pretendard, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("60,000코인 (100%)", padL + plotW / 2, h - 7);
        return;
      }

      // 실험 1: 적중 횟수 K = 0..12
      const minV = 60000 - TOTAL_ROUNDS * bet;
      const stepV = 3.5 * bet;
      const binCount = TOTAL_ROUNDS + 1;
      const bins = new Array(binCount).fill(0);

      for (let i = 0; i < nTotal; i++) {
        const k = Math.max(0, Math.min(TOTAL_ROUNDS, Math.round((resultsSlice[i] - minV) / stepV)));
        bins[k]++;
      }

      const muK = TOTAL_ROUNDS * (1 / 3);
      const sigmaK = Math.sqrt(TOTAL_ROUNDS * (1 / 3) * (2 / 3));
      const peakExpected = (1 / (sigmaK * Math.sqrt(2 * Math.PI))) * nTotal;
      const yScaleMax = Math.ceil(Math.max(1, ...bins, peakExpected) * 1.06);
      drawYGrid(yScaleMax);

      const barGap = 8;
      const barW = plotW / binCount - barGap;

      for (let k = 0; k < binCount; k++) {
        const val = minV + k * stepV;
        const rawBh = (bins[k] / yScaleMax) * plotH;
        const bh = bins[k] > 0 ? Math.max(3, rawBh) : 0;
        const x = padL + k * (barW + barGap) + barGap / 2;
        const y = padT + plotH - bh;
        const isHover = k === hoverIdx;

        if (isHover) {
          ctx.fillStyle = "rgba(255, 255, 255, 0.075)";
          ctx.fillRect(x - barGap / 2, padT, barW + barGap, plotH);
        }

        if (val > 60000) {
          ctx.fillStyle = isHover ? "#2ee59d" : "rgba(14, 203, 129, 0.85)";
        } else if (val < 60000) {
          ctx.fillStyle = isHover ? "#ff687c" : "rgba(246, 70, 93, 0.78)";
        } else {
          ctx.fillStyle = isHover ? "#b7bdc6" : "#707a8a";
        }
        drawTopRoundedBar(ctx, x, y, barW, bh, 4);

        if (isHover && bh > 0) {
          ctx.strokeStyle = "#fcd535";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x, y, barW, bh);
        }

        const pct = ((bins[k] / nTotal) * 100).toFixed(1);
        simBarsMeta.push({
          x,
          y: padT,
          w: barW,
          h: plotH,
          title: `${formatWon(val)}`,
          detail: `${bins[k].toLocaleString("ko-KR")}건 (${pct}%)`,
          sub: `12회 중 ${k}회 적중`,
        });
      }

      // 이론적 정규분포 근사 곡선
      ctx.strokeStyle = "#eaecef";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let px = 0; px <= 120; px++) {
        const kCont = (px / 120) * TOTAL_ROUNDS;
        const pdf =
          (1 / (sigmaK * Math.sqrt(2 * Math.PI))) *
          Math.exp(-0.5 * Math.pow((kCont - muK) / sigmaK, 2));
        const expectedCount = pdf * nTotal;
        const x = padL + (kCont + 0.5) * (barW + barGap);
        const y = padT + plotH - (expectedCount / yScaleMax) * plotH;
        if (px === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // 가로축 라벨 (매 2칸: k = 0, 2, 4, 6, 8, 10, 12)
      ctx.fillStyle = "#929aa5";
      ctx.font = "500 10.5px Pretendard, sans-serif";
      ctx.textAlign = "center";
      [0, 2, 4, 6, 8, 10, 12].forEach((k) => {
        const cx = padL + (k + 0.5) * (barW + barGap);
        ctx.fillText(formatShortBean(minV + k * stepV), cx, h - 7);
      });

      // 60,000코인 기준선
      const kBase = (60000 - minV) / stepV;
      const baseX = padL + (kBase + 0.5) * (barW + barGap);
      ctx.strokeStyle = "#fcd535";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(baseX, padT - 2);
      ctx.lineTo(baseX, padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#fcd535";
      ctx.font = "600 10.5px Pretendard, sans-serif";
      ctx.fillText("기준 6만", Math.min(w - 30, Math.max(padL + 24, baseX)), padT - 7);
      return;
    }

    // 실험 2: 적중 횟수 k = 0..12에 따른 로그-이산 분포 (13개 막대 -> 빈 구간 없이 꽉 찬 종 모양 분포)
    const nTotal = resultsSlice.length;
    const ratio = simState.value / 100;

    if (ratio === 0) {
      drawYGrid(nTotal);
      const bw = Math.min(80, plotW * 0.15);
      const bx = padL + plotW / 2 - bw / 2;
      ctx.fillStyle = hoverIdx === 0 ? "#f0b90b" : "#fcd535";
      drawTopRoundedBar(ctx, bx, padT, bw, plotH, 6);
      simBarsMeta.push({
        x: bx,
        y: padT,
        w: bw,
        h: plotH,
        title: "60,000코인 (0% 고정)",
        detail: `${nTotal.toLocaleString("ko-KR")}건 (100.0%)`,
        sub: "12라운드 전액 보유",
      });
      ctx.fillStyle = "#fcd535";
      ctx.font = "600 11px Pretendard, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("6만 (100%)", padL + plotW / 2, h - 7);
      return;
    }

    const binCount = TOTAL_ROUNDS + 1;
    const expectedVals = new Array(binCount);
    const bins = new Array(binCount).fill(0);

    for (let k = 0; k < binCount; k++) {
      expectedVals[k] =
        ratio >= 1
          ? k === TOTAL_ROUNDS
            ? Math.round(EXP2_START_BALANCE * Math.pow(1 + WIN_MULTIPLIER, TOTAL_ROUNDS))
            : 0
          : Math.round(
              EXP2_START_BALANCE *
                Math.pow(1 + WIN_MULTIPLIER * ratio, k) *
                Math.pow(1 - ratio, TOTAL_ROUNDS - k)
            );
    }

    if (ratio >= 1) {
      // 100% 올인: 0코인(파산) vs 12연승
      let zeroC = 0;
      let winAllC = 0;
      for (let i = 0; i < nTotal; i++) {
        if (resultsSlice[i] === 0) zeroC++;
        else winAllC++;
      }
      const maxBin = Math.max(1, zeroC, winAllC);
      drawYGrid(maxBin);
      const bw = Math.min(90, plotW * 0.18);
      const x0 = padL + plotW * 0.25 - bw / 2;
      const x1 = padL + plotW * 0.75 - bw / 2;
      const h0 = zeroC > 0 ? Math.max(3, (zeroC / maxBin) * plotH) : 0;
      const h1 = winAllC > 0 ? Math.max(3, (winAllC / maxBin) * plotH) : 0;

      if (hoverIdx === 0) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.075)";
        ctx.fillRect(x0 - 12, padT, bw + 24, plotH);
      } else if (hoverIdx === 1) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.075)";
        ctx.fillRect(x1 - 12, padT, bw + 24, plotH);
      }

      ctx.fillStyle = hoverIdx === 0 ? "#ff687c" : "rgba(246, 70, 93, 0.85)";
      drawTopRoundedBar(ctx, x0, padT + plotH - h0, bw, h0, 5);
      ctx.fillStyle = hoverIdx === 1 ? "#2ee59d" : "rgba(14, 203, 129, 0.85)";
      drawTopRoundedBar(ctx, x1, padT + plotH - h1, bw, h1, 5);

      simBarsMeta.push(
        {
          x: x0,
          y: padT,
          w: bw,
          h: plotH,
          title: "0코인 (파산)",
          detail: `${zeroC.toLocaleString("ko-KR")}건 (${((zeroC / nTotal) * 100).toFixed(1)}%)`,
          sub: "1회 이상 미적중",
        },
        {
          x: x1,
          y: padT,
          w: bw,
          h: plotH,
          title: `${formatWon(expectedVals[TOTAL_ROUNDS])}`,
          detail: `${winAllC.toLocaleString("ko-KR")}건 (${((winAllC / nTotal) * 100).toFixed(1)}%)`,
          sub: "12회 연속 적중",
        }
      );

      ctx.fillStyle = "#929aa5";
      ctx.font = "500 11px Pretendard, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("0코인 (파산)", x0 + bw / 2, h - 7);
      ctx.fillText("12연승", x1 + bw / 2, h - 7);
      return;
    }

    // 0 < ratio < 1: 각 결과를 가장 가까운 k(0..12) 구간에 매핑 (빈 구간 없는 13개 종 모양 분포)
    for (let i = 0; i < nTotal; i++) {
      const v = resultsSlice[i];
      let bestK = 0;
      let bestDiff = Math.abs(v - expectedVals[0]);
      for (let k = 1; k < binCount; k++) {
        const diff = Math.abs(v - expectedVals[k]);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestK = k;
        }
      }
      bins[bestK]++;
    }

    const muK = TOTAL_ROUNDS * (1 / 3);
    const sigmaK = Math.sqrt(TOTAL_ROUNDS * (1 / 3) * (2 / 3));
    const peakExpected = (1 / (sigmaK * Math.sqrt(2 * Math.PI))) * nTotal;
    const yScaleMax = Math.ceil(Math.max(1, ...bins, peakExpected) * 1.06);
    drawYGrid(yScaleMax);

    const barGap = 8;
    const barW = plotW / binCount - barGap;

    for (let k = 0; k < binCount; k++) {
      const val = expectedVals[k];
      const rawBh = (bins[k] / yScaleMax) * plotH;
      const bh = bins[k] > 0 ? Math.max(3, rawBh) : 0;
      const x = padL + k * (barW + barGap) + barGap / 2;
      const y = padT + plotH - bh;
      const isHover = k === hoverIdx;

      if (isHover) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.075)";
        ctx.fillRect(x - barGap / 2, padT, barW + barGap, plotH);
      }

      if (val >= 60000) {
        ctx.fillStyle = isHover ? "#2ee59d" : "rgba(14, 203, 129, 0.85)";
      } else {
        ctx.fillStyle = isHover ? "#ff687c" : "rgba(246, 70, 93, 0.78)";
      }
      drawTopRoundedBar(ctx, x, y, barW, bh, 4);

      if (isHover && bh > 0) {
        ctx.strokeStyle = "#fcd535";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, barW, bh);
      }

      const pct = ((bins[k] / nTotal) * 100).toFixed(1);
      simBarsMeta.push({
        x,
        y: padT,
        w: barW,
        h: plotH,
        title: `${formatWon(val)}`,
        detail: `${bins[k].toLocaleString("ko-KR")}건 (${pct}%)`,
        sub: `12회 중 ${k}회 적중`,
      });
    }

    // 이론적 분포 곡선 (k = 0..12 기준)
    ctx.strokeStyle = "#eaecef";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let px = 0; px <= 120; px++) {
      const kCont = (px / 120) * TOTAL_ROUNDS;
      const pdf =
        (1 / (sigmaK * Math.sqrt(2 * Math.PI))) *
        Math.exp(-0.5 * Math.pow((kCont - muK) / sigmaK, 2));
      const expectedCount = pdf * nTotal;
      const x = padL + (kCont + 0.5) * (barW + barGap);
      const y = padT + plotH - (expectedCount / yScaleMax) * plotH;
      if (px === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 가로축 눈금 라벨 (k = 0, 2, 4, 6, 8, 10, 12 실제 금액)
    ctx.fillStyle = "#929aa5";
    ctx.font = "500 10.5px Pretendard, sans-serif";
    ctx.textAlign = "center";
    [0, 2, 4, 6, 8, 10, 12].forEach((k) => {
      const cx = padL + (k + 0.5) * (barW + barGap);
      ctx.fillText(formatShortBean(expectedVals[k]), cx, h - 7);
    });

    // 60,000코인 기준선 위치
    let kBase = 0;
    for (let k = 0; k < binCount - 1; k++) {
      if (expectedVals[k] <= 60000 && expectedVals[k + 1] >= 60000) {
        const span = Math.max(1, expectedVals[k + 1] - expectedVals[k]);
        kBase = k + (60000 - expectedVals[k]) / span;
        break;
      }
    }
    const baseX = padL + (kBase + 0.5) * (barW + barGap);
    ctx.strokeStyle = "#fcd535";
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(baseX, padT - 2);
    ctx.lineTo(baseX, padT + plotH);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#fcd535";
    ctx.font = "600 10.5px Pretendard, sans-serif";
    ctx.fillText("기준 6만", Math.min(w - 30, Math.max(padL + 24, baseX)), padT - 7);
  }

  function handleChartPointer(clientX, clientY) {
    if (!simCanvas || !simTooltip || !simLastSlice || simBarsMeta.length === 0) return;
    const rect = simCanvas.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;

    let found = -1;
    for (let i = 0; i < simBarsMeta.length; i++) {
      const b = simBarsMeta[i];
      if (mx >= b.x - 2 && mx <= b.x + b.w + 2 && my >= b.y && my <= b.y + b.h) {
        found = i;
        break;
      }
    }

    if (found < 0) {
      if (simHoverIdx !== -1) {
        simHoverIdx = -1;
        drawSimHistogram(simLastSlice, -1);
      }
      simTooltip.classList.add("hidden");
      return;
    }

    if (found !== simHoverIdx) {
      simHoverIdx = found;
      drawSimHistogram(simLastSlice, found);
    }

    const meta = simBarsMeta[found];
    simTooltip.innerHTML = `
      <div class="sim-tooltip-title">${meta.title}</div>
      <div><strong>${meta.detail}</strong></div>
      <div class="sim-tooltip-sub">${meta.sub}</div>
    `;
    simTooltip.classList.remove("hidden");

    const tipW = simTooltip.offsetWidth || 150;
    const tipH = simTooltip.offsetHeight || 60;
    let left = mx + 14;
    if (left + tipW > rect.width - 6) {
      left = mx - tipW - 14;
    }
    let top = Math.max(6, my - tipH - 10);
    simTooltip.style.left = `${Math.max(6, left)}px`;
    simTooltip.style.top = `${top}px`;
  }

  if (simCanvas) {
    simCanvas.addEventListener("mousemove", (e) => handleChartPointer(e.clientX, e.clientY));
    simCanvas.addEventListener("mouseleave", () => {
      if (simHoverIdx !== -1 && simLastSlice) {
        simHoverIdx = -1;
        drawSimHistogram(simLastSlice, -1);
      }
      if (simTooltip) simTooltip.classList.add("hidden");
    });
    simCanvas.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches && e.touches[0]) {
          handleChartPointer(e.touches[0].clientX, e.touches[0].clientY);
        }
      },
      { passive: true }
    );
    window.addEventListener("resize", () => {
      if (simLastSlice && screens.sim.classList.contains("active")) {
        drawSimHistogram(simLastSlice, simHoverIdx);
      }
    });
  }

  function updateSimStatsDisplay(slice) {
    const n = slice.length;
    if (n === 0) return;

    let sum = 0;
    let above = 0;
    let zeroCount = 0;
    let over80k = 0;
    let minV = slice[0];
    let maxV = slice[0];

    for (let i = 0; i < n; i++) {
      const v = slice[i];
      sum += v;
      if (v > 60000) above++;
      if (v === 0) zeroCount++;
      if (v >= 80000) over80k++;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }

    const mean = sum / n;
    let sqDiffSum = 0;
    for (let i = 0; i < n; i++) {
      const d = slice[i] - mean;
      sqDiffSum += d * d;
    }
    const std = Math.sqrt(sqDiffSum / n);

    const sorted = new Float64Array(slice).sort();
    const mid = Math.floor(n / 2);
    const med = n % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];

    const expectedVal = getSimExpectedValue();

    simStatAvg.textContent = formatWon(mean);
    simStatMed.textContent = formatWon(med);
    simStatAbove.textContent = `${above.toLocaleString("ko-KR")} / ${n.toLocaleString("ko-KR")} (${((above / n) * 100).toFixed(1)}%)`;
    simStatExpected.textContent = formatWon(expectedVal);
    simStatMax.textContent = formatWon(maxV);
    simStatMin.textContent = formatWon(minV);
    simStatStd.textContent = formatWon(std);

    if (simState.experiment === "exp1") {
      simStatTail.textContent = `${over80k.toLocaleString("ko-KR")}건 (${((over80k / n) * 100).toFixed(1)}%)`;
    } else {
      simStatTail.textContent = `${zeroCount.toLocaleString("ko-KR")}건 (${((zeroCount / n) * 100).toFixed(1)}%)`;
    }

    const shownCap = Math.min(n, 1000);
    if (simState.experiment === "exp2") {
      simListCount.textContent =
        n > 1000
          ? `파산 ${zeroCount.toLocaleString("ko-KR")}건 · ${shownCap.toLocaleString("ko-KR")}건 표시`
          : `${n.toLocaleString("ko-KR")}건 (파산 ${zeroCount.toLocaleString("ko-KR")}건)`;
    } else {
      simListCount.textContent =
        n > 1000
          ? `${n.toLocaleString("ko-KR")}건 중 ${shownCap.toLocaleString("ko-KR")}건 표시`
          : `${n.toLocaleString("ko-KR")}건`;
    }
  }

  btnRunSim.addEventListener("click", () => {
    if (simState.faces.length !== 2) return;
    if (simState.rafId) {
      cancelAnimationFrame(simState.rafId);
      simState.rafId = null;
    }

    const total = simState.count;
    const MAX_DOM_CHIPS = 1000;
    const allResults = new Float64Array(total);

    simResultsGrid.innerHTML = "";
    let rendered = 0;
    let domCount = 0;
    const batchSize = Math.max(5, Math.ceil(total / 20)); // 20프레임 동안 계산 및 렌더링 분산

    function step() {
      const end = Math.min(total, rendered + batchSize);
      for (let i = rendered; i < end; i++) {
        allResults[i] = runSingleTrial();
      }

      if (domCount < MAX_DOM_CHIPS) {
        const domEnd = Math.min(end, MAX_DOM_CHIPS);
        const frag = document.createDocumentFragment();
        for (let i = domCount; i < domEnd; i++) {
          const val = allResults[i];
          const chip = document.createElement("div");
          const cls = val === 0 ? "zero" : val > 60000 ? "above" : val < 60000 ? "below" : "";
          chip.className = `sim-chip ${cls}`;
          chip.innerHTML = `<span class="sim-chip-idx">#${i + 1}</span><span class="sim-chip-val">${formatWon(val)}</span>`;
          frag.appendChild(chip);
        }
        simResultsGrid.appendChild(frag);
        domCount = domEnd;
      }

      rendered = end;
      const slice = allResults.subarray(0, rendered);
      simLastSlice = slice;
      simHoverIdx = -1;
      updateSimStatsDisplay(slice);
      drawSimHistogram(slice, -1);
      simProgressLabel.textContent = `${rendered.toLocaleString("ko-KR")} / ${total.toLocaleString("ko-KR")}`;

      if (rendered < total) {
        simState.rafId = requestAnimationFrame(step);
      } else {
        simState.rafId = null;
        simProgressLabel.textContent = "완료";
      }
    }

    simState.rafId = requestAnimationFrame(step);
  });
})();
