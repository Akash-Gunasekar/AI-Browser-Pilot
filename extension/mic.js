// Chrome never shows the microphone prompt inside a side panel, so voice input asks here instead:
// a normal extension page can show the prompt, and the answer is remembered for the whole extension.
const msg = document.getElementById("msg");
const say = (text, cls) => { msg.textContent = text; msg.className = cls || ""; };

async function ask() {
  say("Waiting for your answer in Chrome's prompt…");
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());             // we only needed the permission
    say("Microphone allowed. You can close this window.", "ok");
    chrome.runtime.sendMessage({ t: "mic-granted" }).catch(() => {});
    setTimeout(() => window.close(), 1200);
  } catch (e) {
    say(e.name === "NotAllowedError"
      ? "Access was blocked. Click the lock icon next to the address, set Microphone to Allow, then press the button again."
      : e.name === "NotFoundError" ? "No microphone was found on this computer." : `Could not use the microphone (${e.name}).`, "bad");
  }
}
document.getElementById("allow").addEventListener("click", ask);
