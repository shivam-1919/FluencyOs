export function isSpeechRecognitionSupported() {
  return Boolean(
    typeof window !== "undefined" &&
      (window.SpeechRecognition || window.webkitSpeechRecognition)
  );
}

export function isSpeechSynthesisSupported() {
  return Boolean(typeof window !== "undefined" && "speechSynthesis" in window);
}

export function speakText(text, { rate = 1.0, onEnd } = {}) {
  if (!isSpeechSynthesisSupported() || !text) {
    if (onEnd) onEnd();
    return false;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  utterance.rate = rate;
  utterance.pitch = 1.0;

  const voices = window.speechSynthesis.getVoices();
  const preferred =
    voices.find((v) => v.lang.startsWith("en") && !v.name.toLowerCase().includes("uk")) ||
    voices.find((v) => v.lang.startsWith("en"));
  if (preferred) {
    utterance.voice = preferred;
  }
  if (onEnd) {
    utterance.onend = onEnd;
    utterance.onerror = onEnd;
  }
  window.speechSynthesis.speak(utterance);
  return true;
}

export function stopSpeaking() {
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}

export function createSpeechRecognizer({ onTranscript, onPauseDetected, onError }) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) return null;

  const recognition = new SpeechRec();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = "en-US";

  let finalText = "";
  let lastResultAt = Date.now();

  recognition.onresult = (event) => {
    const now = Date.now();
    const gapSec = (now - lastResultAt) / 1000;
    if (gapSec >= 1.8 && finalText.length > 0 && onPauseDetected) {
      onPauseDetected(gapSec);
    }
    lastResultAt = now;

    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const piece = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalText += `${piece} `;
      } else {
        interim += piece;
      }
    }
    if (onTranscript) {
      onTranscript(`${finalText}${interim}`.trim());
    }
  };

  recognition.onerror = (event) => {
    if (onError) onError(event.error || "speech-recognition-error");
  };

  return recognition;
}
