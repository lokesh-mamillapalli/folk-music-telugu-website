(function () {
  const { el, adminLogin, checkAdminAuth } = window.FolkCommon;

  const form = el("#admin-login-form");
  const messageEl = el("#admin-login-message");

  if (!form) {
    return;
  }

  async function bootstrap() {
    const authenticated = await checkAdminAuth();
    if (authenticated) {
      window.location.href = "index.html";
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = el("#admin-email").value.trim();
    const password = el("#admin-password").value;

    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    // The free server sleeps when nobody is using it, so the first request can be slow.
    messageEl.textContent = "Signing in… this can take up to a minute.";
    messageEl.style.color = "";

    try {
      await adminLogin(email, password);
    } catch (error) {
      if (error.status === 401) {
        messageEl.textContent = "Invalid credentials. Please try again.";
      } else if (error.status === 429) {
        messageEl.textContent = error.message;
      } else {
        messageEl.textContent = "Could not reach the server. Please wait a minute and try again.";
      }
      messageEl.style.color = "#b91c1c";
      button.disabled = false;
      return;
    }

    messageEl.textContent = "Login successful. Redirecting...";
    messageEl.style.color = "#166534";
    window.location.href = "index.html";
  });

  bootstrap();
})();
