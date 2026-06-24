// Pronunciation playback: prefer a real recording, fall back to text-to-speech.

export const speak = (text, accent, rate = 0.95) => {
  try {
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = accent || "en-GB"; u.rate = rate;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch (_) {}
};

export const pronounce = (word, accent, rate = 0.95) => {
  if (word?.audio) { try { const a = new Audio(word.audio); a.playbackRate = rate; a.play(); return; } catch (_) {} }
  speak(word?.term || "", accent, rate);
};
