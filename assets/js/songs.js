(function () {
  const { el, cardHTML, parseQuery, getSongs, getCategories, escapeHtml, splitArtists, findRegion } = window.FolkCommon;
  // Falls back to singers only if a cached older common.js is still loaded.
  const songPeople = window.FolkCommon.songPeople || ((song) => splitArtists(song.artist));

  const searchEl = el("#songs-search");
  const categoryEl = el("#filter-category");
  const artistEl = el("#filter-artist");
  const sortEl = el("#sort-by");
  const songsGrid = el("#songs-grid");
  const countEl = el("#songs-count");

  if (!songsGrid) {
    return;
  }

  const query = parseQuery();
  // Region pages (songs/andhra.html, songs/telangana.html) set data-region on <main>;
  // songs/index.html has none and lists every song.
  const fixedRegion = songsGrid.closest("[data-region]")?.dataset.region || "";
  // songs/women.html sets data-section instead: it lists the Women's Songs collection.
  const fixedSection = songsGrid.closest("[data-section]")?.dataset.section || "";

  // The Women's Songs collection has its own page, so the regional pages leave it out.
  const inThisList = (song) =>
    fixedSection ? song.section === fixedSection : !fixedRegion || song.section !== "women";

  // Old links like songs/index.html?region=Andhra now belong on the region page.
  if (!fixedRegion && !fixedSection && findRegion(query.region)) {
    const params = new URLSearchParams(window.location.search);
    params.delete("region");
    const suffix = params.toString() ? `?${params.toString()}` : "";
    window.location.replace(`${findRegion(query.region).page}${suffix}`);
    return;
  }

  function optionsFor(values) {
    return ["All", ...Array.from(new Set(values)).sort()];
  }

  function setSelectOptions(target, values) {
    target.innerHTML = optionsFor(values)
      .map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`)
      .join("");
  }

  function normalize(value) {
    return String(value || "").trim().toLowerCase();
  }

  function collectParams() {
    return {
      search: normalize(searchEl.value),
      category: categoryEl.value,
      artist: artistEl.value,
      sort: sortEl.value
    };
  }

  function showSkeletons(count = 6) {
    songsGrid.innerHTML = Array.from({ length: count })
      .map(() => '<div class="skeleton skeleton-card"></div>')
      .join("");
  }

  let latestRequest = 0;
  let regionHasSongs = true;

  async function filterSongs() {
    const { search, category, artist, sort } = collectParams();
    const requestId = ++latestRequest;

    showSkeletons();

    const songs = (await getSongs({
      search: search || "",
      region: fixedRegion,
      section: fixedSection,
      category: category === "All" ? "" : category,
      artist: artist === "All" ? "" : artist,
      sort
    })).filter(inThisList);

    // Ignore responses that arrive after a newer search has started.
    if (requestId !== latestRequest) {
      return;
    }

    if (!songs.length) {
      const label = fixedSection ? "Women’s" : escapeHtml(findRegion(fixedRegion)?.label || fixedRegion);
      songsGrid.innerHTML = regionHasSongs
        ? '<article class="card empty-state"><h3>No songs match</h3><p>Try a different search, or set Category and Artist back to “All”.</p></article>'
        : `<article class="card empty-state"><h3>${label} songs are coming soon</h3><p>These songs are being added to the archive. Please check back soon.</p></article>`;
    } else {
      songsGrid.innerHTML = songs.map((song, i) => cardHTML(song, "../", i)).join("");
    }
    countEl.textContent = `${songs.length} song${songs.length === 1 ? "" : "s"}`;
  }

  async function bootstrap() {
    showSkeletons();

    const [allSongs, categories] = await Promise.all([
      getSongs({ sort: "latest", region: fixedRegion, section: fixedSection }),
      fixedRegion || fixedSection ? Promise.resolve(null) : getCategories()
    ]);
    const songs = allSongs.filter(inThisList);
    regionHasSongs = songs.length > 0;

    // On a region or collection page, only offer categories and artists that have songs there.
    setSelectOptions(categoryEl, categories || songs.map((song) => song.category));
    setSelectOptions(artistEl, songs.flatMap(songPeople));

    if (query.category) {
      categoryEl.value = query.category;
    }
    if (query.artist) {
      artistEl.value = query.artist;
    }
    if (query.sort && ["latest", "alphabetical"].includes(query.sort)) {
      sortEl.value = query.sort;
    }
    if (query.search) {
      searchEl.value = query.search;
    }
    // A value that isn't in the list leaves the select blank; fall back to "All".
    [categoryEl, artistEl].forEach((select) => {
      if (!select.value) {
        select.value = "All";
      }
    });

    // Debounce typing so 100+ songs aren't refetched on every keystroke.
    let debounceTimer;
    const runFilter = () => {
      filterSongs().catch((error) => {
        songsGrid.innerHTML = `<article class="card empty-state"><h3>Could not load songs</h3><p>${escapeHtml(error.message)}. The server may be waking up; please refresh in a moment.</p></article>`;
      });
    };
    searchEl.addEventListener("input", () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(runFilter, 300);
    });
    [categoryEl, artistEl, sortEl].forEach((input) => {
      input.addEventListener("change", runFilter);
    });

    await filterSongs();
  }

  bootstrap().catch((error) => {
    songsGrid.innerHTML = `<article class="card empty-state"><h3>Could not load songs</h3><p>${escapeHtml(error.message)}. The server may be waking up; please refresh in a moment.</p></article>`;
  });
})();
