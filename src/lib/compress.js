/* Photo -> small JPEG (usually 40-120 KB, never above 1 MB). Runs after the member is already saved, so the form never waits. */
export async function compressImage(file, { max = 720, target = 140 * 1024, hard = 900 * 1024 } = {}) {
  if (!file || file.size > 25 * 1024 * 1024) throw new Error('Photo is too big (max 25 MB).');
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not read this photo.')); i.src = URL.createObjectURL(file); }); }
  const w0 = bmp.width || bmp.naturalWidth, h0 = bmp.height || bmp.naturalHeight;
  let scale = Math.min(1, max / Math.max(w0, h0)), q = 0.82, blob = null;
  for (let i = 0; i < 9; i++) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w0 * scale)); c.height = Math.max(1, Math.round(h0 * scale));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
    blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= target) break;
    if (q > 0.56) q -= 0.1; else scale *= 0.8;
    await new Promise(r => setTimeout(r));
  }
  if (bmp.close) bmp.close();
  if (!blob || blob.size > hard) throw new Error('Could not shrink this photo. Try another one.');
  return blob;
}
