// Search compares text without accents or capitals, so "papeleria" finds "Papelería".
export function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

// The words a person typed that are worth searching for: one-letter words match almost anything.
export function searchWords(text: string): string[] {
  return normalize(text).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 2);
}
