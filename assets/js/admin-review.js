// Admin dashboard: review queue for contributor submissions, and the contributor list.
(function () {
  const {
    el,
    escapeHtml,
    getCategories,
    checkAdminAuth,
    listSubmissions,
    getSubmission,
    saveSubmission,
    approveSubmission,
    rejectSubmission,
    listContributors,
    setContributorBlocked
  } = window.FolkCommon;

  if (!el("#review-section")) {
    return;
  }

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
    summaryTe: "summary-te"
  };
  const REGION_LABEL = { Andhra: "Andhra Pradesh", Telangana: "Telangana" };

  let status = "pending";
  let current = null; // the submission open in the review panel

  const input = (name) => el(`#rev-${FIELDS[name]}`);
  const message = el("#review-message");

  function say(text, kind = "") {
    message.textContent = text;
    message.dataset.kind = kind;
  }

  function formatDate(value) {
    return value ? new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
  }

  // ---------------------------------------------------------------- list
  async function loadList() {
    const root = el("#review-list");
    root.innerHTML = '<p class="muted">Loading…</p>';
    let data;
    try {
      data = await listSubmissions(status);
    } catch (error) {
      root.innerHTML = `<p class="muted">${escapeHtml(error.message || "Could not load submissions.")}</p>`;
      return;
    }
    document.querySelectorAll("#review-tabs [data-count]").forEach((badge) => {
      const n = data.counts[badge.dataset.count] || 0;
      badge.textContent = n ? String(n) : "";
    });
    const pending = data.counts.pending || 0;
    el("#review-heading").textContent = pending ? `Submissions · ${pending} waiting` : "Submissions";

    if (!data.submissions.length) {
      root.innerHTML = `<p class="muted">${status === "pending" ? "Nothing is waiting for review." : `No ${status} submissions yet.`}</p>`;
      return;
    }
    root.innerHTML = data.submissions.map((item) => {
      const who = item.contributor ? `${escapeHtml(item.contributor.name)} (${escapeHtml(item.contributor.email)})${item.contributor.blocked ? " · blocked" : ""}` : "Deleted account";
      const when = status === "pending" ? `sent ${formatDate(item.createdAt)}` : `${status} ${formatDate(item.reviewedAt)}`;
      const noAudio = status === "pending" && !item.audioUrl ? '<span class="status-badge" data-status="rejected">No audio yet</span>' : "";
      return `
        <article class="submission-item" data-status="${escapeHtml(item.status)}">
          <div class="submission-item__main">
            <h3 lang="te">${escapeHtml(item.titleTe)}</h3>
            <p class="submission-item__meta">${escapeHtml(item.titleEn)} · ${escapeHtml(REGION_LABEL[item.region] || item.region)} · ${escapeHtml(item.category)}</p>
            <p class="submission-item__meta">From ${who}, ${escapeHtml(when)} ${noAudio}</p>
          </div>
          <div class="submission-item__actions">
            <button type="button" class="btn-secondary" data-open="${escapeHtml(item.id)}">${status === "pending" ? "Review" : "View"}</button>
          </div>
        </article>`;
    }).join("");
  }

  el("#review-tabs").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-status]");
    if (!button) {
      return;
    }
    status = button.dataset.status;
    document.querySelectorAll("#review-tabs button").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
    closePanel();
    loadList();
  });

  el("#review-list").addEventListener("click", (event) => {
    const id = event.target.closest("[data-open]")?.dataset.open;
    if (id) {
      openPanel(id);
    }
  });

  // ---------------------------------------------------------------- review panel
  function fill(item) {
    current = item;
    Object.keys(FIELDS).forEach((name) => {
      input(name).value = item[name] || "";
    });
    const link = (item.links || [])[0] || {};
    el("#rev-link-label").value = link.label || "";
    el("#rev-link-url").value = link.url || "";
    el("#rev-review-note").value = item.reviewNote || "";

    el("#review-title").textContent = item.titleTe;
    const who = item.contributor ? `${item.contributor.name} (${item.contributor.email})` : "a deleted account";
    let meta = `Sent by ${who} on ${formatDate(item.createdAt)}.`;
    if (item.status !== "pending") {
      meta += ` ${item.status === "approved" ? "Approved" : "Rejected"} on ${formatDate(item.reviewedAt)}${item.reviewedBy ? ` by ${item.reviewedBy}` : ""}.`;
    }
    el("#review-meta").textContent = meta;

    const noteBox = el("#review-contributor-note");
    noteBox.hidden = !item.noteToAdmin;
    noteBox.innerHTML = item.noteToAdmin ? `<strong>Note from the contributor:</strong> ${escapeHtml(item.noteToAdmin)}` : "";

    const dupes = item.possibleDuplicates || [];
    const dupeBox = el("#review-duplicates");
    dupeBox.hidden = !dupes.length;
    dupeBox.innerHTML = dupes.length
      ? `<strong>This may already be on the site:</strong> ${dupes.map((song) =>
        `<a href="../songs/song.html?id=${encodeURIComponent(song.id)}" target="_blank" rel="noopener">${escapeHtml(song.titleTe)} · ${escapeHtml(song.titleEn)} (${escapeHtml(REGION_LABEL[song.region] || song.region)})</a>`).join(", ")}`
      : "";

    const editable = item.status === "pending";
    el("#review-form").querySelectorAll("input, select, textarea").forEach((field) => {
      field.disabled = !editable;
    });
    el("#review-actions").hidden = !editable;
    if (item.status === "approved" && item.songId) {
      say("");
      message.innerHTML = `Published. <a href="../songs/song.html?id=${encodeURIComponent(item.songId)}">Open the song page →</a> Later changes go through the song editor.`;
    } else if (!editable) {
      say("Rejected. The contributor can edit it and send it again, which puts it back in the pending list.");
    } else {
      say(item.audioUrl ? "" : "This song has no audio yet. Add an audio link before approving.");
    }
  }

  async function openPanel(id) {
    say("Loading…");
    el("#review-list").hidden = true;
    el("#review-tabs").hidden = true;
    el("#review-panel").hidden = false;
    try {
      fill(await getSubmission(id));
    } catch (error) {
      say(error.message || "Could not open the submission.", "error");
    }
    el("#review-section").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function closePanel() {
    current = null;
    el("#review-panel").hidden = true;
    el("#review-list").hidden = false;
    el("#review-tabs").hidden = false;
  }

  el("#review-back").addEventListener("click", () => {
    closePanel();
    loadList();
  });

  function readForm() {
    const payload = {};
    Object.keys(FIELDS).forEach((name) => {
      payload[name] = input(name).value.trim();
    });
    const linkUrl = el("#rev-link-url").value.trim();
    payload.links = linkUrl ? [{ label: el("#rev-link-label").value.trim() || "Source", url: linkUrl }] : [];
    return payload;
  }

  async function save() {
    const updated = await saveSubmission(current.id, readForm());
    fill(updated);
    return updated;
  }

  function busy(on) {
    el("#review-actions").querySelectorAll("button").forEach((button) => {
      button.disabled = on;
    });
  }

  el("#review-save").addEventListener("click", async () => {
    busy(true);
    try {
      await save();
      say("Changes saved.", "success");
    } catch (error) {
      say(error.message || "Could not save.", "error");
    } finally {
      busy(false);
    }
  });

  el("#review-approve").addEventListener("click", async () => {
    if (!input("audioUrl").value.trim()) {
      say("Add an audio link before approving.", "error");
      input("audioUrl").focus();
      return;
    }
    if (!window.confirm(`Publish “${input("titleEn").value.trim()}” on the site?`)) {
      return;
    }
    busy(true);
    try {
      await save();
      const result = await approveSubmission(current.id);
      fill(result);
      loadContributors();
    } catch (error) {
      say(error.message || "Could not approve.", "error");
    } finally {
      busy(false);
    }
  });

  el("#review-reject").addEventListener("click", async () => {
    const note = el("#rev-review-note").value.trim();
    if (note.length < 3) {
      say("Write a short note to the contributor saying why, then press Reject.", "error");
      el("#rev-review-note").focus();
      return;
    }
    busy(true);
    try {
      const result = await rejectSubmission(current.id, note);
      fill(result);
      loadContributors();
    } catch (error) {
      say(error.message || "Could not reject.", "error");
    } finally {
      busy(false);
    }
  });

  // ---------------------------------------------------------------- contributors
  async function loadContributors() {
    const root = el("#contributor-list");
    let people;
    try {
      people = await listContributors();
    } catch (error) {
      root.innerHTML = `<p class="muted">${escapeHtml(error.message || "Could not load contributors.")}</p>`;
      return;
    }
    if (!people.length) {
      root.innerHTML = '<p class="muted">No one has registered yet.</p>';
      return;
    }
    root.innerHTML = `
      <table class="contributor-table">
        <thead><tr><th>Name</th><th>Email</th><th>Joined</th><th>Pending</th><th>Published</th><th>Rejected</th><th></th></tr></thead>
        <tbody>${people.map((person) => `
          <tr${person.blocked ? ' class="is-blocked"' : ""}>
            <td>${escapeHtml(person.name)}${person.blocked ? ' <span class="status-badge" data-status="rejected">Blocked</span>' : ""}</td>
            <td>${escapeHtml(person.email)}</td>
            <td>${escapeHtml(person.joinedAt)}</td>
            <td>${person.submissions.pending}</td>
            <td>${person.submissions.approved}</td>
            <td>${person.submissions.rejected}</td>
            <td><button type="button" class="btn-secondary${person.blocked ? "" : " btn-danger"}" data-block="${escapeHtml(person.id)}" data-blocked="${person.blocked}">${person.blocked ? "Unblock" : "Block"}</button></td>
          </tr>`).join("")}
        </tbody>
      </table>`;
  }

  el("#contributor-list").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-block]");
    if (!button) {
      return;
    }
    const block = button.dataset.blocked !== "true";
    if (block && !window.confirm("Block this contributor? They won't be able to sign in or send songs.")) {
      return;
    }
    button.disabled = true;
    try {
      await setContributorBlocked(button.dataset.block, block);
      await loadContributors();
    } catch (error) {
      window.alert(error.message || "Could not update the contributor.");
      button.disabled = false;
    }
  });

  // ---------------------------------------------------------------- start
  async function bootstrap() {
    // admin.js sends signed-out visitors to the login page.
    if (!(await checkAdminAuth())) {
      return;
    }
    try {
      const categories = await getCategories();
      el("#rev-category-options").innerHTML = categories.map((name) => `<option value="${escapeHtml(name)}"></option>`).join("");
    } catch {
      // Suggestions only.
    }
    await Promise.all([loadList(), loadContributors()]);
  }

  bootstrap();
})();
