const moodValues = { Stressed: 1, Sad: 2, Neutral: 3, Calm: 4, Happy: 5 };
const moodLabels = ["", "Stressed", "Sad", "Neutral", "Calm", "Happy"];
const moodForm = document.querySelector("#mood-form");
const moodMessage = document.querySelector("#mood-message");
const privacyMessage = document.querySelector("#privacy-message");
const passphraseInput = document.querySelector("#mood-passphrase");
const confirmInput = document.querySelector("#mood-passphrase-confirm");
const confirmWrap = document.querySelector("#passphrase-confirm-wrap");
const passphraseLabel = document.querySelector("#passphrase-label");
const unlockButton = document.querySelector("#unlock-reflections");
const reflectionInput = document.querySelector("#reflection");
const moodEntriesList = document.querySelector("#mood-entries");
const emptyEntries = document.querySelector("#mood-empty");
const reflectionCount = document.querySelector("#reflection-count");
let sessionPassphrase = null;
let decryptedReflections = new Map();
let moodChart = null;
passphraseInput.value = "";
confirmInput.value = "";

function normalizeEntry(entry) {
  return {
    id: entry.id,
    mood: entry.mood,
    date: entry.mood_date,
    createdAt: entry.created_at,
    reflectionCiphertext: entry.reflection_ciphertext,
    reflectionSalt: entry.reflection_salt,
    reflectionIv: entry.reflection_iv,
  };
}

async function getEntries() {
  const result = await window.HappinessApi.request("/api/moods");
  return result.entries.map(normalizeEntry);
}

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatEntryDate(dateKey) {
  return new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" })
    .format(new Date(`${dateKey}T12:00:00`));
}

function toBase64(bytes) {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

function fromBase64(value) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

async function deriveEncryptionKey(passphrase, salt) {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function encryptReflection(entry, reflection, passphrase) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveEncryptionKey(passphrase, salt);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(`${entry.id}:${entry.date}`) },
    key,
    new TextEncoder().encode(reflection),
  );
  return { ciphertext: toBase64(new Uint8Array(ciphertext)), salt: toBase64(salt), iv: toBase64(iv) };
}

async function decryptReflection(entry, passphrase) {
  const key = await deriveEncryptionKey(passphrase, fromBase64(entry.reflectionSalt));
  const plaintext = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: fromBase64(entry.reflectionIv),
      additionalData: new TextEncoder().encode(`${entry.id}:${entry.date}`),
    },
    key,
    fromBase64(entry.reflectionCiphertext),
  );
  return new TextDecoder().decode(plaintext);
}

function updatePassphrasePrompt(entries) {
  const hasEncryptedReflections = entries.some((entry) => entry.reflectionCiphertext);
  confirmWrap.hidden = hasEncryptedReflections;
  document.querySelector("#lock-reflections").hidden = !sessionPassphrase;
  passphraseInput.autocomplete = "off";
  passphraseLabel.textContent = hasEncryptedReflections
    ? "Enter your encryption passphrase"
    : "Choose an encryption passphrase";
  unlockButton.textContent = hasEncryptedReflections ? "Unlock reflections" : "Set passphrase";
}

function updateReflectionCount() {
  reflectionCount.textContent = `${reflectionInput.value.length} / 280`;
}

function renderChart(entries) {
  const canvas = document.querySelector("#mood-chart");
  const existingFallback = document.querySelector("#chart-fallback");
  const labels = [];
  const values = [];
  const today = new Date();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const key = localDateKey(day);
    labels.push(new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(day));
    const dayEntries = entries.filter((entry) => entry.date === key);
    const average = dayEntries.length
      ? dayEntries.reduce((sum, entry) => sum + moodValues[entry.mood], 0) / dayEntries.length
      : null;
    values.push(average);
  }

  if (typeof Chart === "undefined") {
    canvas.hidden = true;
    if (!existingFallback) {
      const fallback = document.createElement("p");
      fallback.id = "chart-fallback";
      fallback.className = "chart-fallback";
      fallback.textContent = "The weekly chart needs an internet connection to load. Your check-ins are still listed below.";
      canvas.after(fallback);
    }
    return;
  }

  canvas.hidden = false;
  if (existingFallback) existingFallback.remove();
  if (moodChart) moodChart.destroy();
  moodChart = new Chart(canvas, {
    type: "line",
    data: {
      labels,
      datasets: [{
        data: values,
        borderColor: "#527b65",
        backgroundColor: "rgba(82, 123, 101, .12)",
        pointBackgroundColor: "#355d4d",
        pointRadius: 4,
        pointHoverRadius: 6,
        borderWidth: 2,
        tension: .35,
        spanGaps: false,
        fill: true,
      }],
    },
    options: {
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (context) => moodLabels[Math.round(context.parsed.y)] || "" } },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: "#758078", font: { size: 10 } } },
        y: {
          min: 1,
          max: 5,
          ticks: { stepSize: 1, color: "#758078", font: { size: 9 }, callback: (value) => moodLabels[value] },
          grid: { color: "rgba(32, 59, 52, .08)" },
        },
      },
    },
  });
}

async function renderEntries() {
  const entries = (await getEntries()).sort(
    (first, second) => second.createdAt.localeCompare(first.createdAt),
  );
  moodEntriesList.replaceChildren();
  emptyEntries.hidden = entries.length > 0;
  updatePassphrasePrompt(entries);

  entries.forEach((entry) => {
    const item = document.createElement("li");
    item.className = "entry-item";
    const mood = document.createElement("span");
    mood.className = "entry-mood";
    mood.textContent = entry.mood;
    const date = document.createElement("span");
    date.className = "entry-date";
    date.textContent = formatEntryDate(entry.date);
    item.append(mood, date);

    if (entry.reflectionCiphertext) {
      const reflection = document.createElement("p");
      reflection.className = "entry-reflection";
      reflection.textContent = decryptedReflections.has(entry.id)
        ? decryptedReflections.get(entry.id)
        : "Reflection encrypted · unlock above to read";
      item.append(reflection);
    }

    const removeButton = document.createElement("button");
    removeButton.className = "delete-entry";
    removeButton.type = "button";
    removeButton.textContent = "Delete";
    removeButton.setAttribute("aria-label", `Delete ${entry.mood} entry from ${formatEntryDate(entry.date)}`);
    removeButton.addEventListener("click", async () => {
      try {
        await window.HappinessApi.request(`/api/moods/${encodeURIComponent(entry.id)}`, {
          method: "DELETE",
        });
        decryptedReflections.delete(entry.id);
        await renderEntries();
      } catch (error) {
        moodMessage.textContent = `The mood entry could not be deleted: ${error.message}`;
        moodMessage.classList.add("is-error");
      }
    });
    item.append(removeButton);
    moodEntriesList.append(item);
  });
  renderChart(entries);
}

unlockButton.addEventListener("click", async () => {
  privacyMessage.classList.remove("is-error");
  const passphrase = passphraseInput.value;
  if (passphrase.length < 12) {
    privacyMessage.textContent = "Use a passphrase with at least 12 characters.";
    privacyMessage.classList.add("is-error");
    return;
  }
  try {
    const entries = await getEntries();
    const encryptedEntries = entries.filter((entry) => entry.reflectionCiphertext);
    if (!encryptedEntries.length && passphrase !== confirmInput.value) {
      privacyMessage.textContent = "The passphrases do not match.";
      privacyMessage.classList.add("is-error");
      return;
    }
    const unlocked = new Map();
    for (const entry of encryptedEntries) {
      unlocked.set(entry.id, await decryptReflection(entry, passphrase));
    }
    sessionPassphrase = passphrase;
    decryptedReflections = unlocked;
    privacyMessage.textContent = encryptedEntries.length
      ? "Reflections unlocked for this visit. Your passphrase is held only in page memory."
      : "Passphrase ready. The phrase is held only in page memory and has not been saved.";
    await renderEntries();
  } catch (error) {
    if (error instanceof DOMException && error.name === "OperationError") {
      sessionPassphrase = null;
      decryptedReflections = new Map();
      privacyMessage.textContent = "That passphrase did not unlock the saved reflections. Please try again.";
      privacyMessage.classList.add("is-error");
      await renderEntries();
      return;
    }
    privacyMessage.textContent = `Reflections could not be loaded: ${error.message}`;
    privacyMessage.classList.add("is-error");
    console.error(error);
  }
});

document.querySelector("#lock-reflections").addEventListener("click", () => {
  sessionPassphrase = null;
  decryptedReflections = new Map();
  passphraseInput.value = "";
  confirmInput.value = "";
  privacyMessage.textContent = "Reflections are locked for this visit.";
  renderEntries().catch((error) => {
    privacyMessage.textContent = `Reflections could not be loaded: ${error.message}`;
    privacyMessage.classList.add("is-error");
    console.error(error);
  });
});

reflectionInput.addEventListener("input", updateReflectionCount);

moodForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  moodMessage.classList.remove("is-error");
  const formData = new FormData(moodForm);
  const mood = formData.get("mood");
  const reflection = reflectionInput.value.trim();
  if (!mood) {
    moodMessage.textContent = "Choose a mood before saving your check-in.";
    moodMessage.classList.add("is-error");
    return;
  }
  if (reflection && !sessionPassphrase) {
    moodMessage.textContent = "Set or unlock your encryption passphrase before saving a reflection.";
    moodMessage.classList.add("is-error");
    return;
  }

  const entry = {
    id: crypto.randomUUID(),
    mood,
    date: localDateKey(new Date()),
  };
  if (reflection) {
    try {
      const encrypted = await encryptReflection(entry, reflection, sessionPassphrase);
      entry.reflectionCiphertext = encrypted.ciphertext;
      entry.reflectionSalt = encrypted.salt;
      entry.reflectionIv = encrypted.iv;
    } catch (error) {
      if (error instanceof DOMException) {
        moodMessage.textContent = "Your reflection could not be encrypted, so it was not saved. Please try again.";
        moodMessage.classList.add("is-error");
        return;
      }
      throw error;
    }
  }

  const payload = {
    id: entry.id,
    mood: entry.mood,
    mood_date: entry.date,
  };
  if (entry.reflectionCiphertext) {
    payload.reflection_ciphertext = entry.reflectionCiphertext;
    payload.reflection_salt = entry.reflectionSalt;
    payload.reflection_iv = entry.reflectionIv;
  }
  try {
    await window.HappinessApi.request("/api/moods", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  } catch (error) {
    moodMessage.textContent = `The check-in could not be saved: ${error.message}`;
    moodMessage.classList.add("is-error");
    return;
  }
  if (reflection) decryptedReflections.set(entry.id, reflection);
  moodMessage.textContent = reflection
    ? "Check-in saved. Your reflection was encrypted before it reached the local database."
    : "Check-in saved for today.";
  reflectionInput.value = "";
  updateReflectionCount();
  renderEntries().catch((error) => {
    moodMessage.textContent = `The check-in was saved, but entries could not be loaded: ${error.message}`;
    moodMessage.classList.add("is-error");
    console.error(error);
  });
});

window.addEventListener("pagehide", () => {
  sessionPassphrase = null;
  decryptedReflections.clear();
  passphraseInput.value = "";
  confirmInput.value = "";
});

updateReflectionCount();
renderEntries().catch((error) => {
  moodMessage.textContent = `Mood entries could not be loaded: ${error.message}`;
  moodMessage.classList.add("is-error");
  console.error(error);
});
