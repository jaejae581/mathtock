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
})();
