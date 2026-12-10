const categoryFilter = document.querySelector("#category-filter");
const savedOnlyToggle = document.querySelector("#saved-only");
const courseCount = document.querySelector("#course-count");
const courseEmpty = document.querySelector("#courses-empty");
const recommendationHint = document.querySelector("#recommendation-hint");
const bookmarkMessage = document.querySelector("#bookmark-message");
const interestInputs = [...document.querySelectorAll('input[name="interest"]')];
const courseCards = [...document.querySelectorAll(".course-card")];
let bookmarkedIds = [];

function updateBookmarkButtons() {
  courseCards.forEach((card) => {
    const button = card.querySelector(".bookmark-button");
    const saved = bookmarkedIds.includes(card.dataset.courseId);
    button.setAttribute("aria-pressed", String(saved));
    button.querySelector(".bookmark-label").textContent = saved ? "Saved" : "Save";
    button.querySelector("[aria-hidden='true']").textContent = saved ? "♥" : "♡";
  });
}

function applyCourseFilters() {
  const category = categoryFilter.value;
  const interests = interestInputs.filter((input) => input.checked).map((input) => input.value);
  const savedOnly = savedOnlyToggle.checked;
  let visibleCount = 0;
  let recommendedCount = 0;

  courseCards.forEach((card) => {
    const tags = card.dataset.tags.split(",");
    const categoryMatches = category === "all" || card.dataset.category === category;
    const interestMatches = !interests.length || interests.some((interest) => tags.includes(interest));
    const savedMatches = !savedOnly || bookmarkedIds.includes(card.dataset.courseId);
    const visible = categoryMatches && savedMatches && (!interests.length || interestMatches);
    card.hidden = !visible;
    card.classList.toggle("is-recommended", visible && interests.length > 0 && interestMatches);
    if (visible) visibleCount += 1;
    if (visible && interests.length && interestMatches) recommendedCount += 1;
  });

  courseCount.textContent = `${visibleCount} ${visibleCount === 1 ? "resource" : "resources"}`;
  courseEmpty.hidden = visibleCount > 0;
  if (interests.length) {
    recommendationHint.textContent = `${recommendedCount} ${recommendedCount === 1 ? "suggestion" : "suggestions"} match your interests.`;
  } else {
    recommendationHint.textContent = "Choose a few interests for tailored suggestions.";
  }
}

courseCards.forEach((card) => {
  const button = card.querySelector(".bookmark-button");
  button.disabled = true;
  button.addEventListener("click", async () => {
    const id = card.dataset.courseId;
    const wasSaved = bookmarkedIds.includes(id);
    button.disabled = true;
    try {
      if (wasSaved) {
        await window.HappinessApi.request(`/api/bookmarks/${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
        bookmarkedIds = bookmarkedIds.filter((savedId) => savedId !== id);
      } else {
        const result = await window.HappinessApi.request(
          `/api/bookmarks/${encodeURIComponent(id)}`,
          { method: "PUT" },
        );
        bookmarkedIds = result.course_ids;
      }
      bookmarkMessage.textContent = "";
      bookmarkMessage.classList.remove("is-error");
      updateBookmarkButtons();
      applyCourseFilters();
    } catch (error) {
      bookmarkMessage.textContent = `The bookmark could not be updated: ${error.message}`;
      bookmarkMessage.classList.add("is-error");
      console.error(error);
    } finally {
      button.disabled = false;
    }
  });
});

categoryFilter.addEventListener("change", applyCourseFilters);
savedOnlyToggle.addEventListener("change", applyCourseFilters);
interestInputs.forEach((input) => input.addEventListener("change", applyCourseFilters));
applyCourseFilters();
window.HappinessApi.request("/api/bookmarks")
  .then(({ course_ids }) => {
    bookmarkedIds = course_ids;
    updateBookmarkButtons();
    applyCourseFilters();
    courseCards.forEach((card) => {
      card.querySelector(".bookmark-button").disabled = false;
    });
  })
  .catch((error) => {
    bookmarkMessage.textContent = `Saved courses could not be loaded: ${error.message}`;
    bookmarkMessage.classList.add("is-error");
    console.error(error);
    courseCards.forEach((card) => {
      card.querySelector(".bookmark-button").disabled = false;
    });
  });
