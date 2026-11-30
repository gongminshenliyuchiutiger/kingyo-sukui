/**
 * 程式生成日式風格 3D 貼圖工具
 * 包含檜木紋、水池鵝卵石底紋、祭典青海波背景與動態破損和紙貼圖
 */
window.GameTextures = (() => {
  /** 日式檜木紋理 */
  function createHinokiWoodTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#c89b66';
    ctx.fillRect(0, 0, 512, 512);

    // 木紋年輪與絲紋
    for (let y = 0; y < 512; y += 2) {
      const wave = Math.sin(y * 0.05) * 10 + Math.cos(y * 0.015) * 14;
      const shade = 165 + Math.floor(Math.sin((y + wave) * 0.12) * 24);
      ctx.fillStyle = `rgb(${shade + 35}, ${shade - 8}, ${shade - 62})`;
      ctx.fillRect(0, y, 512, 2);
    }

    // 細微纖維雜訊
    ctx.globalAlpha = 0.08;
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#5c3818' : '#f5d9a8';
      ctx.fillRect(0, Math.random() * 512, 512, 1 + Math.random() * 2);
    }
    ctx.globalAlpha = 1;

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  /** 水池底部的淡藍水光與小石子紋理 */
  function createPoolFloorTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 360);
    grad.addColorStop(0, '#5ec8dc');
    grad.addColorStop(0.65, '#3b9eb8');
    grad.addColorStop(1, '#266d85');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // 柔和方磚格紋（傳統撈金魚水槽磁磚感）
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    const step = 64;
    for (let x = 0; x <= 512; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (let y = 0; y <= 512; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    // 散落水底小鵝卵石
    const pebbleColors = ['#d8d1c5', '#b8b2a6', '#7d8a8e', '#c9a684', '#e8dec8'];
    for (let i = 0; i < 95; i++) {
      const px = Math.random() * 512;
      const py = Math.random() * 512;
      const rx = 5 + Math.random() * 9;
      const ry = 4 + Math.random() * 7;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.random() * Math.PI);
      ctx.fillStyle = pebbleColors[Math.floor(Math.random() * pebbleColors.length)];
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }

  /** 祭典攤位桌布（深藍和風青海波紋） */
  function createFestivalTableTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#142033';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(245, 194, 73, 0.14)';
    ctx.lineWidth = 1.5;

    const r = 32;
    for (let row = 0; row <= 10; row++) {
      for (let col = -1; col <= 5; col++) {
        const cx = col * r * 2 + (row % 2 === 0 ? 0 : r);
        const cy = row * r * 0.6;
        for (let k = 1; k <= 3; k++) {
          ctx.beginPath();
          ctx.arc(cx, cy, (r * k) / 3, Math.PI, 0);
          ctx.stroke();
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    return tex;
  }

  /**
   * 紙網（ポイ）動態和紙貼圖
   * 根據耐久度（0~100）動態呈現乾燥白紙 -> 浸水半透 -> 出現裂縫 -> 破洞
   */
  function createPoiPaperController() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);

    function redraw(durability, isBroken) {
      ctx.clearRect(0, 0, 256, 256);

      const ratio = Math.max(0, Math.min(1, durability / 100));
      // 乾燥時偏雪白不透，浸水後逐漸半透明偏藍灰
      const alpha = isBroken ? 0.58 : 0.42 + ratio * 0.48;
      const r = Math.floor(220 + ratio * 35);
      const g = Math.floor(228 + ratio * 25);
      const b = Math.floor(236 + ratio * 16);

      ctx.save();
      ctx.beginPath();
      ctx.arc(128, 128, 122, 0, Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
      ctx.fill();

      // 和紙纖維感
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.18 + ratio * 0.2})`;
      ctx.lineWidth = 1;
      for (let i = 0; i < 36; i++) {
        const a1 = (i * 1.7) % (Math.PI * 2);
        const a2 = a1 + 1.1;
        ctx.beginPath();
        ctx.moveTo(128 + Math.cos(a1) * 110, 128 + Math.sin(a1) * 110);
        ctx.lineTo(128 + Math.cos(a2) * 110, 128 + Math.sin(a2) * 110);
        ctx.stroke();
      }

      // 耐久低於 50% 開始出現小裂縫
      if (ratio < 0.5 && !isBroken) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.lineWidth = 3 + (0.5 - ratio) * 12;
        ctx.beginPath();
        ctx.moveTo(108, 118);
        ctx.lineTo(128, 126);
        ctx.lineTo(148, 138);
        ctx.stroke();

        if (ratio < 0.25) {
          ctx.beginPath();
          ctx.arc(128, 128, (0.25 - ratio) * 90, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 破損狀態：撕裂大洞
      if (isBroken) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        const points = 12;
        for (let i = 0; i < points; i++) {
          const ang = (i / points) * Math.PI * 2;
          const rad = i % 2 === 0 ? 78 : 52;
          const x = 128 + Math.cos(ang) * rad;
          const y = 128 + Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
      texture.needsUpdate = true;
    }

    redraw(100, false);
    return { texture, redraw };
  }

  return {
    createHinokiWoodTexture,
    createPoolFloorTexture,
    createFestivalTableTexture,
    createPoiPaperController,
  };
})();
