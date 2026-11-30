/**
 * 左下角吉祥物自由拖曳模組
 * 支援桌機滑鼠與行動裝置觸控，可拖曳至網頁任何位置並防止移出視窗邊界
 */
(() => {
  const mascot = document.getElementById('mascot-widget');
  if (!mascot) return;

  let isDragging = false;
  let pointerId = null;
  let offsetX = 0;
  let offsetY = 0;
  let hasMoved = false;

  function clampPosition(left, top) {
    const rect = mascot.getBoundingClientRect();
    const maxLeft = Math.max(0, window.innerWidth - rect.width);
    const maxTop = Math.max(0, window.innerHeight - rect.height);
    return {
      left: Math.min(Math.max(0, left), maxLeft),
      top: Math.min(Math.max(0, top), maxTop),
    };
  }

  mascot.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();

    const rect = mascot.getBoundingClientRect();
    isDragging = true;
    pointerId = e.pointerId;
    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;

    if (!hasMoved) {
      mascot.style.left = `${rect.left}px`;
      mascot.style.top = `${rect.top}px`;
      mascot.style.bottom = 'auto';
      mascot.style.right = 'auto';
      hasMoved = true;
    }

    mascot.classList.add('is-dragging');
    mascot.setPointerCapture(pointerId);
  });

  mascot.addEventListener('pointermove', (e) => {
    if (!isDragging || e.pointerId !== pointerId) return;
    e.stopPropagation();

    const next = clampPosition(e.clientX - offsetX, e.clientY - offsetY);
    mascot.style.left = `${next.left}px`;
    mascot.style.top = `${next.top}px`;
  });

  function endDrag(e) {
    if (!isDragging || e.pointerId !== pointerId) return;
    e.stopPropagation();

    isDragging = false;
    mascot.classList.remove('is-dragging');
    try {
      mascot.releasePointerCapture(pointerId);
    } catch (_) {
      // 忽略已釋放狀態
    }
    pointerId = null;
  }

  mascot.addEventListener('pointerup', endDrag);
  mascot.addEventListener('pointercancel', endDrag);

  window.addEventListener('resize', () => {
    if (!hasMoved) return;
    const rect = mascot.getBoundingClientRect();
    const clamped = clampPosition(rect.left, rect.top);
    mascot.style.left = `${clamped.left}px`;
    mascot.style.top = `${clamped.top}px`;
  });
})();
