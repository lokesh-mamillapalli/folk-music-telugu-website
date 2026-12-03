(function () {
  const host = window.location.hostname;
  const isLocal = host === "localhost" || host === "127.0.0.1";

  window.FolkSiteConfig = {
    API_BASE: isLocal ? "" : "https://folk-music-telugu-website.onrender.com",
    AUTH_TOKEN_KEY: "folkSite.adminToken",

    // Play recordings on the song page (true), or only link out to where each recording is
    // published (false). Off by default because the recordings belong to their artists and labels.
    // Turning it on also needs AUDIO_PLAYBACK=on on the server, which runs the audio stream.
    AUDIO_PLAYBACK: false
  };
})();
