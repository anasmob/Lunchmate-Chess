// Sets thank-you redirect URL for FormSubmit (requires full URL on live hosting).
document.addEventListener("DOMContentLoaded", function () {
  const next = document.getElementById("form-next");
  if (!next) return;
  try {
    const path = window.location.pathname || "";
    const dir = path.replace(/ContactUs\.html$/i, "");
    next.value = new URL(dir + "Thanku4urmsg.html", window.location.origin).href;
  } catch {
    next.value = "Thanku4urmsg.html";
  }
});
