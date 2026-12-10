const assessmentForm = document.querySelector("#assessment-form");
const assessmentResult = document.querySelector("#assessment-result");
const assessmentMessage = document.querySelector("#assessment-message");
const assessmentResultMessage = document.querySelector("#assessment-result-message");
const questionPrompts = {
  stress: "Try a short breathing pause when pressure starts to build.",
  sleep: "Choose one gentle wind-down cue to make room for rest.",
  work: "Consider one small boundary or conversation that could make daily pressure more manageable.",
  energy: "Notice which moments of the day give you a little energy, and make space for one of them.",
  breaks: "Try adding a short screen-free pause between two everyday tasks.",
  connection: "Consider reaching out to someone you trust for a small check-in.",
  enjoyment: "Make a little room this week for something you genuinely enjoy.",
  boundaries: "Choose a simple signal that helps you transition from responsibilities to rest.",
  hope: "Start with one small, realistic action rather than changing everything at once.",
};

function showAssessmentResult(result) {
  document.querySelector("#wellness-score").textContent = String(result.score);
  const summary = result.score >= 75
    ? "Your answers point to several supportive rhythms right now. Notice what’s working and keep making room for it."
    : result.score >= 50
      ? "Your answers show a mix of supportive moments and areas that may need care. You can start with one small change."
      : "It sounds like several parts of daily life may be weighing on you. Be gentle with yourself and consider reaching out for support.";
  document.querySelector("#result-summary").textContent = summary;

  const lowestAreas = result.score >= 75 || !result.answers
    ? []
    : Object.entries(result.answers).sort((first, second) => first[1] - second[1]).slice(0, 3);
  const recommendations = document.querySelector("#recommendation-list");
  recommendations.replaceChildren();
  const suggestions = lowestAreas.length
    ? lowestAreas.map(([area]) => questionPrompts[area])
    : [
      result.score >= 75
        ? "Keep making room for the habits and connections that are already supporting you."
        : "Try a short breathing pause as a gentle reset.",
      result.score >= 75
        ? "Choose one small practice that helps you carry this steadiness into the week."
        : "Choose one small, realistic action that could support your wellbeing this week.",
    ];
  suggestions.forEach((suggestion) => {
    const item = document.createElement("li");
    item.textContent = suggestion;
    recommendations.append(item);
  });
  assessmentResult.hidden = false;
  assessmentForm.hidden = true;
  assessmentResult.scrollIntoView({ behavior: "smooth", block: "start" });
}

assessmentForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  assessmentMessage.classList.remove("is-error");
  assessmentResultMessage.textContent = "";
  assessmentResultMessage.classList.remove("is-error");
  const answers = {};
  const formData = new FormData(assessmentForm);
  for (const [key, value] of formData.entries()) {
    answers[key] = Number(value);
  }
  if (Object.keys(answers).length !== 9) {
    assessmentMessage.textContent = "Please answer all nine questions before viewing your reflection.";
    assessmentMessage.classList.add("is-error");
    return;
  }
  const total = Object.values(answers).reduce((sum, value) => sum + value, 0);
  const result = {
    score: Math.round((total / (Object.keys(answers).length * 4)) * 100),
    answers,
    completedAt: new Date().toISOString(),
  };
  try {
    const saved = await window.HappinessApi.request("/api/assessments", {
      method: "POST",
      body: JSON.stringify({ score: result.score }),
    });
    result.completedAt = saved.result.completed_at;
  } catch (error) {
    assessmentResultMessage.textContent = `Your reflection is ready, but the result could not be saved: ${error.message}`;
    assessmentResultMessage.classList.add("is-error");
    console.error(error);
  }
  showAssessmentResult(result);
});

document.querySelector("#retake-assessment").addEventListener("click", () => {
  assessmentForm.reset();
  assessmentForm.hidden = false;
  assessmentResult.hidden = true;
  assessmentForm.scrollIntoView({ behavior: "smooth", block: "start" });
});

window.HappinessApi.request("/api/assessments")
  .then(({ results }) => {
    if (results.length) showAssessmentResult(results[0]);
  })
  .catch((error) => {
    assessmentMessage.textContent = `Previous results could not be loaded: ${error.message}`;
    assessmentMessage.classList.add("is-error");
    console.error(error);
  });
