const bookingForm = document.querySelector("#booking-form");
const bookingDate = document.querySelector("#booking-date");
const bookingTime = document.querySelector("#booking-time");
const bookingMessage = document.querySelector("#booking-message");
const bookingList = document.querySelector("#booking-list");
const bookingEmpty = document.querySelector("#booking-empty");

function formatDemoTime(value) {
  const [hours, minutes] = value.split(":").map(Number);
  const hour = hours % 12 || 12;
  return `${hour}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
}

function showBookingError(message) {
  bookingMessage.textContent = message;
  bookingMessage.classList.add("is-error");
}

async function updateTimeOptions() {
  const date = bookingDate.value;
  bookingTime.replaceChildren(new Option(date ? "Loading demo times…" : "Select a date first", ""));
  bookingTime.disabled = true;
  if (!date) {
    bookingTime.disabled = false;
    return;
  }

  try {
    const result = await window.HappinessApi.request(
      `/api/availability?date=${encodeURIComponent(date)}`,
    );
    bookingTime.replaceChildren(new Option(
      result.slots.length ? "Choose a demo time" : "No demo slots left for this date",
      "",
    ));
    result.slots.forEach((slot) => {
      bookingTime.append(new Option(`${slot.label} · fictional availability`, slot.time));
    });
  } catch (error) {
    bookingTime.replaceChildren(new Option("Demo times could not be loaded", ""));
    showBookingError(`Demo availability could not be loaded: ${error.message}`);
    console.error(error);
  } finally {
    bookingTime.disabled = false;
  }
}

async function renderBookings() {
  const { bookings } = await window.HappinessApi.request("/api/bookings");
  bookingList.replaceChildren();
  bookingEmpty.hidden = bookings.length > 0;
  bookings.forEach((booking) => {
    const item = document.createElement("li");
    item.className = "booking-item";
    const title = document.createElement("strong");
    title.textContent = booking.session_type;
    const detail = document.createElement("span");
    detail.textContent = `${booking.name} · ${booking.booking_date} at ${formatDemoTime(booking.slot_time)} · ${booking.email}`;
    item.append(title, detail);
    bookingList.append(item);
  });
}

bookingDate.addEventListener("change", () => {
  bookingMessage.textContent = "";
  bookingMessage.classList.remove("is-error");
  updateTimeOptions();
});

bookingForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  bookingMessage.textContent = "";
  bookingMessage.classList.remove("is-error");
  const formData = new FormData(bookingForm);
  const submitButton = bookingForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  try {
    await window.HappinessApi.request("/api/bookings", {
      method: "POST",
      body: JSON.stringify({
        session_type: formData.get("sessionType"),
        booking_date: formData.get("date"),
        slot_time: formData.get("time"),
        name: String(formData.get("name")).trim(),
        email: String(formData.get("email")).trim(),
        consent: document.querySelector("#booking-consent").checked,
      }),
    });
    bookingMessage.textContent = "Demo booking confirmed in this local prototype. No real appointment was created.";
    bookingForm.reset();
    await Promise.all([updateTimeOptions(), renderBookings()]);
  } catch (error) {
    showBookingError(error.message);
    await updateTimeOptions();
    console.error(error);
  } finally {
    submitButton.disabled = false;
  }
});

updateTimeOptions();
renderBookings().catch((error) => {
  showBookingError(`Demo bookings could not be loaded: ${error.message}`);
  console.error(error);
});
