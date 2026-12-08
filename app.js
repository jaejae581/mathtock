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
  const btnSoundToggle = document.getElementById("btn-sound-toggle");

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
  const hudBalanceSub = document.getElementById("hud-balance-sub");
  const hudTotalWon = document.getElementById("hud-total-won");
  const hudTotalLost = document.getElementById("hud-total-lost");
  const hudNetBet = document.getElementById("hud-net-bet");

  const stageCard = document.getElementById("stage-card");
  const stageBudgetChip = document.getElementById("stage-budget-chip");
  const diceArena = document.getElementById("dice-arena");
  const outcomeBanner = document.getElementById("outcome-banner");

  const faceButtons = document.querySelectorAll(".face-btn");
  const selectedFacesText = document.getElementById("selected-faces-text");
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
    return `${rounded.toLocaleString("ko-KR")}원`;
  }

  function formatSignedWon(num) {
    const rounded = Math.round(num);
    if (rounded > 0) return `+${rounded.toLocaleString("ko-KR")}원`;
    if (rounded < 0) return `-${Math.abs(rounded).toLocaleString("ko-KR")}원`;
    return "0원";
  }

  function showScreen(name) {
    Object.values(screens).forEach((s) => s.classList.remove("active"));
    screens[name].classList.add("active");
    if (name === "home") {
      btnHomeNav.classList.add("hidden");
    } else {
      btnHomeNav.classList.remove("hidden");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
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
    btn.addEventListener("click", () => openHelpModal(btn.dataset.help));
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

  // ==================== 사운드 & 네비게이션 ====================
  btnSoundToggle.addEventListener("click", () => {
    const on = window.SoundFX.toggle();
    btnSoundToggle.textContent = on ? "🔊 소리 켜짐" : "🔇 소리 꺼짐";
  });

  btnHomeNav.addEventListener("click", () => {
    showScreen("home");
  });

  document.getElementById("btn-choose-exp1").addEventListener("click", () => {
    showScreen("exp1Mode");
  });

  document.getElementById("btn-choose-exp2").addEventListener("click", () => {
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

    // 무대 초기화
    stageCard.classList.remove("win-state", "lose-state");
    outcomeBanner.className = "outcome-banner";
    outcomeBanner.textContent = bundled
      ? `라운드 ${state.round}~${state.round + 2}에 적용할 눈금 2개와 회당 베팅액을 정하세요!`
      : "눈금 2개와 베팅 금액을 정한 뒤 주사위를 굴려보세요!";

    // 주사위 생성 (즉각/실험2: 1개, 묶음: 3개)
    diceArena.innerHTML = "";
    state.diceUnits = [];
    if (bundled) {
      for (let i = 0; i < 3; i++) {
        const unit = window.createDiceUnit(`라운드 ${state.round + i}`);
        diceArena.appendChild(unit);
        state.diceUnits.push(unit);
      }
    } else {
      const unit = window.createDiceUnit(`라운드 ${state.round}`);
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
      ? "2. 회당 베팅 금액 결정 (3라운드 동일 적용)"
      : "2. 베팅 금액 결정";

    renderQuickBetButtons(maxBet);
    syncBetValue(state.betAmount);
    updateFaceButtonsUI();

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
        state.experiment === "exp1" ? "실험 1 · 즉각 결과 확인" : "실험 2 · 60,000원 스타트";
    }

    if (state.experiment === "exp1") {
      hudBalanceLabel.textContent = "현재 누적 자산";
      hudBalanceSub.textContent = "안 건 돈 + 딴 돈 합계 (이월 불가)";
      stageBudgetChip.textContent = bundled
        ? "이번 3라운드 한도: 회당 5,000원 (총 15,000원)"
        : "이번 라운드 베팅 가능: 최대 5,000원";
    } else {
      hudBalanceLabel.textContent = "현재 보유 자금";
      hudBalanceSub.textContent = "초기 60,000원 대비 실시간 반영";
      stageBudgetChip.textContent = `현재 베팅 가능 최대: ${formatWon(getMaxBet())}`;
    }

    hudBalance.textContent = formatWon(state.balance);
    hudTotalWon.textContent = `+${formatWon(state.totalWon)}`;
    hudTotalLost.textContent = `-${formatWon(state.totalLost)}`;
    const net = state.totalWon - state.totalLost;
    hudNetBet.textContent = `베팅 순손익: ${formatSignedWon(net)}`;
  }

  function renderQuickBetButtons(maxBet) {
    quickBetRow.innerHTML = "";
    const presets =
      state.experiment === "exp1"
        ? [
            { label: "0원 (안 걸기)", val: 0 },
            { label: "1,000원", val: 1000 },
            { label: "2,500원 (절반)", val: 2500 },
            { label: "5,000원 (최대)", val: 5000 },
          ]
        : [
            { label: "0원", val: 0 },
            { label: "5%", val: Math.round((maxBet * 0.05) / 100) * 100 },
            { label: "10%", val: Math.round((maxBet * 0.1) / 100) * 100 },
            { label: "25%", val: Math.round((maxBet * 0.25) / 100) * 100 },
            { label: "50%", val: Math.round((maxBet * 0.5) / 100) * 100 },
            { label: "올인 (100%)", val: maxBet, danger: true },
          ];

    presets.forEach((p) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `quick-bet-btn${p.danger ? " danger" : ""}`;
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
    updateBetPreview();
  }

  function updateBetPreview() {
    const b = state.betAmount;
    if (isBundled()) {
      const unbetTotal = (EXP1_ROUND_ALLOWANCE - b) * 3;
      const win1 = b * WIN_MULTIPLIER - b * 2;
      const win3 = b * WIN_MULTIPLIER * 3;
      betPreviewRow.innerHTML = `
        <span>안 걸고 지키는 돈: <strong>${formatWon(unbetTotal)}</strong></span>
        <span>3번 중 1번 적중 시: <strong class="win-num">${formatSignedWon(win1)}</strong></span>
        <span>3번 모두 적중 시: <strong class="win-num">${formatSignedWon(win3)}</strong></span>
        <span>모두 실패 시: <strong class="lose-num">${formatSignedWon(-b * 3)}</strong></span>
      `;
    } else if (state.experiment === "exp1") {
      const keep = EXP1_ROUND_ALLOWANCE - b;
      betPreviewRow.innerHTML = `
        <span>안 걸고 지키는 돈: <strong>${formatWon(keep)}</strong></span>
        <span>적중 시 순수익: <strong class="win-num">+${formatWon(b * WIN_MULTIPLIER)}</strong> (이번 라운드 +${formatWon(keep + b * (1 + WIN_MULTIPLIER))})</span>
        <span>실패 시 손실: <strong class="lose-num">-${formatWon(b)}</strong></span>
      `;
    } else {
      const pct = state.balance > 0 ? ((b / state.balance) * 100).toFixed(1) : "0.0";
      betPreviewRow.innerHTML = `
        <span>현재 자산 대비 비율: <strong>${pct}%</strong></span>
        <span>적중 시: <strong class="win-num">+${formatWon(b * WIN_MULTIPLIER)}</strong></span>
        <span>실패 시: <strong class="lose-num">-${formatWon(b)}</strong></span>
      `;
    }
  }

  // ==================== 눈금 2개 선택 ====================
  function updateFaceButtonsUI() {
    faceButtons.forEach((btn) => {
      const face = Number(btn.dataset.face);
      btn.classList.toggle("selected", state.selectedFaces.includes(face));
    });
    if (state.selectedFaces.length === 0) {
      selectedFacesText.textContent = "선택됨: 없음 (2개를 고르세요)";
    } else if (state.selectedFaces.length === 1) {
      selectedFacesText.textContent = `선택됨: [${state.selectedFaces[0]}] — 1개 더 고르세요`;
    } else {
      const sorted = [...state.selectedFaces].sort((a, b) => a - b);
      selectedFacesText.textContent = `선택됨: [${sorted.join(", ")}] (당첨 확률 33.3%)`;
    }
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
    outcomeBanner.textContent = "🎲 주사위가 힘차게 구르고 있습니다...";
    window.SoundFX.playRoll();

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
        const badge = unit.querySelector(".dice-result-badge");
        const profit = bet === 0 ? 0 : hit ? bet * WIN_MULTIPLIER : -bet;

        if (hit) {
          hitCount++;
          unit.classList.add("hit");
          badge.className = "dice-result-badge hit";
          badge.textContent = bet > 0 ? `적중! (${rolled}) +${formatWon(profit)}` : `적중 (${rolled})`;
        } else {
          unit.classList.add("miss");
          badge.className = "dice-result-badge miss";
          badge.textContent = bet > 0 ? `실패 (${rolled}) -${formatWon(bet)}` : `미적중 (${rolled})`;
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
        outcomeBanner.textContent = `이번 3라운드는 베팅 없이 기본금 15,000원을 안전하게 모았습니다!`;
      } else if (blockNet > 0) {
        stageCard.classList.add("win-state");
        outcomeBanner.className = "outcome-banner win";
        outcomeBanner.textContent = `🎉 3번 중 ${hitCount}번 적중! 베팅 순수익 ${formatSignedWon(blockNet)} (기본금 포함 총 +${formatWon(15000 + blockNet)})`;
        window.SoundFX.playWin();
        window.launchConfetti(42);
      } else {
        stageCard.classList.add("lose-state");
        outcomeBanner.className = "outcome-banner lose";
        outcomeBanner.textContent = `😢 3번 모두 빗나갔습니다... 베팅 손실 ${formatSignedWon(blockNet)} (남은 기본금 +${formatWon(15000 + blockNet)})`;
        window.SoundFX.playLose();
      }
    } else {
      // 단일 라운드 (실험 1 즉각 or 실험 2)
      const rolled = 1 + Math.floor(Math.random() * 6);
      await window.rollDiceUnit(state.diceUnits[0], rolled, 0);

      const hit = chosen.includes(rolled);
      const unit = state.diceUnits[0];
      const badge = unit.querySelector(".dice-result-badge");
      const profit = bet === 0 ? 0 : hit ? bet * WIN_MULTIPLIER : -bet;
      const maxBudget = getMaxBet();

      if (hit) {
        unit.classList.add("hit");
        badge.className = "dice-result-badge hit";
        badge.textContent = `눈금 ${rolled} 적중!`;
      } else {
        unit.classList.add("miss");
        badge.className = "dice-result-badge miss";
        badge.textContent = `눈금 ${rolled} (미적중)`;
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
            ? `베팅하지 않고 이번 라운드 5,000원을 그대로 저축했습니다! (나온 눈금: ${rolled})`
            : `이번 라운드는 베팅하지 않고 쉬어갔습니다. (나온 눈금: ${rolled})`;
      } else if (hit) {
        stageCard.classList.add("win-state");
        outcomeBanner.className = "outcome-banner win";
        outcomeBanner.textContent = `🎉 대성공! 눈금 ${rolled} 적중으로 ${formatSignedWon(profit)}을 벌었습니다!`;
        window.SoundFX.playWin();
        window.launchConfetti(36);
      } else {
        stageCard.classList.add("lose-state");
        outcomeBanner.className = "outcome-banner lose";
        if (state.experiment === "exp2" && state.balance <= 0) {
          state.balance = 0;
          state.isBankrupt = true;
          outcomeBanner.textContent = `💥 파산! 눈금 ${rolled}이 나와 전 재산(${formatWon(bet)})을 잃고 0원이 되었습니다...`;
          window.SoundFX.playBankrupt();
        } else {
          outcomeBanner.textContent = `😢 아쉽네요! 눈금 ${rolled}이 나와 ${formatWon(bet)}을 잃었습니다.`;
          window.SoundFX.playLose();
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
    btnNextRound.textContent = isLast ? "최종 결과 보기 →" : "다음 라운드로 →";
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
      ? `${state.history.length}라운드 만에 파산했습니다 💥`
      : "12라운드 실험 완료!";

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
        <strong>🔍 실험 1 분석 (${modeText})</strong><br />
        매 라운드 5,000원 한도 대비 평균 <strong>${(avgPct * 100).toFixed(1)}%</strong>를 베팅하셨습니다.
        이 게임은 기댓값이 +16.7%이므로 이론상 100% 베팅 시 평균 70,000원을 기대할 수 있습니다.
        ${
          state.exp1Mode === "immediate"
            ? "매번 실패를 직접 목격할 때 손실회피가 강해져 베팅액이 줄어드는지, 3라운드 묶음 모드와 직접 비교해 보세요!"
            : "3라운드를 묶어서 보니 1~2번 져도 나머지 라운드에서 만회할 수 있다는 심리적 여유가 생기지 않았나요? 즉각 확인 모드와 비교해 보세요!"
        }
      `;
    } else {
      insightBox.innerHTML = `
        <strong>🔍 실험 2 분석 (켈리 기준 최적 비율: 6.67%)</strong><br />
        보유 자금 대비 평균 <strong>${(avgPct * 100).toFixed(1)}%</strong>를 베팅하셨습니다.
        ${
          state.isBankrupt
            ? "기댓값이 +16.7%로 유리한 게임이었지만, 과도한 베팅(또는 올인)으로 인해 66.7%의 실패 확률을 견디지 못하고 파산했습니다. 이것이 바로 '에르고딕성 붕괴'와 올인의 위험성입니다!"
            : avgPct > 0.133
              ? "켈리 기준의 2배(13.3%)를 넘는 공격적인 베팅을 하셨습니다. 이번엔 운 좋게 생존했더라도, 장기 반복 시 복리 성장률이 마이너스로 떨어질 위험이 큽니다."
              : "켈리 기준(6.67%) 주변에서 안정적으로 자금을 관리하셨습니다! 살아남아야 복리의 마법이 작동합니다."
        }
      `;
    }

    renderResultChart();
    renderHistoryTable();
  }

  function renderResultChart() {
    const wrap = document.getElementById("result-chart-wrap");
    const points = [state.experiment === "exp1" ? 0 : EXP2_START_BALANCE];
    state.history.forEach((h) => points.push(h.balanceAfter));

    const width = 760;
    const height = 240;
    const padL = 62;
    const padR = 24;
    const padT = 22;
    const padB = 34;

    const maxVal = Math.max(65000, ...points) * 1.08;
    const minVal = Math.min(0, ...points);
    const span = Math.max(1000, maxVal - minVal);

    const xStep = (width - padL - padR) / Math.max(1, points.length - 1);
    const getX = (i) => padL + i * xStep;
    const getY = (v) => padT + ((maxVal - v) / span) * (height - padT - padB);

    const baseLineY = getY(60000);
    const polyPoints = points.map((v, i) => `${getX(i).toFixed(1)},${getY(v).toFixed(1)}`).join(" ");

    const circles = points
      .map(
        (v, i) =>
          `<circle cx="${getX(i).toFixed(1)}" cy="${getY(v).toFixed(1)}" r="4.5" fill="#38bdf8" stroke="#0f172a" stroke-width="2">
             <title>${i}라운드: ${formatWon(v)}</title>
           </circle>`
      )
      .join("");

    const xLabels = points
      .map(
        (_, i) =>
          `<text x="${getX(i).toFixed(1)}" y="${height - 10}" fill="#94a3b8" font-size="11" text-anchor="middle">${i}R</text>`
      )
      .join("");

    wrap.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
        <line x1="${padL}" y1="${baseLineY.toFixed(1)}" x2="${width - padR}" y2="${baseLineY.toFixed(1)}"
              stroke="#facc15" stroke-width="1.5" stroke-dasharray="5 5" opacity="0.65" />
        <text x="${padL - 8}" y="${baseLineY.toFixed(1) + 4}" fill="#facc15" font-size="11" text-anchor="end">6만</text>
        <text x="${padL - 8}" y="${getY(maxVal) + 12}" fill="#94a3b8" font-size="11" text-anchor="end">${Math.round(maxVal / 1000)}천</text>
        <text x="${padL - 8}" y="${getY(0) + 4}" fill="#94a3b8" font-size="11" text-anchor="end">0</text>
        <polyline fill="none" stroke="#38bdf8" stroke-width="3" stroke-linejoin="round" points="${polyPoints}" />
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
          h.bet === 0 ? "무베팅 (0원)" : h.hit ? `적중 (${formatSignedWon(h.profit)})` : `실패 (${formatSignedWon(h.profit)})`;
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
