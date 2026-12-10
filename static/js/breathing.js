const durationSelect = document.querySelector("#session-duration");
const breathVisual = document.querySelector("#breath-visual");
const breathStage = document.querySelector("#breath-stage");
const breathStageCount = document.querySelector("#breath-stage-count");
const breathCount = document.querySelector("#breath-count");
const breathGuidance = document.querySelector("#breath-guidance");
const startButton = document.querySelector("#breath-start");
const pauseButton = document.querySelector("#breath-pause");
const breathMessage = document.querySelector("#breath-message");
const completedCount = document.querySelector("#completed-count");
const stages = [
  { name: "Inhale", seconds: 4, guidance: "Breathe in gently, only as much as feels comfortable." },
  { name: "Hold", seconds: 4, guidance: "Pause softly. You can skip the hold if it does not feel right." },
  { name: "Exhale", seconds: 6, guidance: "Let the breath out slowly, without forcing it." },
];
let remainingSeconds = Number(durationSelect.value) * 60;
let currentStageIndex = -1;
let stageSecondsLeft = 0;
let timerId = null;
let sessionStarted = false;

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remainder = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainder}`;
}

function updateTimerDisplay() {
  breathCount.textContent = formatTime(remainingSeconds);
}

function showStage(index) {
  currentStageIndex = index;
  const stage = stages[index];
  stageSecondsLeft = stage.seconds;
  breathStage.textContent = stage.name;
  breathStageCount.textContent = `${stageSecondsLeft} seconds`;
  breathGuidance.textContent = stage.guidance;
  breathVisual.dataset.stage = stage.name.toLowerCase();
}

function startSession() {
  if (timerId) return;
  if (remainingSeconds <= 0) resetSession();
  if (!sessionStarted) {
    sessionStarted = true;
    showStage(0);
    breathMessage.textContent = "Follow your own comfort. You can pause or reset at any time.";
  }
  startButton.textContent = "Resume";
  pauseButton.disabled = false;
  timerId = window.setInterval(() => {
    remainingSeconds -= 1;
    stageSecondsLeft -= 1;
    updateTimerDisplay();
    if (remainingSeconds <= 0) {
      completeSession();
      return;
    }
    if (stageSecondsLeft <= 0) showStage((currentStageIndex + 1) % stages.length);
    else breathStageCount.textContent = `${stageSecondsLeft} seconds`;
  }, 1000);
}

function pauseSession() {
  if (timerId) window.clearInterval(timerId);
  timerId = null;
  pauseButton.disabled = true;
  startButton.textContent = "Resume";
  if (sessionStarted) breathMessage.textContent = "Paused. Continue whenever you feel ready.";
}

async function completeSession() {
  pauseSession();
  remainingSeconds = 0;
  updateTimerDisplay();
  breathStage.textContent = "Session complete";
  breathStageCount.textContent = "Well done";
  breathGuidance.textContent = "Take a moment to notice how you feel, then return to your day at your own pace.";
  breathVisual.dataset.stage = "complete";
  startButton.textContent = "Start again";
  sessionStarted = false;
  try {
    const result = await window.HappinessApi.request("/api/breathing-sessions", {
      method: "POST",
      body: JSON.stringify({ duration_minutes: Number(durationSelect.value) }),
    });
    completedCount.textContent = String(result.count);
    breathMessage.textContent = "Breathing session completed.";
  } catch (error) {
    completedCount.textContent = "—";
    breathMessage.textContent = `Session completed, but its count could not be saved: ${error.message}`;
    console.error(error);
  }
}

function resetSession() {
  if (timerId) window.clearInterval(timerId);
  timerId = null;
  remainingSeconds = Number(durationSelect.value) * 60;
  currentStageIndex = -1;
  stageSecondsLeft = 0;
  sessionStarted = false;
  breathStage.textContent = "Ready when you are";
  breathStageCount.textContent = "Inhale · hold · exhale";
  breathGuidance.textContent = "The cycle is gentle: inhale, hold, then exhale. Follow your comfort rather than forcing a deep breath.";
  breathVisual.dataset.stage = "ready";
  startButton.textContent = "Start breathing";
  pauseButton.disabled = true;
  breathMessage.textContent = "";
  updateTimerDisplay();
}

startButton.addEventListener("click", startSession);
pauseButton.addEventListener("click", pauseSession);
document.querySelector("#breath-reset").addEventListener("click", resetSession);
durationSelect.addEventListener("change", resetSession);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && timerId) pauseSession();
});
window.HappinessApi.request("/api/breathing-sessions")
  .then(({ count }) => {
    completedCount.textContent = String(count);
  })
  .catch((error) => {
  completedCount.textContent = "—";
    breathMessage.textContent = `Session history is unavailable: ${error.message}`;
    console.error(error);
  });
breathStageCount.textContent = "Inhale · hold · exhale";
updateTimerDisplay();
