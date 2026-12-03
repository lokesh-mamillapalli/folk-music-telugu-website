// Contribute page: contributor sign-in / sign-up, the song form, and the contributor's own submissions.
(function () {
  const {
    el,
    escapeHtml,
    getCategories,
    contributorRegister,
    contributorLogin,
    currentContributor,
    contributorLogout,
    mySubmissions,
    createSubmission,
    updateSubmission,
    withdrawSubmission
  } = window.FolkCommon;

  const STATUS_LABEL = { pending: "Waiting for review", approved: "Published", rejected: "Needs changes" };

  // Form field ids (after the "sub-" prefix) for each API field.
  const FIELDS = {
    titleTe: "title-te",
    titleEn: "title-en",
    region: "region",
    category: "category",
    artist: "artist",
    album: "album",
    audioUrl: "audio-url",
    lyrics: "lyrics",
    lyricsTransliteration: "transliteration",
    lyricsTranslation: "translation",
    summaryEn: "summary-en",
    summaryTe: "summary-te",
    noteToAdmin: "note"
  };

  let submissions = [];

  const input = (name) => el(`#sub-${FIELDS[name] || name}`);

  function showMessage(target, text, kind = "") {
    target.textContent = text;
    target.dataset.kind = kind;
  }

  // ---------------------------------------------------------------- panels
  function showSignedOut() {
    el("#contribute-loading").hidden = true;
    el("#contributor-panel").hidden = true;
    el("#auth-panel").hidden = false;
  }

  async function showSignedIn(person) {
    el("#contribute-loading").hidden = true;
    el("#auth-panel").hidden = true;
    el("#contributor-panel").hidden = false;
    el("#contributor-name").textContent = person.name;
    el("#contributor-email").textContent = `(${person.email})`;
    await Promise.all([loadCategories(), loadSubmissions()]);
  }

  function setAuthTab(which) {
    const login = which === "login";
    el("#tab-login").setAttribute("aria-selected", String(login));
    el("#tab-login").setAttribute("aria-pressed", String(login));
    el("#tab-register").setAttribute("aria-selected", String(!login));
    el("#tab-register").setAttribute("aria-pressed", String(!login));
    el("#login-form").hidden = !login;
    el("#register-form").hidden = login;
    showMessage(el("#auth-message"), "");
    (login ? el("#login-email") : el("#register-name")).focus();
  }

  el("#tab-login").addEventListener("click", () => setAuthTab("login"));
  el("#tab-register").addEventListener("click", () => setAuthTab("register"));

  el("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = el("#auth-message");
    const email = el("#login-email").value.trim();
    const password = el("#login-password").value;
    if (!email || !password) {
      showMessage(message, "Enter your email and password.", "error");
      return;
    }
    showMessage(message, "Signing in…");
    try {
      const person = await contributorLogin(email, password);
      showMessage(message, "");
      await showSignedIn(person);
    } catch (error) {
      showMessage(message, error.message || "Could not sign in.", "error");
    }
  });

  el("#register-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = el("#auth-message");
    const details = {
      name: el("#register-name").value.trim(),
      email: el("#register-email").value.trim(),
      password: el("#register-password").value,
      website: el("#register-website").value
    };
    if (details.name.length < 2) {
      showMessage(message, "Please enter your name.", "error");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email)) {
      showMessage(message, "Please enter a valid email address.", "error");
      return;
    }
    if (details.password.length < 8) {
      showMessage(message, "Use a password of at least 8 characters.", "error");
      return;
    }
    showMessage(message, "Creating your account…");
    try {
      const person = await contributorRegister(details);
      showMessage(message, "");
      await showSignedIn(person);
    } catch (error) {
      showMessage(message, error.message || "Could not create the account.", "error");
    }
  });

  el("#contributor-logout").addEventListener("click", () => {
    contributorLogout();
    resetForm();
    showSignedOut();
    setAuthTab("login");
  });

  // ---------------------------------------------------------------- song form
  async function loadCategories() {
    try {
      const categories = await getCategories();
      el("#sub-category-options").innerHTML = categories.map((name) => `<option value="${escapeHtml(name)}"></option>`).join("");
    } catch {
      // Suggestions are optional.
    }
  }

  function readForm() {
    const payload = {};
    Object.keys(FIELDS).forEach((name) => {
      payload[name] = input(name).value.trim();
    });
    const linkUrl = el("#sub-link-url").value.trim();
    payload.links = linkUrl ? [{ label: el("#sub-link-label").value.trim() || "Source", url: linkUrl }] : [];
    payload.website = el("#sub-website").value;
    return payload;
  }

  function checkForm(payload) {
    const missing = [];
    if (!payload.titleTe) missing.push("Telugu title");
    if (!payload.titleEn) missing.push("English title");
    if (!payload.region) missing.push("region");
    if (!payload.category) missing.push("category");
    if (!payload.lyrics) missing.push("lyrics");
    if (missing.length) {
      const list = missing.length > 1 ? `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}` : missing[0];
      return `Please add the ${list}.`;
    }
    const urls = [payload.audioUrl, ...payload.links.map((link) => link.url)].filter(Boolean);
    if (urls.some((url) => !/^https?:\/\/\S+$/i.test(url))) {
      return "Links must be full web addresses starting with https://.";
    }
    return "";
  }

  function resetForm() {
    el("#submit-form").reset();
    el("#sub-id").value = "";
    el("#submit-title").textContent = "Send a song";
    el("#submit-btn").textContent = "Send for review";
    el("#submit-cancel").hidden = true;
    el("#submit-lead").textContent = "Only the fields marked “required” are needed. The more you add, the faster the song can be published.";
  }

  function fillForm(item) {
    Object.keys(FIELDS).forEach((name) => {
      input(name).value = item[name] || "";
    });
    const link = (item.links || [])[0] || {};
    el("#sub-link-label").value = link.label || "";
    el("#sub-link-url").value = link.url || "";
    el("#sub-id").value = item.id;
    el("#submit-title").textContent = `Editing “${item.titleEn}”`;
    el("#submit-btn").textContent = item.status === "rejected" ? "Send again for review" : "Save changes";
    el("#submit-cancel").hidden = false;
    el("#submit-lead").textContent = item.status === "rejected"
      ? "Make the changes the reviewer asked for, then send it again."
      : "This song is still waiting for review, so you can change anything.";
    showMessage(el("#submit-message"), "");
    el("#submit-card").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  el("#submit-cancel").addEventListener("click", () => {
    resetForm();
    showMessage(el("#submit-message"), "");
  });

  el("#submit-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = el("#submit-message");
    const payload = readForm();
    const problem = checkForm(payload);
    if (problem) {
      showMessage(message, problem, "error");
      return;
    }
    const id = el("#sub-id").value;
    const button = el("#submit-btn");
    button.disabled = true;
    showMessage(message, id ? "Saving…" : "Sending…");
    try {
      if (id) {
        await updateSubmission(id, payload);
        showMessage(message, "Saved. It is waiting for review.", "success");
      } else {
        await createSubmission(payload);
        showMessage(message, "Thank you! Your song has been sent for review.", "success");
      }
      resetForm();
      await loadSubmissions();
    } catch (error) {
      if (error.status === 401) {
        contributorLogout();
        showSignedOut();
        showMessage(el("#auth-message"), "Your session has ended. Please sign in again.", "error");
        return;
      }
      showMessage(message, error.message || "Something went wrong. Please try again.", "error");
    } finally {
      button.disabled = false;
    }
  });

  // ---------------------------------------------------------------- my submissions
  function formatDate(value) {
    if (!value) {
      return "";
    }
    return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }

  function itemHTML(item) {
    const actions = [];
    if (item.status === "approved" && item.songId) {
      actions.push(`<a class="btn-secondary" href="../songs/song.html?id=${encodeURIComponent(item.songId)}">View song</a>`);
    }
    if (item.status !== "approved") {
      actions.push(`<button type="button" class="btn-secondary" data-edit="${escapeHtml(item.id)}">Edit</button>`);
      actions.push(`<button type="button" class="btn-secondary btn-danger" data-withdraw="${escapeHtml(item.id)}">Withdraw</button>`);
    }
    const note = item.status === "rejected" && item.reviewNote
      ? `<p class="review-note"><strong>Reviewer’s note:</strong> ${escapeHtml(item.reviewNote)}</p>`
      : "";
    const when = item.status === "pending" ? `Sent ${formatDate(item.createdAt)}` : `Reviewed ${formatDate(item.reviewedAt)}`;
    return `
      <article class="submission-item" data-status="${escapeHtml(item.status)}">
        <div class="submission-item__main">
          <span class="status-badge" data-status="${escapeHtml(item.status)}">${STATUS_LABEL[item.status] || item.status}</span>
          <h3 lang="te">${escapeHtml(item.titleTe)}</h3>
          <p class="submission-item__meta">${escapeHtml(item.titleEn)} · ${escapeHtml(item.region === "Andhra" ? "Andhra Pradesh" : item.region)} · ${escapeHtml(item.category)} · ${escapeHtml(when)}</p>
          ${note}
        </div>
        <div class="submission-item__actions">${actions.join("")}</div>
      </article>`;
  }

  async function loadSubmissions() {
    const root = el("#my-submissions");
    try {
      submissions = await mySubmissions();
    } catch (error) {
      root.innerHTML = `<p class="muted">${escapeHtml(error.message || "Could not load your songs.")}</p>`;
      return;
    }
    root.innerHTML = submissions.length
      ? submissions.map(itemHTML).join("")
      : '<p class="muted">You haven’t sent any songs yet. Use the form above to send your first one.</p>';
  }

  el("#my-submissions").addEventListener("click", async (event) => {
    const editId = event.target.closest("[data-edit]")?.dataset.edit;
    const withdrawId = event.target.closest("[data-withdraw]")?.dataset.withdraw;
    if (editId) {
      const item = submissions.find((entry) => entry.id === editId);
      if (item) {
        fillForm(item);
      }
      return;
    }
    if (withdrawId) {
      const item = submissions.find((entry) => entry.id === withdrawId);
      if (!item || !window.confirm(`Withdraw “${item.titleEn}”? This deletes it.`)) {
        return;
      }
      try {
        await withdrawSubmission(withdrawId);
        if (el("#sub-id").value === withdrawId) {
          resetForm();
        }
        await loadSubmissions();
      } catch (error) {
        window.alert(error.message || "Could not withdraw the song.");
      }
    }
  });

  // ---------------------------------------------------------------- start
  async function bootstrap() {
    let person = null;
    try {
      person = await currentContributor();
    } catch (error) {
      showSignedOut();
      showMessage(el("#auth-message"), error.message, "error");
      return;
    }
    if (person) {
      await showSignedIn(person);
    } else {
      showSignedOut();
    }
  }

  bootstrap();
})();
