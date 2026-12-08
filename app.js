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
    return `${rounded.toLocaleString("ko-KR")}콩`;
  }

  function formatSignedWon(num) {
    const rounded = Math.round(num);
    if (rounded > 0) return `+${rounded.toLocaleString("ko-KR")}콩`;
    if (rounded < 0) return `-${Math.abs(rounded).toLocaleString("ko-KR")}콩`;
    return "0콩";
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

    // 기본 베팅값은 직전 라운드 값을 유지하되 상한을 넘지 않게 보정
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
      ? "2. 회당 사용할 콩 결정 (3라운드 동일 적용)"
      : "2. 사용할 콩 결정";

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
        state.experiment === "exp1" ? "실험 1 · 즉각 결과 확인" : "실험 2 · 60,000콩 스타트";
    }

    if (state.experiment === "exp1") {
      hudBalanceLabel.textContent = "현재 누적 콩";
    } else {
      hudBalanceLabel.textContent = "현재 보유 콩";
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
        const profitText = h.bet === 0 ? "0콩" : formatSignedWon(h.profit);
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
            { label: "0", val: 0 },
            { label: "5%", val: Math.round((maxBet * 0.05) / 100) * 100 },
            { label: "10%", val: Math.round((maxBet * 0.1) / 100) * 100 },
            { label: "25%", val: Math.round((maxBet * 0.25) / 100) * 100 },
            { label: "50%", val: Math.round((maxBet * 0.5) / 100) * 100 },
            { label: "100%", val: maxBet, danger: true },
          ];

    presets.forEach((p) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `quick-bet-btn${p.danger ? " danger" : ""}`;
      btn.dataset.val = String(p.val);
      btn.textContent = p.label;
      btn.addEventListener("click", () => {
        if (state.isRolling || state.roundFinished) return;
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
    betAmountDisplay.textContent = isBundled()
      ? `회당 ${formatWon(val)} (총 ${formatWon(val * 3)})`
      : formatWon(val);
    quickBetRow.querySelectorAll(".quick-bet-btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.val) === val);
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
        <span>남겨둔 콩: <strong>${formatWon(unbetTotal)}</strong></span>
        <span>적중 시 순증가: <strong class="win-num">1회 ${formatSignedWon(win1)} / 3회 ${formatSignedWon(win3)}</strong></span>
        <span>모두 실패 시 감소: <strong class="lose-num">${formatSignedWon(-b * 3)}</strong></span>
      `;
    } else if (state.experiment === "exp1") {
      const keep = EXP1_ROUND_ALLOWANCE - b;
      betPreviewRow.innerHTML = `
        <span>남겨둔 콩: <strong>${formatWon(keep)}</strong></span>
        <span>적중 시 순증가: <strong class="win-num">+${formatWon(b * WIN_MULTIPLIER)}</strong></span>
        <span>실패 시 감소: <strong class="lose-num">-${formatWon(b)}</strong></span>
      `;
    } else {
      const pct = state.balance > 0 ? ((b / state.balance) * 100).toFixed(1) : "0.0";
      betPreviewRow.innerHTML = `
        <span>보유 콩 대비 비율: <strong>${pct}%</strong></span>
        <span>적중 시 순증가: <strong class="win-num">+${formatWon(b * WIN_MULTIPLIER)}</strong></span>
        <span>실패 시 감소: <strong class="lose-num">-${formatWon(b)}</strong></span>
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
    syncBetValue(Number(betSlider.value));
  });

  betNumber.addEventListener("input", () => {
    if (state.isRolling || state.roundFinished) return;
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
    outcomeBanner.className = "outcome-banner";
    outcomeBanner.textContent = "주사위 회전 중";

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
        outcomeBanner.textContent = `미투입 완료 (기본 콩 +15,000콩 적립)`;
      } else if (blockNet > 0) {
        stageCard.classList.add("win-state");
        outcomeBanner.className = "outcome-banner win";
        outcomeBanner.textContent = `3회 중 ${hitCount}회 적중 · 순증가 ${formatSignedWon(blockNet)} (기본 콩 포함 +${formatWon(15000 + blockNet)})`;
        window.launchConfetti(42);
      } else {
        stageCard.classList.add("lose-state");
        outcomeBanner.className = "outcome-banner lose";
        outcomeBanner.textContent = `3회 모두 미적중 · 감소 ${formatSignedWon(blockNet)} (잔여 기본 콩 +${formatWon(15000 + blockNet)})`;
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
            ? "미투입 완료 · 기본 콩 +5,000콩 적립"
            : "미투입 완료 · 관전 처리";
      } else if (hit) {
        stageCard.classList.add("win-state");
        outcomeBanner.className = "outcome-banner win";
        outcomeBanner.textContent = `적중 · 순증가 ${formatSignedWon(profit)}`;
        window.launchConfetti(36);
      } else {
        stageCard.classList.add("lose-state");
        outcomeBanner.className = "outcome-banner lose";
        if (state.experiment === "exp2" && state.balance <= 0) {
          state.balance = 0;
          state.isBankrupt = true;
          outcomeBanner.textContent = `콩 소진 · 전부 ${formatWon(bet)} 감소 (잔여 0콩)`;
        } else {
          outcomeBanner.textContent = `미적중 · 감소 -${formatWon(bet)}`;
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
      ? `${state.history.length}라운드 콩 소진`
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
        매 라운드 5,000콩 한도 대비 평균 투입 비율: <strong>${(avgPct * 100).toFixed(1)}%</strong><br />
        ${
          state.exp1Mode === "immediate"
            ? "즉각 확인 방식과 3라운드 묶음 방식 간 콩 투입 비율 차이 비교 권장"
            : "3라운드 묶음 확인 시 감소 체감 빈도 저하에 따른 투입 비율 변화 확인"
        }
      `;
    } else {
      insightBox.innerHTML = `
        <strong>실험 2 분석 (켈리 기준 최적 비율: 6.67%)</strong><br />
        보유 콩 대비 평균 투입 비율: <strong>${(avgPct * 100).toFixed(1)}%</strong><br />
        ${
          state.isBankrupt
            ? "양의 기댓값(+16.7%) 구조에서도 과도한 투입·전부 걸기로 인한 콩 소진 발생"
            : avgPct > 0.133
              ? "켈리 기준 2배(13.3%) 초과 구간: 장기 반복 시 음의 복리 성장 위험 구간"
              : "켈리 기준(6.67%) 부근의 안정적 콩 관리 달성"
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
        <span class="legend-line" style="background-color: #38bdf8;"></span>
        <span>${isExp1 ? "내 누적 콩" : "내 보유 콩"}</span>
      </span>
      <span class="legend-item">
        <span class="legend-line dashed"></span>
        <span>${isExp1 ? "미투입 기준선 (+5,000콩/R)" : "시작 기준선 (60,000콩)"}</span>
      </span>
      <span class="legend-item">
        <span class="legend-box" style="background-color: rgba(56, 189, 248, 0.25);"></span>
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
        return `<rect x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="3" fill="rgba(56, 189, 248, 0.22)">
          <title>${h.round}R 투입: ${(ratio * 100).toFixed(0)}% (${formatWon(h.bet)})</title>
        </rect>`;
      })
      .join("");

    const basePoly = baseline.map((v, i) => `${getX(i).toFixed(1)},${getY(v).toFixed(1)}`).join(" ");
    const mainPoly = points.map((v, i) => `${getX(i).toFixed(1)},${getY(v).toFixed(1)}`).join(" ");

    const circles = points
      .map(
        (v, i) =>
          `<circle cx="${getX(i).toFixed(1)}" cy="${getY(v).toFixed(1)}" r="4.5" fill="#38bdf8" stroke="#0f172a" stroke-width="2">
             <title>${i}R: ${formatWon(v)}</title>
           </circle>`
      )
      .join("");

    const xLabels = points
      .map(
        (_, i) =>
          `<text x="${getX(i).toFixed(1)}" y="${height - 10}" fill="#94a3b8" font-size="11" text-anchor="middle">${i}R</text>`
      )
      .join("");

    const midVal = Math.round(maxVal / 2 / 1000) * 1000;
    const yTicks = [0, midVal, Math.round(maxVal / 1000) * 1000];
    const gridLines = yTicks
      .map((val) => {
        const y = getY(val).toFixed(1);
        const label = val === 0 ? "0" : `${(val / 1000).toLocaleString("ko-KR")}천`;
        return `
          <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="rgba(148,163,184,0.14)" stroke-width="1" />
          <text x="${padL - 8}" y="${Number(y) + 4}" fill="#94a3b8" font-size="11" text-anchor="end">${label}</text>
        `;
      })
      .join("");

    wrap.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
        ${gridLines}
        ${bars}
        <polyline fill="none" stroke="#eab308" stroke-width="2" stroke-dasharray="6 5" opacity="0.8" points="${basePoly}" />
        <polyline fill="none" stroke="#38bdf8" stroke-width="3" stroke-linejoin="round" points="${mainPoly}" />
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
          h.bet === 0 ? "미투입 (0콩)" : h.hit ? `적중 (${formatSignedWon(h.profit)})` : `실패 (${formatSignedWon(h.profit)})`;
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
    value: 2500, // exp1: 콩 수량, exp2: 퍼센트(%)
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
  const simStatExtraLabel = document.getElementById("sim-stat-extra-label");
  const simStatExtra = document.getElementById("sim-stat-extra");
  const simProgressLabel = document.getElementById("sim-progress-label");
  const simListCount = document.getElementById("sim-list-count");
  const simResultsGrid = document.getElementById("sim-results-grid");
  const simCanvas = document.getElementById("sim-canvas");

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
      simRulePill.textContent = "라운드당 5,000콩 · 이월 불가";
      simAmountTitle.textContent = "2. 회당 투입 콩 고정";
      simSlider.min = "0";
      simSlider.max = "5000";
      simSlider.step = "500";
      simNumber.min = "0";
      simNumber.max = "5000";
      simNumber.step = "100";
      simUnitLabel.textContent = "콩";
      simStatExtraLabel.textContent = "최고 / 최저";
    } else {
      simTitleEl.textContent = "실험 2 시뮬레이션";
      simRulePill.textContent = "60,000콩 스타트 · 복리";
      simAmountTitle.textContent = "2. 회당 투입 비율 고정";
      simSlider.min = "0";
      simSlider.max = "100";
      simSlider.step = "0.5";
      simNumber.min = "0";
      simNumber.max = "100";
      simNumber.step = "0.1";
      simUnitLabel.textContent = "%";
      simStatExtraLabel.textContent = "최고 / 최저";
    }

    renderSimQuickButtons();
    syncSimValue(simState.value);
    updateSimFacesUI();
    resetSimResultsUI();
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
    simStatExtra.textContent = "-";
    simProgressLabel.textContent = "대기";
    simListCount.textContent = "0건";
    simResultsGrid.innerHTML = "";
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

  function drawSimHistogram(resultsSlice) {
    if (!simCanvas || resultsSlice.length === 0) return;
    const ctx = simCanvas.getContext("2d");
    const w = simCanvas.width;
    const h = simCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const padL = 22;
    const padR = 22;
    const padT = 22;
    const padB = 28;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    if (simState.experiment === "exp1") {
      const bet = simState.value;
      if (bet === 0) {
        const bw = 44;
        const bx = padL + plotW / 2 - bw / 2;
        ctx.fillStyle = "rgba(56, 189, 248, 0.72)";
        ctx.fillRect(bx, padT, bw, plotH);
        ctx.fillStyle = "#eab308";
        ctx.font = "600 11px Pretendard, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("6만 (100%)", padL + plotW / 2, h - 8);
        ctx.textAlign = "left";
        return;
      }

      // 실험 1: 적중 횟수 K = 0..12 (정확히 13개 막대 -> 종 모양 이항/정규분포)
      const minV = 60000 - TOTAL_ROUNDS * bet;
      const stepV = 3.5 * bet;
      const binCount = TOTAL_ROUNDS + 1;
      const bins = new Array(binCount).fill(0);

      for (let i = 0; i < resultsSlice.length; i++) {
        const k = Math.max(0, Math.min(TOTAL_ROUNDS, Math.round((resultsSlice[i] - minV) / stepV)));
        bins[k]++;
      }

      const maxBin = Math.max(1, ...bins);
      const barGap = 4;
      const barW = plotW / binCount - barGap;

      for (let k = 0; k < binCount; k++) {
        const val = minV + k * stepV;
        const bh = (bins[k] / maxBin) * plotH;
        const x = padL + k * (barW + barGap);
        const y = h - padB - bh;
        ctx.fillStyle = val > 60000 ? "rgba(34, 197, 94, 0.72)" : val < 60000 ? "rgba(56, 189, 248, 0.68)" : "rgba(148, 163, 184, 0.65)";
        ctx.fillRect(x, y, barW, bh);
      }

      // 이론적 정규분포 근사 곡선
      const nTotal = resultsSlice.length;
      const muK = TOTAL_ROUNDS * (1 / 3);
      const sigmaK = Math.sqrt(TOTAL_ROUNDS * (1 / 3) * (2 / 3));
      ctx.strokeStyle = "rgba(248, 250, 252, 0.78)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let px = 0; px <= 100; px++) {
        const kCont = (px / 100) * TOTAL_ROUNDS;
        const pdf =
          (1 / (sigmaK * Math.sqrt(2 * Math.PI))) *
          Math.exp(-0.5 * Math.pow((kCont - muK) / sigmaK, 2));
        const expectedCount = pdf * nTotal;
        const x = padL + (kCont + 0.5) * (barW + barGap) - barGap / 2;
        const y = Math.max(padT, h - padB - (expectedCount / maxBin) * plotH);
        if (px === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // 가로축 라벨 (k = 0, 3, 6, 9, 12)
      ctx.fillStyle = "#94a3b8";
      ctx.font = "500 10.5px Pretendard, sans-serif";
      ctx.textAlign = "center";
      [0, 3, 6, 9, 12].forEach((k) => {
        const cx = padL + (k + 0.5) * (barW + barGap) - barGap / 2;
        ctx.fillText(formatShortBean(minV + k * stepV), cx, h - 8);
      });

      // 60,000콩 기준선
      const kBase = (60000 - minV) / stepV;
      const baseX = padL + (kBase + 0.5) * (barW + barGap) - barGap / 2;
      ctx.strokeStyle = "#eab308";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(baseX, padT - 2);
      ctx.lineTo(baseX, h - padB);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#eab308";
      ctx.font = "600 10.5px Pretendard, sans-serif";
      ctx.fillText("기준 6만", Math.min(w - 30, Math.max(30, baseX)), padT - 7);

      ctx.fillStyle = "#94a3b8";
      ctx.textAlign = "left";
      ctx.fillText(`최대 ${maxBin}건`, padL, padT - 7);
      return;
    }

    // 실험 2: 44개 세밀한 구간 막대
    const sorted = [...resultsSlice].sort((a, b) => a - b);
    const p96 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.96))];
    const maxVal = Math.max(85000, Math.ceil((p96 * 1.08) / 10000) * 10000);
    const binCount = 44;
    const bins = new Array(binCount).fill(0);
    const binSize = maxVal / binCount;

    for (let i = 0; i < resultsSlice.length; i++) {
      const idx = Math.min(binCount - 1, Math.floor(resultsSlice[i] / binSize));
      bins[idx]++;
    }

    const maxBin = Math.max(1, ...bins);
    const barGap = 1.5;
    const barW = plotW / binCount - barGap;

    for (let i = 0; i < binCount; i++) {
      const bh = (bins[i] / maxBin) * plotH;
      const x = padL + i * (barW + barGap);
      const y = h - padB - bh;
      const binStart = i * binSize;
      ctx.fillStyle = binStart >= 60000 ? "rgba(34, 197, 94, 0.72)" : i === 0 ? "rgba(239, 68, 68, 0.75)" : "rgba(56, 189, 248, 0.68)";
      ctx.fillRect(x, y, barW, bh);
    }

    // 가로축 눈금 라벨 (5등분: 0%, 25%, 50%, 75%, 100%)
    ctx.fillStyle = "#94a3b8";
    ctx.font = "500 10.5px Pretendard, sans-serif";
    ctx.textAlign = "center";
    for (let t = 0; t <= 4; t++) {
      const ratio = t / 4;
      const tx = padL + ratio * plotW;
      ctx.fillText(formatShortBean(maxVal * ratio), tx, h - 8);
    }

    // 60,000콩 기준선
    const baseX = padL + (60000 / maxVal) * plotW;
    ctx.strokeStyle = "#eab308";
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(baseX, padT - 2);
    ctx.lineTo(baseX, h - padB);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#eab308";
    ctx.font = "600 10.5px Pretendard, sans-serif";
    ctx.fillText("기준 6만", Math.min(w - 30, Math.max(30, baseX)), padT - 7);

    ctx.fillStyle = "#94a3b8";
    ctx.textAlign = "left";
    ctx.fillText(`최대 ${maxBin}건`, padL, padT - 7);
  }

  function updateSimStatsDisplay(slice) {
    const n = slice.length;
    if (n === 0) return;

    let sum = 0;
    let above = 0;
    let zeroCount = 0;
    let minV = slice[0];
    let maxV = slice[0];

    for (let i = 0; i < n; i++) {
      const v = slice[i];
      sum += v;
      if (v > 60000) above++;
      if (v === 0) zeroCount++;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }

    const sorted = [...slice].sort((a, b) => a - b);
    const mid = Math.floor(n / 2);
    const med = n % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];

    simStatAvg.textContent = formatWon(sum / n);
    simStatMed.textContent = formatWon(med);
    simStatAbove.textContent = `${above} / ${n} (${((above / n) * 100).toFixed(1)}%)`;
    simStatExtra.textContent = `${formatWon(maxV)} / ${formatWon(minV)}`;

    if (simState.experiment === "exp2") {
      simListCount.textContent = `${n}건 (소진 ${zeroCount}건)`;
    } else {
      simListCount.textContent = `${n}건`;
    }
  }

  btnRunSim.addEventListener("click", () => {
    if (simState.faces.length !== 2) return;
    if (simState.rafId) {
      cancelAnimationFrame(simState.rafId);
      simState.rafId = null;
    }

    const total = simState.count;
    const allResults = new Array(total);
    for (let i = 0; i < total; i++) {
      allResults[i] = runSingleTrial();
    }

    simResultsGrid.innerHTML = "";
    let rendered = 0;
    const batchSize = Math.max(5, Math.ceil(total / 22)); // 약 22프레임(~0.35초)에 걸쳐 부드럽게 출력

    function step() {
      const end = Math.min(total, rendered + batchSize);
      const frag = document.createDocumentFragment();
      for (let i = rendered; i < end; i++) {
        const val = allResults[i];
        const chip = document.createElement("div");
        const cls = val === 0 ? "zero" : val > 60000 ? "above" : val < 60000 ? "below" : "";
        chip.className = `sim-chip ${cls}`;
        chip.innerHTML = `<span class="sim-chip-idx">#${i + 1}</span><span class="sim-chip-val">${formatWon(val)}</span>`;
        frag.appendChild(chip);
      }
      simResultsGrid.appendChild(frag);
      rendered = end;

      const slice = allResults.slice(0, rendered);
      updateSimStatsDisplay(slice);
      drawSimHistogram(slice);
      simProgressLabel.textContent = `${rendered} / ${total}`;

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
