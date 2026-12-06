/**
 * RoadGuard V2 — Zero-Rerender Holographic Reflective Border & Cursor Spotlight
 * Kế thừa trực tiếp từ supervisor-roadguard-preview.html, tối ưu theo nguyên tắc UI/Performance:
 * - Một delegated pointermove listener duy nhất trên document + requestAnimationFrame.
 * - Chỉ cập nhật CSS variables (--mx, --my) trực tiếp trên DOM card (không React re-render).
 * - Tôn trọng Touch, prefers-reduced-motion và [data-reduced-motion="true"].
 * - Tuyệt đối không gắn lên bảng dữ liệu (.rg-table-wrap).
 */
(() => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let rafId = 0;
  let pendingCard = null;
  let pendingX = 0;
  let pendingY = 0;

  const isReducedMotion = () =>
    document.documentElement.getAttribute('data-reduced-motion') === 'true' ||
    reducedMotionQuery.matches;

  const flushSpotlight = () => {
    rafId = 0;
    const card = pendingCard;
    pendingCard = null;
    if (!card || !card.isConnected || isReducedMotion()) return;

    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const mx = (((pendingX - rect.left) / rect.width) * 100).toFixed(1) + '%';
    const my = (((pendingY - rect.top) / rect.height) * 100).toFixed(1) + '%';

    card.style.setProperty('--mx', mx);
    card.style.setProperty('--my', my);

    if (card.hasAttribute('data-holo-readout')) {
      window.dispatchEvent(
        new CustomEvent('roadguard:holo-pointer', {
          detail: { mx, my, id: card.id || card.getAttribute('data-holo-id') || '' },
        })
      );
    }
  };

  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch' || isReducedMotion()) return;
      const target = e.target;
      if (!(target instanceof Element)) return;
      const card = target.closest('.rg-holo-interactive, .rg-holo-surface');
      if (!card || card.closest('.rg-table-wrap')) return;

      pendingCard = card;
      pendingX = e.clientX;
      pendingY = e.clientY;
      if (!rafId) {
        rafId = window.requestAnimationFrame(flushSpotlight);
      }
    },
    { passive: true }
  );

  // Public helper for keyboard/test verification
  window.RoadGuardHolo = {
    updateCardPoint(card, mxPercent, myPercent) {
      if (!card) return;
      const mx = typeof mxPercent === 'number' ? `${mxPercent.toFixed(1)}%` : String(mxPercent);
      const my = typeof myPercent === 'number' ? `${myPercent.toFixed(1)}%` : String(myPercent);
      card.style.setProperty('--mx', mx);
      card.style.setProperty('--my', my);
    },
  };
})();
