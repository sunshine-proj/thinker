/**
 * "Read it to me" for the Games arcade: reads short texts aloud with the browser's speech
 * synthesis, for children who are still learning to read. It works offline where the
 * device has a built-in voice. Reading is started only by the learner pressing a button,
 * so it is not silenced by the sound mute switch.
 */
export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

export function speak(text: string, language = "en"): boolean {
  if (!canSpeak() || !text.trim()) {
    return false;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = language;
  utterance.rate = 0.95;
  window.speechSynthesis.speak(utterance);
  return true;
}

export function stopSpeaking(): void {
  if (canSpeak()) {
    window.speechSynthesis.cancel();
  }
}
