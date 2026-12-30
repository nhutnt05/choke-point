/** Opens the share sheet on phones, copies on computers, and shows the link if neither works. */
export async function share(text: string, url: string, note: HTMLElement): Promise<void> {
  if (matchMedia('(pointer: coarse)').matches && navigator.share) {
    try { await navigator.share({ text, url }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    note.textContent = 'Copied. Paste it to a friend.';
  } catch {
    note.innerHTML = '<label>Copy this link: <input readonly></label>';
    const box = note.querySelector('input')!;
    box.value = url; box.focus(); box.select();
  }
}

export function speak(text: string): void {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}
