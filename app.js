const MAX_CHAMBERS = 6;

const chambers = [...document.querySelectorAll(".chamber")];
const cylinder = document.querySelector("#cylinder");
const cylinderWrap = document.querySelector("#cylinderWrap");
const probabilityValue = document.querySelector("#probabilityValue");
const primaryButton = document.querySelector("#primaryButton");
const primaryButtonText = document.querySelector("#primaryButtonText");
const soundButton = document.querySelector("#soundButton");
const resultOverlay = document.querySelector("#resultOverlay");
const resultKicker = document.querySelector("#resultKicker");
const resultTitle = document.querySelector("#resultTitle");
const resultText = document.querySelector("#resultText");
const roundInsertAudio = new Audio("assets/round-insert.mp3");
roundInsertAudio.preload = "auto";
roundInsertAudio.volume = 0.8;

let phase = "setup";
let loadedChambers = new Set();
let soundEnabled = true;
let audioContext;
let isAnimating = false;
let spinTimer;

function vibrate(pattern) {
  if ("vibrate" in navigator) navigator.vibrate(pattern);
}

function getAudioContext() {
  if (!audioContext) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioContext = new AudioContext();
  }
  return audioContext;
}

function playClick() {
  if (!soundEnabled) return;
  const context = getAudioContext();
  if (!context) return;

  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = "triangle";
  oscillator.frequency.setValueAtTime(145, context.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(90, context.currentTime + 0.06);
  gain.gain.setValueAtTime(0.12, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.07);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.07);
}

function playRoundInsert() {
  if (!soundEnabled) return;
  roundInsertAudio.currentTime = 0;
  roundInsertAudio.play().catch(() => {
    // Alcuni browser possono bloccare l'audio finché non ricevono un gesto esplicito.
  });
}

function playCylinderSpin() {
  if (!soundEnabled) return;
  const context = getAudioContext();
  if (!context) return;

  const startTime = context.currentTime;
  const clickTimes = [0, 0.055, 0.11, 0.17, 0.235, 0.31, 0.395, 0.49, 0.6, 0.73, 0.88];

  clickTimes.forEach((delay, index) => {
    const duration = 0.022;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const data = buffer.getChannelData(0);

    for (let sample = 0; sample < data.length; sample += 1) {
      const decay = 1 - sample / data.length;
      data[sample] = (Math.random() * 2 - 1) * decay;
    }

    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    const time = startTime + delay;

    filter.type = "bandpass";
    filter.frequency.value = 1700 - index * 45;
    filter.Q.value = 2.8;
    gain.gain.setValueAtTime(0.15, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    source.buffer = buffer;
    source.connect(filter).connect(gain).connect(context.destination);
    source.start(time);
    source.stop(time + duration);
  });

}

function playEmpty() {
  if (!soundEnabled) return;
  const context = getAudioContext();
  if (!context) return;

  const startTime = context.currentTime;
  const duration = 0.045;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
  const data = buffer.getChannelData(0);

  for (let sample = 0; sample < data.length; sample += 1) {
    const decay = Math.pow(1 - sample / data.length, 5);
    data[sample] = (Math.random() * 2 - 1) * decay;
  }

  const snap = context.createBufferSource();
  const snapFilter = context.createBiquadFilter();
  const snapGain = context.createGain();
  snapFilter.type = "highpass";
  snapFilter.frequency.value = 1350;
  snapGain.gain.setValueAtTime(0.34, startTime);
  snapGain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
  snap.buffer = buffer;
  snap.connect(snapFilter).connect(snapGain).connect(context.destination);
  snap.start(startTime);
  snap.stop(startTime + duration);

  [
    { frequency: 520, volume: 0.15, delay: 0 },
    { frequency: 240, volume: 0.11, delay: 0.018 },
  ].forEach(({ frequency, volume, delay }) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const time = startTime + delay;
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(frequency, time);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.58, time + 0.055);
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.065);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(time);
    oscillator.stop(time + 0.07);
  });
}

function playBang() {
  if (!soundEnabled) return;
  const context = getAudioContext();
  if (!context) return;

  const duration = 0.65;
  const buffer = context.createBuffer(1, context.sampleRate * duration, context.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < data.length; i += 1) {
    const decay = Math.pow(1 - i / data.length, 3.2);
    data[i] = (Math.random() * 2 - 1) * decay;
  }

  const source = context.createBufferSource();
  const gain = context.createGain();
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(1100, context.currentTime);
  filter.frequency.exponentialRampToValueAtTime(180, context.currentTime + duration);
  gain.gain.setValueAtTime(0.72, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
  source.buffer = buffer;
  source.connect(filter).connect(gain).connect(context.destination);
  source.start();
}

function secureRandomIndex(length) {
  if (window.crypto?.getRandomValues) {
    const limit = Math.floor(0x100000000 / length) * length;
    const values = new Uint32Array(1);
    do window.crypto.getRandomValues(values);
    while (values[0] >= limit);
    return values[0] % length;
  }
  return Math.floor(Math.random() * length);
}

function updateSetupUi() {
  const count = loadedChambers.size;
  probabilityValue.textContent = `${Math.round((count / MAX_CHAMBERS) * 100)}%`;
  primaryButton.disabled = count === 0;
}

function toggleChamber(event) {
  if (phase !== "setup" || isAnimating) return;

  const chamber = event.currentTarget;
  const index = Number(chamber.dataset.index);
  const wasLoaded = loadedChambers.has(index);

  if (wasLoaded) {
    loadedChambers.delete(index);
    chamber.classList.remove("loaded");
    playClick();
  } else {
    loadedChambers.add(index);
    chamber.classList.add("loaded");
    playRoundInsert();
  }

  chamber.setAttribute("aria-label", `Camera ${index + 1}, ${wasLoaded ? "vuota" : "carica"}`);
  vibrate(18);
  updateSetupUi();
}

function startGame() {
  if (loadedChambers.size === 0 || isAnimating) return;

  phase = "playing";
  isAnimating = true;

  primaryButtonText.textContent = "Attendi...";
  primaryButton.disabled = true;

  chambers.forEach((chamber) => {
    chamber.classList.add("concealed");
    chamber.disabled = true;
    chamber.setAttribute("aria-label", "Camera nascosta");
  });

  playClick();
  playCylinderSpin();
  document.body.classList.add("is-spinning");
  cylinder.classList.add("spinning");
  spinTimer = setTimeout(() => {
    document.body.classList.remove("is-spinning");
    cylinder.classList.remove("spinning");
    primaryButtonText.textContent = "Spara";
    primaryButton.disabled = false;
    isAnimating = false;
  }, 1050);
}

function fire() {
  if (phase !== "playing" || isAnimating) return;

  isAnimating = true;
  primaryButton.disabled = true;
  const isBang = loadedChambers.has(secureRandomIndex(MAX_CHAMBERS));
  const firingChamber = chambers[0];
  firingChamber.classList.add("used");

  cylinderWrap.classList.add("shake");
  setTimeout(() => cylinderWrap.classList.remove("shake"), 450);

  if (isBang) {
    playBang();
    vibrate([90, 35, 140]);
    setTimeout(() => showResult(true), 280);
  } else {
    playEmpty();
    vibrate(35);
    setTimeout(() => showResult(false), 380);
  }
}

function showResult(isBang) {
  resultOverlay.classList.toggle("bang", isBang);
  resultKicker.textContent = isBang ? "Colpo esploso" : "Camera vuota";
  resultTitle.textContent = isBang ? "Bang!" : "Click";
  resultText.textContent = isBang
    ? "Il proiettile è partito."
    : "Colpo a salve.";
  resultOverlay.classList.add("visible");
  resultOverlay.setAttribute("aria-hidden", "false");
  resultOverlay.focus();
}

function closeResult() {
  resultOverlay.classList.remove("visible");
  resultOverlay.setAttribute("aria-hidden", "true");

  setTimeout(resetGame, 300);
}

function resetGame() {
  clearTimeout(spinTimer);
  spinTimer = undefined;

  phase = "setup";
  loadedChambers = new Set();
  isAnimating = false;

  resultOverlay.classList.remove("visible", "bang");
  resultOverlay.setAttribute("aria-hidden", "true");
  document.body.classList.remove("is-spinning");
  cylinder.classList.remove("spinning");
  primaryButtonText.textContent = "Carica";

  chambers.forEach((chamber, index) => {
    chamber.disabled = false;
    chamber.classList.remove("loaded", "concealed", "used");
    chamber.setAttribute("aria-label", `Camera ${index + 1}, vuota`);
  });

  updateSetupUi();
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  soundButton.setAttribute("aria-pressed", String(soundEnabled));
  soundButton.setAttribute("aria-label", soundEnabled ? "Disattiva suoni" : "Attiva suoni");
  if (!soundEnabled) {
    roundInsertAudio.pause();
    roundInsertAudio.currentTime = 0;
  }
  if (soundEnabled) playClick();
}

chambers.forEach((chamber) => chamber.addEventListener("click", toggleChamber));
primaryButton.addEventListener("click", () => {
  if (phase === "setup") startGame();
  else fire();
});
resultOverlay.addEventListener("click", closeResult);
soundButton.addEventListener("click", toggleSound);

document.addEventListener("keydown", (event) => {
  if (event.code === "Space" && phase === "playing" && !resultOverlay.classList.contains("visible")) {
    event.preventDefault();
    fire();
  }
  if (
    ["Escape", "Enter", "Space"].includes(event.code) &&
    resultOverlay.classList.contains("visible")
  ) {
    event.preventDefault();
    closeResult();
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {
      // L'app resta comunque utilizzabile anche se la cache offline non è disponibile.
    });
  });
}

updateSetupUi();
