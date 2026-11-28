/* ==========================================================================
   1. PURE GAME LOGIC & PERSISTENCE (No DOM manipulation)
   ========================================================================== */
const WIN_TARGET = 10;
const CHOICES = ["rock", "papper", "sissor"];
const STORAGE_KEY = "rps_career_stats_v1";
const COUNTER_MAP = {
    rock: "papper",
    papper: "sissor",
    sissor: "rock"
};

function createInitialMatchState(difficulty = "normal") {
    return {
        difficulty,
        humanTotal: 0,
        computerTotal: 0,
        currentStreak: 0,
        history: [],
        playerPickCounts: { rock: 0, papper: 0, sissor: 0 }
    };
}

function loadCareerStats() {
    const fallback = { bestStreak: 0, totalWins: 0, totalLosses: 0 };
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        return {
            bestStreak: Number.isFinite(parsed.bestStreak) ? Math.max(0, parsed.bestStreak) : 0,
            totalWins: Number.isFinite(parsed.totalWins) ? Math.max(0, parsed.totalWins) : 0,
            totalLosses: Number.isFinite(parsed.totalLosses) ? Math.max(0, parsed.totalLosses) : 0
        };
    } catch {
        return fallback;
    }
}

function saveCareerStats(stats) {
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
    } catch {
        // Ignore storage quota or privacy-mode errors
    }
}

function getMostFrequentChoice(counts) {
    let bestChoice = "rock";
    let maxCount = -1;
    for (const choice of CHOICES) {
        if (counts[choice] > maxCount) {
            maxCount = counts[choice];
            bestChoice = choice;
        }
    }
    return bestChoice;
}

function pickRandomChoice() {
    return CHOICES[Math.floor(Math.random() * CHOICES.length)];
}

function selectComputerChoice(difficulty, playerPickCounts) {
    if (difficulty === "hard") {
        const totalPicks = playerPickCounts.rock + playerPickCounts.papper + playerPickCounts.sissor;
        if (totalPicks > 0) {
            const frequent = getMostFrequentChoice(playerPickCounts);
            if (Math.random() < 0.8) {
                return COUNTER_MAP[frequent];
            }
        }
    }
    return pickRandomChoice();
}

function evaluateRound(humanChoice, computerChoice) {
    if (humanChoice === computerChoice) return "draw";
    if (COUNTER_MAP[computerChoice] === humanChoice) return "win";
    return "loss";
}

function applyRoundToState(match, career, humanChoice) {
    const computerChoice = selectComputerChoice(match.difficulty, match.playerPickCounts);
    const outcome = evaluateRound(humanChoice, computerChoice);

    const nextPickCounts = {
        ...match.playerPickCounts,
        [humanChoice]: match.playerPickCounts[humanChoice] + 1
    };

    let humanTotal = match.humanTotal;
    let computerTotal = match.computerTotal;
    let currentStreak = match.currentStreak;
    let bestStreak = career.bestStreak;

    if (outcome === "win") {
        humanTotal += 1;
        currentStreak += 1;
        if (currentStreak > bestStreak) {
            bestStreak = currentStreak;
        }
    } else if (outcome === "loss") {
        computerTotal += 1;
        currentStreak = 0;
    }

    const nextHistory = [
        { human: humanChoice, computer: computerChoice, outcome },
        ...match.history
    ].slice(0, 5);

    const nextMatch = {
        ...match,
        humanTotal,
        computerTotal,
        currentStreak,
        history: nextHistory,
        playerPickCounts: nextPickCounts
    };

    let nextCareer = { ...career, bestStreak };
    let matchWinner = null;

    if (humanTotal >= WIN_TARGET) {
        matchWinner = "human";
        nextCareer = { ...nextCareer, totalWins: nextCareer.totalWins + 1 };
    } else if (computerTotal >= WIN_TARGET) {
        matchWinner = "computer";
        nextCareer = { ...nextCareer, totalLosses: nextCareer.totalLosses + 1 };
    }

    return {
        nextMatch,
        nextCareer,
        roundResult: { humanChoice, computerChoice, outcome, matchWinner }
    };
}


/* ==========================================================================
   2. WEB AUDIO SYNTHESIZER (Melodious ringtone intro + SFX, no audio files)
   ========================================================================== */
const SoundFX = (() => {
    let ctx = null;
    let muted = false;

    function ensureContext() {
        if (muted) return null;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        if (!ctx) ctx = new AudioCtx();
        if (ctx.state === "suspended") {
            ctx.resume().catch(() => {});
        }
        return ctx;
    }

    function playTone(freq, duration, type = "sine", gainPeak = 0.075, delay = 0, slideToFreq = null) {
        const audio = ensureContext();
        if (!audio) return;

        const now = audio.currentTime + delay;
        const osc = audio.createOscillator();
        const gain = audio.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (slideToFreq) {
            osc.frequency.exponentialRampToValueAtTime(slideToFreq, now + duration);
        }

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        osc.connect(gain);
        gain.connect(audio.destination);

        osc.start(now);
        osc.stop(now + duration + 0.03);
    }

    return {
        setMuted(val) {
            muted = Boolean(val);
        },
        isMuted() {
            return muted;
        },
        ringtoneIntro() {
            const notes = [
                { freq: 523.25, dur: 0.28, delay: 0.00, slide: 526.0 },
                { freq: 659.25, dur: 0.28, delay: 0.14, slide: 662.0 },
                { freq: 783.99, dur: 0.30, delay: 0.28, slide: 788.0 },
                { freq: 987.77, dur: 0.32, delay: 0.42, slide: 992.0 },
                { freq: 1174.66, dur: 0.48, delay: 0.58, slide: 1170.0 }
            ];
            notes.forEach((n) => playTone(n.freq, n.dur, "sine", 0.065, n.delay, n.slide));
        },
        click() {
            playTone(587.33, 0.09, "sine", 0.055, 0, 622.25);
        },
        beat() {
            playTone(440.0, 0.10, "sine", 0.05, 0);
        },
        win() {
            playTone(523.25, 0.16, "sine", 0.075, 0);
            playTone(659.25, 0.16, "sine", 0.075, 0.11);
            playTone(783.99, 0.18, "sine", 0.075, 0.22);
            playTone(1046.50, 0.36, "sine", 0.08, 0.34);
        },
        lose() {
            playTone(392.00, 0.20, "sine", 0.06, 0, 369.99);
            playTone(329.63, 0.24, "sine", 0.06, 0.16, 293.66);
        },
        draw() {
            playTone(493.88, 0.14, "sine", 0.055, 0);
            playTone(587.33, 0.20, "sine", 0.055, 0.14);
        }
    };
})();


/* ==========================================================================
   3. UI CONTROLLER, MOOD STATE, ANIMATIONS & KEYBOARD
   ========================================================================== */
const CHOICE_META = {
    rock: { label: "Rock", icon: "🪨", image: "stone1.jpg" },
    papper: { label: "Paper", icon: "📄", image: "papper2.jpg" },
    sissor: { label: "Scissors", icon: "✂️", image: "sissor2.jpg" }
};

const body = document.querySelector(".body");
const confettiLayer = document.getElementById("confettiLayer");

let careerStats = loadCareerStats();
let matchState = createInitialMatchState("normal");
let currentScreen = "start"; // "start" | "about" | "game" | "end"
let isAnimatingRound = false;

function setMood(mood) {
    if (body) {
        body.setAttribute("data-mood", mood);
        body.classList.toggle("about-page-view", mood === "about");
    }
}

// --- Scroll Progress Bar ---
const progressBar = document.createElement("div");
progressBar.id = "scroll-progress";
progressBar.setAttribute("aria-hidden", "true");
document.documentElement.prepend(progressBar);

let progressFrame = 0;
const updateScrollProgress = () => {
    if (progressFrame) return;
    progressFrame = window.requestAnimationFrame(() => {
        const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
        const progress = scrollableHeight > 0 ? window.scrollY / scrollableHeight : 0;
        progressBar.style.transform = `scaleX(${Math.min(1, Math.max(0, progress))})`;
        progressFrame = 0;
    });
};

window.addEventListener("scroll", updateScrollProgress, { passive: true });
window.addEventListener("resize", updateScrollProgress);
updateScrollProgress();

// --- Scroll Reveal & 3D Tilt ---
const revealSelector = ".head, .center, .start, .title, .images, .points, .final, .head1, .head2, .first, .mid, .last, .borders, .pointh, .pointc, .final1, .start-controls, .about-panel, .history-panel";
const revealObserver = "IntersectionObserver" in window
    ? new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add("is-visible");
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.12 })
    : null;

const revealSections = () => {
    document.querySelectorAll(revealSelector).forEach((section) => {
        if (section.classList.contains("reveal")) return;
        const siblingIndex = section.parentElement
            ? Array.prototype.indexOf.call(section.parentElement.children, section)
            : 0;
        section.style.setProperty("--reveal-delay", `${Math.min(siblingIndex, 4) * 80}ms`);
        section.classList.add("reveal");
        if (revealObserver) {
            revealObserver.observe(section);
        } else {
            section.classList.add("is-visible");
        }
    });
};

function attachTiltCards() {
    document.querySelectorAll(".pointh, .pointc").forEach((card) => {
        card.addEventListener("pointermove", (e) => {
            const rect = card.getBoundingClientRect();
            const normX = (e.clientX - rect.left) / rect.width - 0.5;
            const normY = (e.clientY - rect.top) / rect.height - 0.5;
            const rotateY = (normX * 10).toFixed(2);
            const rotateX = (-normY * 10).toFixed(2);
            card.style.transform = `perspective(700px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px)`;
        });
        card.addEventListener("pointerleave", () => {
            card.style.transform = "";
        });
    });
}

function triggerConfetti(count = 36) {
    if (!confettiLayer) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    confettiLayer.innerHTML = "";

    for (let i = 0; i < count; i += 1) {
        const piece = document.createElement("span");
        piece.className = "confetti-piece";
        piece.style.left = `${Math.random() * 100}%`;
        piece.style.setProperty("--fall-duration", `${1200 + Math.random() * 1100}ms`);
        piece.style.setProperty("--fall-delay", `${Math.random() * 260}ms`);
        piece.style.setProperty("--drift-x", `${(Math.random() - 0.5) * 160}px`);
        piece.style.setProperty("--spin-deg", `${360 + Math.random() * 540}deg`);
        confettiLayer.appendChild(piece);
    }

    window.setTimeout(() => {
        confettiLayer.innerHTML = "";
    }, 2600);
}

function triggerOutcomeFeedback(outcome) {
    setMood(outcome);

    const flash = document.createElement("div");
    flash.className = `flash-overlay flash-overlay--${outcome}`;
    flash.setAttribute("aria-hidden", "true");
    body.appendChild(flash);
    window.setTimeout(() => flash.remove(), 600);

    body.classList.remove("shake-loss", "pulse-draw");
    const humanCard = document.querySelector(".pointh");
    const cpuCard = document.querySelector(".pointc");
    if (humanCard) humanCard.classList.remove("round-win-glow");
    if (cpuCard) cpuCard.classList.remove("round-win-glow");

    if (outcome === "win") {
        SoundFX.win();
        triggerConfetti(28);
        if (humanCard) humanCard.classList.add("round-win-glow");
    } else if (outcome === "loss") {
        SoundFX.lose();
        void body.offsetWidth;
        body.classList.add("shake-loss");
        if (cpuCard) cpuCard.classList.add("round-win-glow");
    } else {
        SoundFX.draw();
        void body.offsetWidth;
        body.classList.add("pulse-draw");
    }
}

function renderHistoryList() {
    const listEl = document.getElementById("roundHistoryList");
    if (!listEl) return;

    if (matchState.history.length === 0) {
        listEl.innerHTML = `<li class="history-empty">No rounds played yet. Pick Rock, Paper, or Scissors.</li>`;
        return;
    }

    listEl.innerHTML = matchState.history.map((entry) => {
        const h = CHOICE_META[entry.human];
        const c = CHOICE_META[entry.computer];
        const badgeClass = `history-badge--${entry.outcome}`;
        const badgeLabel = entry.outcome === "win" ? "Win" : entry.outcome === "loss" ? "Loss" : "Draw";
        return `
            <li class="history-item">
                <span class="history-matchup">
                    <span class="history-icon" aria-hidden="true">${h.icon}</span>
                    <span>${h.label}</span>
                    <span>vs</span>
                    <span class="history-icon" aria-hidden="true">${c.icon}</span>
                    <span>${c.label}</span>
                </span>
                <span class="history-badge ${badgeClass}">${badgeLabel}</span>
            </li>
        `;
    }).join("");
}

function syncStartScreenUI() {
    const bestEl = document.getElementById("statBestStreak");
    const winsEl = document.getElementById("statTotalWins");
    const lossesEl = document.getElementById("statTotalLosses");
    if (bestEl) bestEl.textContent = String(careerStats.bestStreak);
    if (winsEl) winsEl.textContent = String(careerStats.totalWins);
    if (lossesEl) lossesEl.textContent = String(careerStats.totalLosses);

    document.querySelectorAll(".diff-btn").forEach((btn) => {
        const active = btn.dataset.mode === matchState.difficulty;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
    });
}

function renderStartScreen() {
    currentScreen = "start";
    isAnimatingRound = false;
    matchState = createInitialMatchState(matchState.difficulty);
    setMood("idle");

    body.innerHTML = `
        <div class="head">
            <div class="header-nav-row">
                <button type="button" class="mute-toggle" id="muteToggle" aria-pressed="${SoundFX.isMuted()}" aria-label="Mute sound effects">
                    ${SoundFX.isMuted() ? "Sound: OFF" : "Sound: ON"}
                </button>
                <button type="button" class="about-nav-btn" id="aboutNavBtn" aria-label="Open About Us page">
                    About Us
                </button>
            </div>
            <div class="head1">Rock Paper Sissors Game</div>
            <div class="head2">(Get 10 Points To Win)</div>
        </div>
        <div class="center">
            <div class="first"></div>
            <div class="mid">VS</div>
            <div class="last"></div>
        </div>
        <section class="start-controls" aria-label="Difficulty and career stats">
            <div class="difficulty-selector" role="group" aria-label="Select difficulty mode">
                <button type="button" class="diff-btn" data-mode="easy" aria-pressed="false">Easy</button>
                <button type="button" class="diff-btn" data-mode="normal" aria-pressed="false">Normal</button>
                <button type="button" class="diff-btn" data-mode="hard" aria-pressed="false">Hard</button>
            </div>
            <div class="career-stats" id="startCareerStats">
                <div>Best Streak: <strong id="statBestStreak">0</strong></div>
                <div>Wins: <strong id="statTotalWins">0</strong></div>
                <div>Losses: <strong id="statTotalLosses">0</strong></div>
            </div>
        </section>
        <div class="start">
            <div role="button" tabindex="0" aria-label="Start game">
                START
            </div>
        </div>
        <div class="confetti-layer" id="confettiLayer" aria-hidden="true"></div>
    `;

    bindGlobalShellControls();
    syncStartScreenUI();
    bindStartScreenEvents();
    revealSections();
}

function renderAboutPage() {
    currentScreen = "about";
    isAnimatingRound = false;
    setMood("about");

    body.innerHTML = `
        <div class="head">
            <div class="header-nav-row">
                <button type="button" class="mute-toggle" id="muteToggle" aria-pressed="${SoundFX.isMuted()}" aria-label="Mute sound effects">
                    ${SoundFX.isMuted() ? "Sound: OFF" : "Sound: ON"}
                </button>
                <button type="button" class="about-nav-btn is-active" id="aboutNavBtn" aria-label="Back to Start screen">
                    Back to Game
                </button>
            </div>
            <div class="head1">About Us</div>
            <div class="head2">Rock Paper Sissors Game — First to 10 Points</div>
        </div>
        <section class="about-panel" id="aboutUsSection" aria-label="About us details">
            <h2 class="about-heading">How This Arena Works</h2>
            <p class="about-copy">
                Crafted with plain HTML, CSS, and JavaScript for snappy round-by-round play. Every match runs to 10 points with animated round reveals, synthesized chimes, keyboard shortcuts (R, P, S, and Enter), and automatic browser saving for your career stats.
            </p>
            <div class="about-highlights">
                <div class="about-card">
                    <h3>3 Difficulty Modes</h3>
                    <p>Switch between Easy, Normal, and Hard where the computer adapts to your most frequent picks.</p>
                </div>
                <div class="about-card">
                    <h3>Streak &amp; Record</h3>
                    <p>Your best win streak, total wins, and total losses stay saved locally in your browser.</p>
                </div>
                <div class="about-card">
                    <h3>Melodious Audio</h3>
                    <p>Soft Web Audio chimes accompany starts, round beats, wins, draws, and losses with instant mute control.</p>
                </div>
            </div>
            <div class="about-actions">
                <button type="button" class="re_button" id="backFromAboutBtn">Back to Start</button>
            </div>
        </section>
        <div class="confetti-layer" id="confettiLayer" aria-hidden="true"></div>
    `;

    bindGlobalShellControls();
    const backBtn = document.getElementById("backFromAboutBtn");
    if (backBtn) {
        backBtn.addEventListener("click", () => {
            SoundFX.click();
            renderStartScreen();
        });
    }
    revealSections();
}

function renderGameScreen() {
    currentScreen = "game";
    isAnimatingRound = false;
    matchState = createInitialMatchState(matchState.difficulty);
    setMood("playing");

    const modeLabel = matchState.difficulty.charAt(0).toUpperCase() + matchState.difficulty.slice(1);

    body.innerHTML = `
        <header>
            <div class="title">
                <div class="header-nav-row">
                    <button type="button" class="mute-toggle" id="muteToggle" aria-pressed="${SoundFX.isMuted()}" aria-label="Mute sound effects">
                        ${SoundFX.isMuted() ? "Sound: OFF" : "Sound: ON"}
                    </button>
                    <span class="mode-pill">Mode: ${modeLabel}</span>
                    <button type="button" class="about-nav-btn" id="aboutNavBtn" aria-label="Open About Us page">
                        About Us
                    </button>
                </div>
                <div>Rock Paper Sissors Game</div>
                <div class="title2">(Get 10 Points To Win)</div>
            </div>
        </header>
        <div class="images" role="group" aria-label="Choose Rock, Paper, or Scissors">
            <div class="borders" id="rock" role="button" tabindex="0" aria-label="Rock (Shortcut R)"></div>
            <div class="borders" id="papper" role="button" tabindex="0" aria-label="Paper (Shortcut P)"></div>
            <div class="borders" id="sissor" role="button" tabindex="0" aria-label="Scissors (Shortcut S)"></div>
        </div>
        <div class="countdown-banner" id="countdownBanner" aria-hidden="true"></div>
        <div class="duel-stage" id="duelStage" aria-label="Round choices comparison">
            <div class="duel-fighter">
                <span class="duel-label">You</span>
                <div class="duel-card duel-card--player" id="duelPlayerCard"></div>
                <span class="duel-move-name" id="duelPlayerName">—</span>
            </div>
            <div class="duel-vs">VS</div>
            <div class="duel-fighter">
                <span class="duel-label">Computer</span>
                <div class="duel-card duel-card--cpu" id="duelCpuCard"></div>
                <span class="duel-move-name" id="duelCpuName">—</span>
            </div>
        </div>
        <div class="points">
            <div class="pointh">
                <div class="name1">Human</div>
                <div class="num1">Score : 0</div>
                <div class="total1">Total : 0</div>
            </div>
            <div class="pointc">
                <div class="name2">Computer</div>
                <div class="num2">Score : 0</div>
                <div class="total2">Total : 0</div>
            </div>
        </div>
        <div class="final">
            <div class="final1" role="status" aria-live="polite">Pick Your Choice</div>
        </div>
        <section class="history-panel" aria-label="Last 5 rounds history">
            <div class="history-title">Last 5 Rounds</div>
            <ul class="history-list" id="roundHistoryList"></ul>
        </section>
        <div class="confetti-layer" id="confettiLayer" aria-hidden="true"></div>
    `;

    bindGlobalShellControls();
    renderHistoryList();
    attachTiltCards();
    revealSections();

    const choices = document.querySelectorAll(".borders");
    choices.forEach((choice) => {
        choice.addEventListener("click", () => {
            const humanChoice = choice.getAttribute("id");
            if (humanChoice) startRoundSequence(humanChoice);
        });
        choice.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                const humanChoice = choice.getAttribute("id");
                if (humanChoice) startRoundSequence(humanChoice);
            }
        });
    });
}

function renderEndScreen(winner) {
    currentScreen = "end";
    isAnimatingRound = false;
    setMood(winner === "human" ? "victory" : "defeat");

    const detail = winner === "human"
        ? "You Won! Enjoy Your Victory While It Lasts."
        : "I Won! May Be Luck Was't On Your Side.Try again If You Can?";

    body.innerHTML = `
        <div class="end-screen-wrap">
            <div class="mains">
                <div class="header-nav-row">
                    <button type="button" class="mute-toggle" id="muteToggle" aria-pressed="${SoundFX.isMuted()}" aria-label="Mute sound effects">
                        ${SoundFX.isMuted() ? "Sound: OFF" : "Sound: ON"}
                    </button>
                    <button type="button" class="about-nav-btn" id="aboutNavBtn" aria-label="Open About Us page">
                        About Us
                    </button>
                </div>
                <div class="end-title-box">Rock Paper Sissors Game</div>
            </div>
            <div class="last_points">
                <div class="last_pointh">
                    <div class="last_name1">Human</div>
                    <div class="last_total1">${matchState.humanTotal}</div>
                </div>
                <div class="last_pointc">
                    <div class="last_name2">Computer</div>
                    <div class="last_total2">${matchState.computerTotal}</div>
                </div>
            </div>
            <div class="information">
                <div class="information1" role="status" aria-live="polite">${detail}</div>
                <div class="end-stats">
                    <span>Best Streak: <strong>${careerStats.bestStreak}</strong></span>
                    <span>Total Wins: <strong>${careerStats.totalWins}</strong></span>
                    <span>Total Losses: <strong>${careerStats.totalLosses}</strong></span>
                </div>
            </div>
            <div class="restart">
                <div class="re_button" role="button" tabindex="0" aria-label="Play again">Play again</div>
            </div>
        </div>
        <div class="confetti-layer" id="confettiLayer" aria-hidden="true"></div>
    `;

    bindGlobalShellControls();

    if (winner === "human") {
        triggerConfetti(55);
    }

    const restartBtn = document.querySelector(".re_button");
    if (restartBtn) {
        restartBtn.addEventListener("click", () => {
            SoundFX.ringtoneIntro();
            renderGameScreen();
        });
        restartBtn.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                SoundFX.ringtoneIntro();
                renderGameScreen();
            }
        });
    }
}

function setChoiceButtonsLocked(locked) {
    document.querySelectorAll(".borders").forEach((el) => {
        el.classList.toggle("is-locked", locked);
        el.setAttribute("aria-disabled", String(locked));
    });
}

function sleep(ms) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return Promise.resolve();
    }
    return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function startRoundSequence(humanChoice) {
    if (isAnimatingRound || currentScreen !== "game") return;
    isAnimatingRound = true;
    setChoiceButtonsLocked(true);
    setMood("playing");
    SoundFX.click();

    const countdownEl = document.getElementById("countdownBanner");
    const duelStage = document.getElementById("duelStage");
    const playerCard = document.getElementById("duelPlayerCard");
    const cpuCard = document.getElementById("duelCpuCard");
    const playerNameEl = document.getElementById("duelPlayerName");
    const cpuNameEl = document.getElementById("duelCpuName");

    if (playerCard && cpuCard) {
        playerCard.classList.remove("is-revealed", "is-winner");
        cpuCard.classList.remove("is-revealed", "is-winner");
    }
    if (playerNameEl) playerNameEl.textContent = "…";
    if (cpuNameEl) cpuNameEl.textContent = "…";

    const beats = ["Rock...", "Paper...", "Scissors!"];
    for (const label of beats) {
        if (currentScreen !== "game") return;
        if (countdownEl) {
            countdownEl.textContent = label;
            countdownEl.classList.remove("is-active");
            void countdownEl.offsetWidth;
            countdownEl.classList.add("is-active");
        }
        SoundFX.beat();
        await sleep(230);
    }

    if (currentScreen !== "game") return;
    if (countdownEl) {
        countdownEl.textContent = "Reveal!";
        countdownEl.classList.add("is-active");
    }

    const { nextMatch, nextCareer, roundResult } = applyRoundToState(
        matchState,
        careerStats,
        humanChoice
    );
    matchState = nextMatch;
    careerStats = nextCareer;
    saveCareerStats(careerStats);

    const hMeta = CHOICE_META[roundResult.humanChoice];
    const cMeta = CHOICE_META[roundResult.computerChoice];

    if (duelStage) duelStage.classList.add("is-visible");
    if (playerCard && cpuCard && playerNameEl && cpuNameEl) {
        playerCard.style.backgroundImage = `url("${hMeta.image}")`;
        cpuCard.style.backgroundImage = `url("${cMeta.image}")`;
        playerNameEl.textContent = hMeta.label;
        cpuNameEl.textContent = cMeta.label;

        playerCard.classList.remove("is-revealed", "is-winner");
        cpuCard.classList.remove("is-revealed", "is-winner");
        void playerCard.offsetWidth;
        void cpuCard.offsetWidth;
        playerCard.classList.add("is-revealed");
        cpuCard.classList.add("is-revealed");

        if (roundResult.outcome === "win") playerCard.classList.add("is-winner");
        if (roundResult.outcome === "loss") cpuCard.classList.add("is-winner");
    }

    await sleep(340);
    if (currentScreen !== "game") return;

    const humanScoreEl = document.querySelector(".num1");
    const cpuScoreEl = document.querySelector(".num2");
    const totalHumanEl = document.querySelector(".total1");
    const totalCpuEl = document.querySelector(".total2");
    const resultTextEl = document.querySelector(".final1");

    if (totalHumanEl) totalHumanEl.textContent = "Total : " + matchState.humanTotal;
    if (totalCpuEl) totalCpuEl.textContent = "Total : " + matchState.computerTotal;

    if (resultTextEl) {
        resultTextEl.dataset.result = roundResult.outcome;
        if (roundResult.outcome === "win") {
            if (humanScoreEl) humanScoreEl.textContent = "Score : " + 1;
            if (cpuScoreEl) cpuScoreEl.textContent = "Score : " + 0;
            resultTextEl.textContent = `Wow! You Win.Your Choice Is ${roundResult.humanChoice} My Choice Is ${roundResult.computerChoice}`;
        } else if (roundResult.outcome === "loss") {
            if (humanScoreEl) humanScoreEl.textContent = "Score :" + 0;
            if (cpuScoreEl) cpuScoreEl.textContent = "Score : " + 1;
            resultTextEl.textContent = `You Lost.Try Again.Your Choice Is ${roundResult.humanChoice} My Choice Is ${roundResult.computerChoice}`;
        } else {
            if (humanScoreEl) humanScoreEl.textContent = "Score : " + 0;
            if (cpuScoreEl) cpuScoreEl.textContent = "Score : " + 0;
            resultTextEl.textContent = "It IS Draw.";
        }
    }

    renderHistoryList();
    triggerOutcomeFeedback(roundResult.outcome);

    if (roundResult.matchWinner) {
        await sleep(650);
        if (currentScreen === "game") {
            renderEndScreen(roundResult.matchWinner);
        }
        return;
    }

    isAnimatingRound = false;
    setChoiceButtonsLocked(false);
}

function bindStartScreenEvents() {
    const startBtn = document.querySelector(".start div");
    if (startBtn) {
        startBtn.addEventListener("click", () => {
            SoundFX.ringtoneIntro();
            renderGameScreen();
        });
        startBtn.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                SoundFX.ringtoneIntro();
                renderGameScreen();
            }
        });
    }

    document.querySelectorAll(".diff-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const mode = btn.dataset.mode;
            if (mode === "easy" || mode === "normal" || mode === "hard") {
                SoundFX.click();
                matchState = createInitialMatchState(mode);
                syncStartScreenUI();
            }
        });
    });
}

function bindGlobalShellControls() {
    const aboutBtn = document.getElementById("aboutNavBtn");
    if (aboutBtn) {
        aboutBtn.addEventListener("click", () => {
            SoundFX.click();
            if (currentScreen === "about") {
                renderStartScreen();
            } else {
                renderAboutPage();
            }
        });
    }

    const toggle = document.getElementById("muteToggle");
    if (!toggle) return;
    toggle.addEventListener("click", () => {
        const nextMuted = !SoundFX.isMuted();
        SoundFX.setMuted(nextMuted);
        toggle.setAttribute("aria-pressed", String(nextMuted));
        toggle.textContent = nextMuted ? "Sound: OFF" : "Sound: ON";
        if (!nextMuted) SoundFX.ringtoneIntro();
    });
}

// --- Keyboard Shortcuts (R, P, S, Enter) ---
window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target && e.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    const key = e.key.toLowerCase();

    if (currentScreen === "start" && e.key === "Enter") {
        e.preventDefault();
        SoundFX.ringtoneIntro();
        renderGameScreen();
        return;
    }

    if (currentScreen === "about" && e.key === "Enter") {
        e.preventDefault();
        SoundFX.click();
        renderStartScreen();
        return;
    }

    if (currentScreen === "end" && e.key === "Enter") {
        e.preventDefault();
        SoundFX.ringtoneIntro();
        renderGameScreen();
        return;
    }

    if (currentScreen === "game" && !isAnimatingRound) {
        if (key === "r") {
            e.preventDefault();
            startRoundSequence("rock");
        } else if (key === "p") {
            e.preventDefault();
            startRoundSequence("papper");
        } else if (key === "s") {
            e.preventDefault();
            startRoundSequence("sissor");
        }
    }
});

// Initial boot
setMood("idle");
bindGlobalShellControls();
syncStartScreenUI();
bindStartScreenEvents();
revealSections();
if ("MutationObserver" in window) {
    new MutationObserver(revealSections).observe(body, { childList: true, subtree: true });
}