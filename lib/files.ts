/** Hands the visitor a file. */
export function saveFile(filename: string, text: string, type: string) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: filename });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
