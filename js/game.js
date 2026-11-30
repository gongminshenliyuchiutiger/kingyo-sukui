/**
 * 3D 金魚すくい（日式夏祭撈金魚）主遊戲引擎（細節強化版）
 * 包含：
 * - 3D 檜木水池、動態波紋水面、水底柔光投影、水草與鵝卵石
 * - 水面發光瞄準環（金魚進入範圍即時亮金提示）
 * - 4 種精緻 3D 金魚 AI（和金、出目金、琉金、黃金錦鯉）與氣泡／閃光粒子
 * - 動態破損紙網（Poi）、池邊 3D 備用紙網托盤、日式漆器接魚碗
 * - 夏夜螢火蟲氛圍粒子、鏡頭微震回饋、手機觸控防遮擋偏移、鍵盤快捷鍵
 */
(() => {
  'use strict';

  // ==================== 遊戲常數設定 ====================
  const POOL_W = 10.4;
  const POOL_D = 7.2;
  const POOL_HALF_W = POOL_W / 2 - 0.65;
  const POOL_HALF_D = POOL_D / 2 - 0.65;
  const WATER_Y = 0.0;
  const FLOOR_Y = -1.14;
  const GAME_DURATION = 60; // 每局 60 秒
  const MAX_POI_LIVES = 3;  // 每局 3 張紙網
  const POI_RADIUS = 1.05;  // 紙網半徑

  // 金魚品種定義
  const FISH_TYPES = [
    {
      id: 'wakin',
      name: '和金',
      score: 10,
      weight: 10,
      speed: 1.55,
      scale: 0.85,
      bodyColor: 0xf04124,
      finColor: 0xff8a65,
      spotColor: 0xffffff,
      probability: 0.48,
      bigEyes: false,
      rare: false,
    },
    {
      id: 'demekin',
      name: '出目金',
      score: 25,
      weight: 16,
      speed: 1.9,
      scale: 0.9,
      bodyColor: 0x22252e,
      finColor: 0x3b4052,
      spotColor: null,
      probability: 0.27,
      bigEyes: true,
      rare: false,
    },
    {
      id: 'ryukin',
      name: '琉金',
      score: 40,
      weight: 26,
      speed: 1.45,
      scale: 1.12,
      bodyColor: 0xffffff,
      finColor: 0xf44336,
      spotColor: 0xe53935,
      probability: 0.17,
      bigEyes: false,
      rare: false,
    },
    {
      id: 'goldkoi',
      name: '黃金錦鯉',
      score: 100,
      weight: 34,
      speed: 2.55,
      scale: 1.18,
      bodyColor: 0xffc400,
      finColor: 0xffe57f,
      spotColor: 0xfff8e1,
      probability: 0.08,
      bigEyes: false,
      rare: true,
    },
  ];

  // ==================== DOM 參照 ====================
  const container = document.getElementById('game-container');
  const canvas = document.getElementById('game-canvas');
  const floatingLayer = document.getElementById('floating-layer');

  const scoreEl = document.getElementById('score-val');
  const caughtEl = document.getElementById('caught-val');
  const timerEl = document.getElementById('timer-val');
  const timerPill = timerEl.closest('.stat-pill');
  const poiLivesEl = document.getElementById('poi-lives');
  const durabilityBar = document.getElementById('durability-bar');
  const durabilityPct = document.getElementById('durability-pct');
  const comboBadge = document.getElementById('combo-badge');
  const comboText = document.getElementById('combo-text');
  const controlHint = document.getElementById('control-hint');

  const startModal = document.getElementById('start-modal');
  const gameoverModal = document.getElementById('gameover-modal');
  const helpModal = document.getElementById('help-modal');

  const btnStart = document.getElementById('btn-start-game');
  const btnPlayAgain = document.getElementById('btn-play-again');
  const btnRestart = document.getElementById('btn-restart');
  const btnSound = document.getElementById('btn-sound');
  const btnHelp = document.getElementById('btn-help');
  const btnCloseHelp = document.getElementById('btn-close-help');

  const finalScoreEl = document.getElementById('final-score');
  const finalCaughtEl = document.getElementById('final-caught');
  const finalComboEl = document.getElementById('final-combo');
  const bestScoreEl = document.getElementById('best-score');
  const resultRankEl = document.getElementById('result-rank');
  const gameoverTitleEl = document.getElementById('gameover-title');
  const gameoverReasonEl = document.getElementById('gameover-reason');

  const cntWakinEl = document.getElementById('cnt-wakin');
  const cntDemekinEl = document.getElementById('cnt-demekin');
  const cntRyukinEl = document.getElementById('cnt-ryukin');
  const cntGoldkoiEl = document.getElementById('cnt-goldkoi');

  // ==================== Three.js 場景變數 ====================
  let scene, camera, renderer;
  let waterMesh, waterGeo;
  let poiGroup, poiPaperCtrl, poiRingMesh, aimRingMesh;
  let bowlGroup, bowlPos;
  let baseCamPos = new THREE.Vector3(0.6, 10.6, 8.8);
  let baseCamLook = new THREE.Vector3(0.6, -0.4, 0.0);

  const sparePoiMeshes = [];
  const fishList = [];
  const bowlFishList = [];
  const flyingFishList = [];
  const ripples = [];
  const splashParticles = [];
  const bubbles = [];
  const fireflies = [];
  const waterPlants = [];

  // 共用幾何體以提升效能
  const shadowGeo = new THREE.CircleGeometry(0.36, 16);
  shadowGeo.rotateX(-Math.PI / 2);
  const bubbleGeo = new THREE.SphereGeometry(0.04, 6, 6);
  const sparkGeo = new THREE.SphereGeometry(0.052, 6, 6);

  // 光線投射（滑鼠／觸控轉 3D 水面座標）
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2(0, 0);
  const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const rayTarget = new THREE.Vector3();

  // ==================== 遊戲狀態 ====================
  const state = {
    playing: false,
    paused: false,
    score: 0,
    caught: 0,
    combo: 0,
    maxCombo: 0,
    counts: { wakin: 0, demekin: 0, ryukin: 0, goldkoi: 0 },
    timeLeft: GAME_DURATION,
    poiLives: MAX_POI_LIVES,
    durability: 100,
    poiBroken: false,
    poiReplacing: false,
    isDipping: false,
    scoopAnimTime: 0,
    shakeTime: 0,
    shakePower: 0,
    nextChimeAt: 5,
    poiTarget: new THREE.Vector3(0, 0, 0),
    poiCurrent: new THREE.Vector3(0, 0.75, 0),
    lastPoiPos: new THREE.Vector3(0, 0.75, 0),
    lastRippleAt: 0,
    hintHidden: false,
    bestScore: Number(localStorage.getItem('goldfish_3d_best_score') || 0),
  };

  // ==================== 初始化 3D 場景 ====================
  function initScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f1a2d);
    scene.fog = new THREE.FogExp2(0x0f1a2d, 0.026);

    camera = new THREE.PerspectiveCamera(44, 1, 0.1, 100);

    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;

    setupLights();
    buildEnvironment();
    buildBowl();
    buildSparePoiTray();
    buildPoi();
    buildAimRing();
    buildFireflies();

    updateCameraAndResize();
    window.addEventListener('resize', updateCameraAndResize);

    // 預先生成觀賞魚群，讓開始畫面背景就生動游動
    spawnInitialFish(15);
  }

  function setupLights() {
    const ambient = new THREE.AmbientLight(0xd9e8ff, 0.74);
    scene.add(ambient);

    const lanternLight = new THREE.DirectionalLight(0xffe1b0, 1.08);
    lanternLight.position.set(5, 13, 6);
    lanternLight.castShadow = true;
    lanternLight.shadow.mapSize.width = 1024;
    lanternLight.shadow.mapSize.height = 1024;
    lanternLight.shadow.camera.near = 2;
    lanternLight.shadow.camera.far = 30;
    const d = 9;
    lanternLight.shadow.camera.left = -d;
    lanternLight.shadow.camera.right = d;
    lanternLight.shadow.camera.top = d;
    lanternLight.shadow.camera.bottom = -d;
    lanternLight.shadow.bias = -0.001;
    scene.add(lanternLight);

    const waterGlow = new THREE.PointLight(0x5ed6f5, 0.8, 18);
    waterGlow.position.set(0, 3.2, 0);
    scene.add(waterGlow);

    const warmPoint = new THREE.PointLight(0xff6b3d, 0.7, 16);
    warmPoint.position.set(-6.5, 4.5, -4.5);
    scene.add(warmPoint);
  }

  /** 建立祭典桌布、檜木水槽、水底石子、水草與動態水面 */
  function buildEnvironment() {
    const woodTex = window.GameTextures.createHinokiWoodTexture();
    const floorTex = window.GameTextures.createPoolFloorTexture();
    const tableTex = window.GameTextures.createFestivalTableTexture();

    const tableMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(48, 38),
      new THREE.MeshStandardMaterial({
        map: tableTex,
        roughness: 0.9,
        metalness: 0.05,
      })
    );
    tableMesh.rotation.x = -Math.PI / 2;
    tableMesh.position.y = -1.25;
    tableMesh.receiveShadow = true;
    scene.add(tableMesh);

    const poolFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(POOL_W, POOL_D),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.75,
        metalness: 0.05,
      })
    );
    poolFloor.rotation.x = -Math.PI / 2;
    poolFloor.position.y = -1.16;
    poolFloor.receiveShadow = true;
    scene.add(poolFloor);

    const woodMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.62,
      metalness: 0.04,
    });

    const wallH = 1.65;
    const wallT = 0.55;
    const wallY = -0.42;

    const topWall = new THREE.Mesh(new THREE.BoxGeometry(POOL_W + wallT * 2, wallH, wallT), woodMat);
    topWall.position.set(0, wallY, -(POOL_D / 2 + wallT / 2));
    topWall.castShadow = true;
    topWall.receiveShadow = true;
    scene.add(topWall);

    const botWall = topWall.clone();
    botWall.position.z = POOL_D / 2 + wallT / 2;
    scene.add(botWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, POOL_D), woodMat);
    leftWall.position.set(-(POOL_W / 2 + wallT / 2), wallY, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    scene.add(leftWall);

    const rightWall = leftWall.clone();
    rightWall.position.x = POOL_W / 2 + wallT / 2;
    scene.add(rightWall);

    // 四角朱紅金屬飾件
    const cornerMat = new THREE.MeshStandardMaterial({
      color: 0xc92c1e,
      roughness: 0.35,
      metalness: 0.35,
    });
    const corners = [
      [-(POOL_W / 2 + wallT / 2), -(POOL_D / 2 + wallT / 2)],
      [POOL_W / 2 + wallT / 2, -(POOL_D / 2 + wallT / 2)],
      [-(POOL_W / 2 + wallT / 2), POOL_D / 2 + wallT / 2],
      [POOL_W / 2 + wallT / 2, POOL_D / 2 + wallT / 2],
    ];
    corners.forEach(([cx, cz]) => {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.06, 0.14, wallT + 0.06), cornerMat);
      cap.position.set(cx, wallY + wallH / 2 + 0.03, cz);
      scene.add(cap);
    });

    // 水池立體鵝卵石點綴
    const stoneColors = [0xd6cfc2, 0xa8a298, 0x7b888c, 0xc7a782];
    for (let i = 0; i < 18; i++) {
      const stone = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.18 + Math.random() * 0.18, 1),
        new THREE.MeshStandardMaterial({
          color: stoneColors[i % stoneColors.length],
          roughness: 0.85,
        })
      );
      stone.scale.set(1.2, 0.45, 0.9);
      stone.position.set(
        (Math.random() - 0.5) * (POOL_W - 1.2),
        -1.08,
        (Math.random() - 0.5) * (POOL_D - 1.2)
      );
      stone.rotation.y = Math.random() * Math.PI;
      scene.add(stone);
    }

    // 水草叢
    const plantSpots = [
      [-POOL_W / 2 + 0.65, -POOL_D / 2 + 0.65],
      [POOL_W / 2 - 0.7, -POOL_D / 2 + 0.65],
      [-POOL_W / 2 + 0.7, POOL_D / 2 - 0.65],
    ];
    const plantMat = new THREE.MeshStandardMaterial({
      color: 0x2e8b57,
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
    plantSpots.forEach(([px, pz]) => {
      for (let k = 0; k < 5; k++) {
        const blade = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.9), plantMat);
        blade.position.set(px + (Math.random() - 0.5) * 0.35, -0.75, pz + (Math.random() - 0.5) * 0.35);
        blade.rotation.y = Math.random() * Math.PI;
        blade.userData = { phase: Math.random() * Math.PI * 2 };
        scene.add(blade);
        waterPlants.push(blade);
      }
    });

    // 半透明動態水面
    waterGeo = new THREE.PlaneGeometry(POOL_W, POOL_D, 28, 20);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x62d5f0,
      transparent: true,
      opacity: 0.35,
      roughness: 0.12,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
    });
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = WATER_Y;
    scene.add(waterMesh);
  }

  /** 建立日式漆器接魚碗 */
  function buildBowl() {
    bowlGroup = new THREE.Group();
    bowlPos = new THREE.Vector3(POOL_W / 2 + 1.85, -0.55, 1.5);
    bowlGroup.position.copy(bowlPos);

    const outerGeo = new THREE.CylinderGeometry(1.15, 0.72, 0.78, 32, 1, true);
    const outerMesh = new THREE.Mesh(
      outerGeo,
      new THREE.MeshStandardMaterial({ color: 0x1a1514, roughness: 0.25, metalness: 0.2, side: THREE.FrontSide })
    );
    outerMesh.castShadow = true;
    bowlGroup.add(outerMesh);

    const innerMesh = new THREE.Mesh(
      outerGeo,
      new THREE.MeshStandardMaterial({ color: 0xb82218, roughness: 0.22, metalness: 0.15, side: THREE.BackSide })
    );
    bowlGroup.add(innerMesh);

    const bottomMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.72, 28),
      new THREE.MeshStandardMaterial({ color: 0x991b12, roughness: 0.3 })
    );
    bottomMesh.rotation.x = -Math.PI / 2;
    bottomMesh.position.y = -0.37;
    bowlGroup.add(bottomMesh);

    const rimMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.045, 12, 36),
      new THREE.MeshStandardMaterial({ color: 0xf5c249, roughness: 0.25, metalness: 0.7 })
    );
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.y = 0.39;
    bowlGroup.add(rimMesh);

    const bowlWater = new THREE.Mesh(
      new THREE.CircleGeometry(1.03, 28),
      new THREE.MeshPhysicalMaterial({ color: 0x72def5, transparent: true, opacity: 0.48, roughness: 0.1 })
    );
    bowlWater.rotation.x = -Math.PI / 2;
    bowlWater.position.y = 0.18;
    bowlGroup.add(bowlWater);

    scene.add(bowlGroup);
  }

  /** 建立池邊右側上方 3D 備用紙網木托盤 */
  function buildSparePoiTray() {
    const trayGroup = new THREE.Group();
    trayGroup.position.set(POOL_W / 2 + 1.85, -1.08, -1.65);

    const tray = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.18, 2.5),
      new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.7 })
    );
    tray.receiveShadow = true;
    trayGroup.add(tray);

    const ringMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.4 });
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xfdf8ee, roughness: 0.9, side: THREE.DoubleSide });

    for (let i = 0; i < MAX_POI_LIVES - 1; i++) {
      const miniPoi = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 10, 24), ringMat);
      ring.rotation.x = Math.PI / 2;
      miniPoi.add(ring);

      const paper = new THREE.Mesh(new THREE.CircleGeometry(0.6, 24), paperMat);
      paper.rotation.x = -Math.PI / 2;
      miniPoi.add(paper);

      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.0, 8), ringMat);
      handle.rotation.x = Math.PI / 2;
      handle.position.set(0, 0, 1.1);
      miniPoi.add(handle);

      miniPoi.position.set(0, 0.15 + i * 0.11, -0.35);
      miniPoi.rotation.y = (i - 0.5) * 0.22;
      trayGroup.add(miniPoi);
      sparePoiMeshes.push(miniPoi);
    }

    scene.add(trayGroup);
  }

  function updateSparePoiTray() {
    // 備用紙網顯示數量 = 剩餘紙網 - 1（手中正在用一張）
    const spares = Math.max(0, state.poiLives - 1);
    sparePoiMeshes.forEach((m, idx) => {
      m.visible = idx < spares;
    });
  }

  /** 建立 3D 撈魚紙網（ポイ / Poi） */
  function buildPoi() {
    poiGroup = new THREE.Group();

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xe63946,
      roughness: 0.35,
      metalness: 0.1,
    });

    poiRingMesh = new THREE.Mesh(new THREE.TorusGeometry(POI_RADIUS, 0.065, 14, 40), frameMat);
    poiRingMesh.rotation.x = Math.PI / 2;
    poiRingMesh.castShadow = true;
    poiGroup.add(poiRingMesh);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 2.05, 12), frameMat);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0, 0.02, POI_RADIUS + 0.98);
    handle.castShadow = true;
    poiGroup.add(handle);

    const handleTip = new THREE.Mesh(
      new THREE.TorusGeometry(0.075, 0.02, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0xf5c249, roughness: 0.3, metalness: 0.6 })
    );
    handleTip.rotation.x = Math.PI / 2;
    handleTip.position.set(0, 0.02, POI_RADIUS + 2.02);
    poiGroup.add(handleTip);

    poiPaperCtrl = window.GameTextures.createPoiPaperController();
    const paperMat = new THREE.MeshStandardMaterial({
      map: poiPaperCtrl.texture,
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide,
      roughness: 0.85,
    });
    const paperMesh = new THREE.Mesh(new THREE.CircleGeometry(POI_RADIUS - 0.03, 36), paperMat);
    paperMesh.rotation.x = -Math.PI / 2;
    paperMesh.position.y = -0.01;
    poiGroup.add(paperMesh);

    poiGroup.position.set(0, 0.75, 0);
    scene.add(poiGroup);
  }

  /** 建立水面瞄準發光環（讓 3D 深度對焦更直覺精準） */
  function buildAimRing() {
    const geo = new THREE.RingGeometry(POI_RADIUS * 0.88, POI_RADIUS * 0.98, 40);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    });
    aimRingMesh = new THREE.Mesh(geo, mat);
    aimRingMesh.position.y = WATER_Y + 0.03;
    scene.add(aimRingMesh);
  }

  /** 建立夏夜漂浮暖金螢火蟲微光 */
  function buildFireflies() {
    const geo = new THREE.SphereGeometry(0.055, 6, 6);
    for (let i = 0; i < 22; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffb74d : 0xffe57f,
        transparent: true,
        opacity: 0.7,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const bx = (Math.random() - 0.5) * 18;
      const by = 0.8 + Math.random() * 4.2;
      const bz = (Math.random() - 0.5) * 14;
      mesh.position.set(bx, by, bz);
      scene.add(mesh);
      fireflies.push({
        mesh,
        bx,
        by,
        bz,
        speed: 0.6 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  /** 建立精緻 3D 金魚模型與水底投影 */
  function createFishMesh(type) {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: type.bodyColor,
      roughness: type.rare ? 0.18 : 0.35,
      metalness: type.rare ? 0.52 : 0.08,
      emissive: type.rare ? 0x4a3200 : 0x000000,
      emissiveIntensity: type.rare ? 0.35 : 0,
    });

    const finMat = new THREE.MeshStandardMaterial({
      color: type.finColor,
      transparent: true,
      opacity: 0.84,
      roughness: 0.3,
      side: THREE.DoubleSide,
    });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), bodyMat);
    body.scale.set(0.75, 0.88, 1.55);
    body.castShadow = true;
    group.add(body);

    // 身上斑紋或丹頂紅點
    if (type.spotColor !== null) {
      const spotMat = new THREE.MeshStandardMaterial({ color: type.spotColor, roughness: 0.35 });
      const spot1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), spotMat);
      spot1.scale.set(0.85, 0.9, 1.15);
      spot1.position.set(0, 0.07, 0.06);
      group.add(spot1);

      // 琉金偶爾帶有可愛的頭頂丹頂紅冠
      if (type.id === 'ryukin') {
        const crown = new THREE.Mesh(
          new THREE.SphereGeometry(0.085, 10, 8),
          new THREE.MeshStandardMaterial({ color: 0xe53935, roughness: 0.3 })
        );
        crown.position.set(0, 0.14, 0.25);
        group.add(crown);
      }
    }

    // 眼睛
    const eyeRadius = type.bigEyes ? 0.075 : 0.042;
    const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.1 });

    [-1, 1].forEach((side) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius, 10, 10), eyeWhiteMat);
      eye.position.set(side * (type.bigEyes ? 0.18 : 0.14), 0.05, 0.25);
      group.add(eye);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius * 0.56, 8, 8), pupilMat);
      pupil.position.set(side * (type.bigEyes ? 0.22 : 0.165), 0.055, 0.275);
      group.add(pupil);
    });

    // 背鰭
    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 4), finMat);
    dorsal.scale.set(0.25, 1, 1.5);
    dorsal.position.set(0, 0.24, -0.04);
    dorsal.rotation.x = -0.35;
    group.add(dorsal);

    // 左右胸鰭
    const pecL = new THREE.Mesh(new THREE.CircleGeometry(0.13, 8), finMat);
    pecL.scale.set(1.3, 0.7, 1);
    pecL.position.set(-0.2, -0.05, 0.08);
    pecL.rotation.set(Math.PI / 2, 0.3, 0.6);
    group.add(pecL);

    const pecR = pecL.clone();
    pecR.position.x = 0.2;
    pecR.rotation.set(Math.PI / 2, -0.3, -0.6);
    group.add(pecR);

    // 飄逸雙尾鰭樞軸
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, -0.36);

    const tailShape = new THREE.BufferGeometry();
    const tailVerts = new Float32Array([
      0, 0, 0,
      0.18, 0.2, -0.4,
      0.03, 0.0, -0.22,
      0, 0, 0,
      0.03, 0.0, -0.22,
      0.18, -0.2, -0.4,
    ]);
    tailShape.setAttribute('position', new THREE.BufferAttribute(tailVerts, 3));
    tailShape.computeVertexNormals();

    const tailL = new THREE.Mesh(tailShape, finMat);
    tailL.rotation.y = 0.22;
    tailPivot.add(tailL);

    const tailR = new THREE.Mesh(tailShape, finMat);
    tailR.scale.x = -1;
    tailR.rotation.y = -0.22;
    tailPivot.add(tailR);

    group.add(tailPivot);
    group.scale.setScalar(type.scale);

    // 水底柔和橢圓陰影
    const shadow = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({
        color: 0x0a2536,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    shadow.scale.set(type.scale * 0.85, 1, type.scale * 1.45);
    shadow.position.y = FLOOR_Y;

    return { group, tailPivot, pecL, pecR, shadow };
  }

  function pickRandomFishType() {
    const r = Math.random();
    let acc = 0;
    for (const t of FISH_TYPES) {
      acc += t.probability;
      if (r <= acc) return t;
    }
    return FISH_TYPES[0];
  }

  function spawnFish(atEdge = false) {
    const type = pickRandomFishType();
    const { group, tailPivot, pecL, pecR, shadow } = createFishMesh(type);

    let x, z;
    if (atEdge) {
      const edge = Math.floor(Math.random() * 4);
      if (edge === 0) { x = -POOL_HALF_W; z = (Math.random() - 0.5) * POOL_HALF_D * 1.8; }
      else if (edge === 1) { x = POOL_HALF_W; z = (Math.random() - 0.5) * POOL_HALF_D * 1.8; }
      else if (edge === 2) { z = -POOL_HALF_D; x = (Math.random() - 0.5) * POOL_HALF_W * 1.8; }
      else { z = POOL_HALF_D; x = (Math.random() - 0.5) * POOL_HALF_W * 1.8; }
    } else {
      x = (Math.random() - 0.5) * POOL_HALF_W * 1.7;
      z = (Math.random() - 0.5) * POOL_HALF_D * 1.7;
    }

    const depth = -0.34 - Math.random() * 0.42;
    const angle = Math.atan2(-x, -z) + (Math.random() - 0.5) * 1.8;

    group.position.set(x, depth, z);
    group.rotation.y = angle;
    shadow.position.set(x, FLOOR_Y, z);
    shadow.rotation.y = angle;

    scene.add(group);
    scene.add(shadow);

    fishList.push({
      type,
      group,
      tailPivot,
      pecL,
      pecR,
      shadow,
      angle,
      targetAngle: angle,
      speed: type.speed * (0.85 + Math.random() * 0.3),
      baseDepth: depth,
      swimPhase: Math.random() * Math.PI * 2,
      turnTimer: 1 + Math.random() * 2.5,
      scareTimer: 0,
      bubbleTimer: 2 + Math.random() * 5,
    });
  }

  function spawnInitialFish(count) {
    fishList.forEach((f) => {
      scene.remove(f.group);
      scene.remove(f.shadow);
      f.shadow.material.dispose();
    });
    fishList.length = 0;

    for (let i = 0; i < count; i++) {
      spawnFish(false);
    }
  }

  function clearBowlFish() {
    bowlFishList.forEach((f) => scene.remove(f.group));
    bowlFishList.length = 0;
    flyingFishList.forEach((f) => scene.remove(f.fish.group));
    flyingFishList.length = 0;
  }

  // ==================== 特效：水波漣漪、水花、氣泡、震動 ====================
  function triggerShake(power = 0.12, duration = 0.22) {
    state.shakePower = Math.max(state.shakePower, power);
    state.shakeTime = Math.max(state.shakeTime, duration);
  }

  function spawnRipple(x, z, maxScale = 1.8, color = 0xffffff) {
    const geo = new THREE.RingGeometry(0.16, 0.22, 28);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, WATER_Y + 0.025, z);
    scene.add(mesh);

    ripples.push({ mesh, age: 0, life: 0.72, maxScale });
  }

  function spawnSplash(x, z, count = 12, color = 0xdff8ff) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 0.4, WATER_Y + 0.08, z + (Math.random() - 0.5) * 0.4);
      scene.add(mesh);

      const ang = Math.random() * Math.PI * 2;
      const spd = 0.9 + Math.random() * 2.2;
      splashParticles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 2.2 + Math.random() * 2.4,
        vz: Math.sin(ang) * spd,
        age: 0,
        life: 0.5 + Math.random() * 0.25,
      });
    }
  }

  function spawnBubble(x, y, z, color = 0xe0f7ff) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65 });
    const mesh = new THREE.Mesh(bubbleGeo, mat);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    bubbles.push({ mesh, vy: 0.65 + Math.random() * 0.45, age: 0, life: 0.85 });
  }

  function showFloatingText(worldPos, html, variant = '') {
    const projected = worldPos.clone().project(camera);
    const rect = canvas.getBoundingClientRect();
    const sx = (projected.x * 0.5 + 0.5) * rect.width;
    const sy = (-projected.y * 0.5 + 0.5) * rect.height;

    const el = document.createElement('div');
    el.className = `float-text ${variant}`;
    el.style.left = `${Math.max(48, Math.min(rect.width - 48, sx))}px`;
    el.style.top = `${Math.max(60, Math.min(rect.height - 40, sy))}px`;
    el.innerHTML = html;

    floatingLayer.appendChild(el);
    setTimeout(() => el.remove(), 1200);
  }

  // ==================== 響應式視窗與攝影機調整 ====================
  function updateCameraAndResize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);

    renderer.setSize(w, h, false);
    camera.aspect = aspect;

    if (aspect < 0.72) {
      camera.fov = 52;
      baseCamPos.set(0.45, 16.0, 12.4);
      baseCamLook.set(0.45, -0.5, 0.2);
    } else if (aspect < 1.1) {
      camera.fov = 48;
      baseCamPos.set(0.55, 12.8, 10.2);
      baseCamLook.set(0.55, -0.4, 0.1);
    } else {
      camera.fov = 42;
      baseCamPos.set(0.65, 10.6, 8.8);
      baseCamLook.set(0.65, -0.4, 0.0);
    }

    camera.position.copy(baseCamPos);
    camera.lookAt(baseCamLook);
    camera.updateProjectionMatrix();
  }

  // ==================== 輸入控制（滑鼠 & 觸控防手指遮擋） ====================
  function updatePointerFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    // 手機觸控時將目標點往上偏移 44px，避免手指遮住紙網與金魚
    const touchOffsetY = e.pointerType === 'touch' ? -44 : 0;
    pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((e.clientY + touchOffsetY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointerNDC, camera);
    if (raycaster.ray.intersectPlane(waterPlane, rayTarget)) {
      const clampedX = Math.max(-POOL_HALF_W - 0.15, Math.min(POOL_HALF_W + 0.15, rayTarget.x));
      const clampedZ = Math.max(-POOL_HALF_D - 0.15, Math.min(POOL_HALF_D + 0.15, rayTarget.z));
      state.poiTarget.set(clampedX, 0, clampedZ);
    }
  }

  canvas.addEventListener('pointermove', (e) => {
    updatePointerFromEvent(e);
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!state.playing || state.paused || state.poiBroken || state.poiReplacing) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

    updatePointerFromEvent(e);
    state.isDipping = true;

    if (!state.hintHidden) {
      state.hintHidden = true;
      controlHint.classList.add('fade-out');
    }

    window.festivalAudio.playSplash(0.55);
    spawnRipple(state.poiCurrent.x, state.poiCurrent.z, 2.0);
    spawnSplash(state.poiCurrent.x, state.poiCurrent.z, 7);
  });

  function handleScoopRelease() {
    if (!state.playing || state.paused || !state.isDipping) return;
    state.isDipping = false;

    if (state.poiBroken || state.poiReplacing) return;

    state.scoopAnimTime = 0.28;
    performScoopCheck();
  }

  window.addEventListener('pointerup', handleScoopRelease);
  window.addEventListener('pointercancel', handleScoopRelease);

  // ==================== 撈魚判定與耐久機制 ====================
  function performScoopCheck() {
    const px = state.poiCurrent.x;
    const pz = state.poiCurrent.z;

    const caughtIndices = [];
    for (let i = 0; i < fishList.length; i++) {
      const f = fishList[i];
      const dist = Math.hypot(f.group.position.x - px, f.group.position.z - pz);
      if (dist <= POI_RADIUS * 0.98) {
        caughtIndices.push(i);
      }
    }

    spawnRipple(px, pz, 2.4);

    if (caughtIndices.length === 0) {
      state.combo = 0;
      updateComboUI();
      damagePoi(4);
      window.festivalAudio.playSplash(0.35);
      return;
    }

    let totalWeight = 0;
    caughtIndices.forEach((idx) => {
      totalWeight += fishList[idx].type.weight;
    });

    if (state.durability - totalWeight <= 0) {
      breakPoi(px, pz);
      return;
    }

    damagePoi(totalWeight * 0.72);
    state.combo += caughtIndices.length;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;

    const comboMultiplier = 1 + Math.min(state.combo - 1, 6) * 0.15;
    let gainedScore = 0;
    let hasRare = false;

    caughtIndices.sort((a, b) => b - a);
    caughtIndices.forEach((idx) => {
      const fish = fishList.splice(idx, 1)[0];
      // 移除水底投影
      scene.remove(fish.shadow);
      fish.shadow.material.dispose();

      const pts = Math.round(fish.type.score * comboMultiplier);
      gainedScore += pts;
      state.counts[fish.type.id] = (state.counts[fish.type.id] || 0) + 1;
      if (fish.type.rare) hasRare = true;

      launchFishToBowl(fish);
      spawnFish(true);
    });

    state.score += gainedScore;
    state.caught += caughtIndices.length;
    updateHUD();
    updateComboUI();

    window.festivalAudio.playCatch(hasRare, state.combo);
    spawnSplash(px, pz, hasRare ? 24 : 14, hasRare ? 0xffe57f : 0xe0f7ff);
    if (hasRare) {
      spawnRipple(px, pz, 3.0, 0xffe57f);
      triggerShake(0.14, 0.25);
    } else if (caughtIndices.length >= 2) {
      triggerShake(0.1, 0.18);
    }

    const icon = hasRare ? '<i class="fa-solid fa-crown"></i>' : '<i class="fa-solid fa-fish"></i>';
    const label = caughtIndices.length > 1 ? `多重捕獲 +${gainedScore}` : `+${gainedScore}`;
    showFloatingText(new THREE.Vector3(px, 0.8, pz), `${icon} ${label}`, hasRare ? 'rare' : '');
  }

  function launchFishToBowl(fish) {
    flyingFishList.push({
      fish,
      start: fish.group.position.clone(),
      end: new THREE.Vector3(
        bowlPos.x + (Math.random() - 0.5) * 0.6,
        bowlPos.y + 0.02,
        bowlPos.z + (Math.random() - 0.5) * 0.6
      ),
      t: 0,
      duration: 0.65,
    });
  }

  function damagePoi(amount) {
    if (state.poiBroken) return;
    state.durability = Math.max(0, state.durability - amount);
    poiPaperCtrl.redraw(state.durability, false);
    updateDurabilityUI();

    if (state.durability <= 0) {
      breakPoi(state.poiCurrent.x, state.poiCurrent.z);
    }
  }

  function breakPoi(x, z) {
    if (state.poiBroken) return;
    state.poiBroken = true;
    state.isDipping = false;
    state.durability = 0;
    state.combo = 0;

    poiPaperCtrl.redraw(0, true);
    updateDurabilityUI();
    updateComboUI();
    triggerShake(0.16, 0.28);

    window.festivalAudio.playRip();
    spawnSplash(x, z, 12, 0xffcdd2);
    showFloatingText(
      new THREE.Vector3(x, 0.9, z),
      '<i class="fa-solid fa-heart-crack"></i> 紙網破了！',
      'danger'
    );

    state.poiLives = Math.max(0, state.poiLives - 1);
    updateLivesUI();
    updateSparePoiTray();

    if (state.poiLives <= 0) {
      setTimeout(() => {
        if (state.playing) endGame('紙網全部用完了！');
      }, 850);
    } else {
      state.poiReplacing = true;
      setTimeout(() => {
        if (!state.playing) return;
        state.poiBroken = false;
        state.poiReplacing = false;
        state.durability = 100;
        poiPaperCtrl.redraw(100, false);
        updateDurabilityUI();
        window.festivalAudio.playNewPoi();
        showFloatingText(
          new THREE.Vector3(state.poiCurrent.x, 0.9, state.poiCurrent.z),
          '<i class="fa-solid fa-wand-magic-sparkles"></i> 換上新紙網！'
        );
      }, 920);
    }
  }

  // ==================== UI 更新 ====================
  function updateHUD() {
    scoreEl.textContent = state.score.toLocaleString();
    caughtEl.textContent = state.caught;
    const sec = Math.ceil(state.timeLeft);
    timerEl.textContent = sec;
    timerPill.classList.toggle('urgent', state.playing && sec <= 10);
  }

  function updateLivesUI() {
    const icons = poiLivesEl.querySelectorAll('i');
    icons.forEach((icon, idx) => {
      icon.classList.toggle('active', idx < state.poiLives);
    });
  }

  function updateDurabilityUI() {
    const pct = Math.round(state.durability);
    durabilityPct.textContent = `${pct}%`;
    durabilityBar.style.width = `${pct}%`;
    durabilityBar.classList.remove('warn', 'danger');
    if (pct <= 28) durabilityBar.classList.add('danger');
    else if (pct <= 58) durabilityBar.classList.add('warn');
  }

  function updateComboUI() {
    if (state.combo >= 2) {
      comboText.textContent = `${state.combo} 連撈！`;
      comboBadge.classList.remove('hidden');
    } else {
      comboBadge.classList.add('hidden');
    }
  }

  // ==================== 遊戲流程控制 ====================
  function startGame() {
    window.festivalAudio.ensureContext();
    window.festivalAudio.playTaiko();

    state.playing = true;
    state.paused = false;
    state.score = 0;
    state.caught = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.counts = { wakin: 0, demekin: 0, ryukin: 0, goldkoi: 0 };
    state.timeLeft = GAME_DURATION;
    state.poiLives = MAX_POI_LIVES;
    state.durability = 100;
    state.poiBroken = false;
    state.poiReplacing = false;
    state.isDipping = false;
    state.hintHidden = false;
    state.nextChimeAt = performance.now() * 0.001 + 4 + Math.random() * 5;

    poiPaperCtrl.redraw(100, false);
    clearBowlFish();
    spawnInitialFish(16);

    updateHUD();
    updateLivesUI();
    updateSparePoiTray();
    updateDurabilityUI();
    updateComboUI();

    controlHint.classList.remove('fade-out');
    startModal.classList.add('hidden');
    gameoverModal.classList.add('hidden');
    helpModal.classList.add('hidden');
    container.classList.remove('menu-open');
  }

  function endGame(reasonText) {
    state.playing = false;
    state.isDipping = false;
    window.festivalAudio.playTaiko();

    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      localStorage.setItem('goldfish_3d_best_score', String(state.bestScore));
    }

    let rank = '祭典新手';
    if (state.score >= 450) rank = '傳說撈魚宗師';
    else if (state.score >= 280) rank = '夏祭金魚達人';
    else if (state.score >= 140) rank = '緣日好手';

    resultRankEl.textContent = rank;
    gameoverTitleEl.textContent = state.poiLives <= 0 ? '紙網用盡！' : '時間到！';
    gameoverReasonEl.textContent = reasonText;
    finalScoreEl.textContent = state.score.toLocaleString();
    finalCaughtEl.textContent = state.caught;
    finalComboEl.textContent = state.maxCombo;
    bestScoreEl.textContent = state.bestScore.toLocaleString();

    if (cntWakinEl) cntWakinEl.textContent = state.counts.wakin;
    if (cntDemekinEl) cntDemekinEl.textContent = state.counts.demekin;
    if (cntRyukinEl) cntRyukinEl.textContent = state.counts.ryukin;
    if (cntGoldkoiEl) cntGoldkoiEl.textContent = state.counts.goldkoi;

    gameoverModal.classList.remove('hidden');
    container.classList.add('menu-open');
  }

  // ==================== 動畫主迴圈 ====================
  let lastTime = performance.now();

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    const elapsed = now * 0.001;

    // 1. 動態水面微波、水草擺動與夏夜螢火蟲
    const posAttr = waterGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const wy = Math.sin(vx * 1.1 + elapsed * 2.1) * 0.025 + Math.cos(vz * 1.3 + elapsed * 1.8) * 0.025;
      posAttr.setY(i, wy);
    }
    posAttr.needsUpdate = true;

    waterPlants.forEach((blade) => {
      blade.rotation.z = Math.sin(elapsed * 1.8 + blade.userData.phase) * 0.14;
    });

    fireflies.forEach((ff) => {
      ff.mesh.position.x = ff.bx + Math.sin(elapsed * ff.speed + ff.phase) * 0.6;
      ff.mesh.position.y = ff.by + Math.cos(elapsed * ff.speed * 1.3 + ff.phase) * 0.35;
      ff.mesh.material.opacity = 0.25 + (Math.sin(elapsed * 2.8 + ff.phase) * 0.5 + 0.5) * 0.65;
    });

    // 2. 遊戲計時與偶發夏夜微風鈴
    if (state.playing && !state.paused) {
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        updateHUD();
        endGame('限時 60 秒結束，看看你的夏祭戰績！');
      } else {
        updateHUD();
        if (elapsed >= state.nextChimeAt) {
          state.nextChimeAt = elapsed + 6 + Math.random() * 8;
          window.festivalAudio.playWindChime();
        }
      }
    }

    // 3. 紙網平滑跟隨與低耐久微微抖動預警
    const targetY = state.isDipping
      ? -0.28
      : state.scoopAnimTime > 0
        ? 0.95
        : 0.48;

    if (state.scoopAnimTime > 0) {
      state.scoopAnimTime = Math.max(0, state.scoopAnimTime - dt);
    }

    state.lastPoiPos.copy(state.poiCurrent);
    state.poiCurrent.x += (state.poiTarget.x - state.poiCurrent.x) * Math.min(1, dt * 15);
    state.poiCurrent.z += (state.poiTarget.z - state.poiCurrent.z) * Math.min(1, dt * 15);
    state.poiCurrent.y += (targetY - state.poiCurrent.y) * Math.min(1, dt * 14);

    // 紙網耐久低於 28% 時微微抖動提示
    const warnJitter =
      state.playing && !state.poiBroken && state.durability <= 28 && state.isDipping
        ? (Math.sin(elapsed * 55) * 0.03)
        : 0;

    poiGroup.position.set(state.poiCurrent.x + warnJitter, state.poiCurrent.y, state.poiCurrent.z);

    const velX = (state.poiCurrent.x - state.lastPoiPos.x) / Math.max(dt, 0.001);
    const velZ = (state.poiCurrent.z - state.lastPoiPos.z) / Math.max(dt, 0.001);
    const moveSpeed = Math.hypot(velX, velZ);

    const targetTiltX = state.isDipping ? -0.18 : state.scoopAnimTime > 0 ? 0.34 : 0.08;
    const targetTiltZ = Math.max(-0.22, Math.min(0.22, -velX * 0.025));
    poiGroup.rotation.x += (targetTiltX - poiGroup.rotation.x) * Math.min(1, dt * 12);
    poiGroup.rotation.z += (targetTiltZ - poiGroup.rotation.z) * Math.min(1, dt * 12);

    // 更新水面瞄準發光環（檢查是否有金魚落入範圍內）
    let fishInRange = false;
    for (let i = 0; i < fishList.length; i++) {
      const f = fishList[i];
      if (Math.hypot(f.group.position.x - state.poiCurrent.x, f.group.position.z - state.poiCurrent.z) <= POI_RADIUS * 0.98) {
        fishInRange = true;
        break;
      }
    }
    aimRingMesh.visible = state.playing && !state.poiBroken && !state.poiReplacing;
    aimRingMesh.position.set(state.poiCurrent.x, WATER_Y + 0.03, state.poiCurrent.z);
    if (fishInRange) {
      aimRingMesh.material.color.setHex(0xffd54f);
      aimRingMesh.material.opacity = state.isDipping ? 0.82 : 0.58;
      const pulse = 1 + Math.sin(elapsed * 12) * 0.04;
      aimRingMesh.scale.set(pulse, pulse, pulse);
    } else {
      aimRingMesh.material.color.setHex(0xffffff);
      aimRingMesh.material.opacity = state.isDipping ? 0.4 : 0.22;
      aimRingMesh.scale.set(1, 1, 1);
    }

    // 浸水時消耗紙網耐久度
    if (state.playing && !state.paused && state.isDipping && !state.poiBroken) {
      const wearRate = 5.0 + moveSpeed * 2.0;
      damagePoi(wearRate * dt);

      if (elapsed - state.lastRippleAt > 0.22 && moveSpeed > 0.4) {
        state.lastRippleAt = elapsed;
        spawnRipple(state.poiCurrent.x, state.poiCurrent.z, 1.35);
      }
    }

    // 4. 水池金魚 AI、水底陰影與氣泡／閃光粒子
    for (let i = 0; i < fishList.length; i++) {
      const f = fishList[i];
      f.turnTimer -= dt;
      f.bubbleTimer -= dt;
      if (f.scareTimer > 0) f.scareTimer -= dt;

      const distToPoi = Math.hypot(
        f.group.position.x - state.poiCurrent.x,
        f.group.position.z - state.poiCurrent.z
      );
      if (state.playing && distToPoi < 1.9 && ((state.isDipping && moveSpeed > 2.8) || (f.type.rare && distToPoi < 1.6 && moveSpeed > 1.8))) {
        f.targetAngle = Math.atan2(
          f.group.position.x - state.poiCurrent.x,
          f.group.position.z - state.poiCurrent.z
        );
        f.scareTimer = 0.75;
      } else if (f.turnTimer <= 0) {
        f.targetAngle = f.angle + (Math.random() - 0.5) * 1.6;
        f.turnTimer = 1.4 + Math.random() * 2.6;
      }

      const px = f.group.position.x;
      const pz = f.group.position.z;
      if (Math.abs(px) > POOL_HALF_W - 0.35 || Math.abs(pz) > POOL_HALF_D - 0.35) {
        f.targetAngle = Math.atan2(-px, -pz) + (Math.random() - 0.5) * 0.6;
      }

      let diff = f.targetAngle - f.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      f.angle += diff * Math.min(1, dt * (f.scareTimer > 0 ? 7.5 : 2.8));

      const spd = f.speed * (f.scareTimer > 0 ? 1.95 : 1.0);
      const nx = Math.max(-POOL_HALF_W, Math.min(POOL_HALF_W, px + Math.sin(f.angle) * spd * dt));
      const nz = Math.max(-POOL_HALF_D, Math.min(POOL_HALF_D, pz + Math.cos(f.angle) * spd * dt));
      const ny = f.baseDepth + Math.sin(elapsed * 2.2 + f.swimPhase) * 0.04;

      f.group.position.set(nx, ny, nz);
      f.group.rotation.y = f.angle;

      // 同步更新水底柔光投影
      f.shadow.position.set(nx + 0.12, FLOOR_Y, nz + 0.12);
      f.shadow.rotation.y = f.angle;

      const wagSpeed = f.scareTimer > 0 ? 22 : 10;
      f.tailPivot.rotation.y = Math.sin(elapsed * wagSpeed + f.swimPhase) * 0.42;
      f.pecL.rotation.z = 0.55 + Math.sin(elapsed * 7 + f.swimPhase) * 0.18;
      f.pecR.rotation.z = -0.55 - Math.sin(elapsed * 7 + f.swimPhase) * 0.18;

      // 偶爾冒氣泡（黃金錦鯉冒金色閃耀微粒）
      if (f.bubbleTimer <= 0) {
        f.bubbleTimer = f.type.rare ? 0.55 + Math.random() * 0.6 : 3.5 + Math.random() * 5.0;
        spawnBubble(nx, ny + 0.12, nz, f.type.rare ? 0xffe57f : 0xe0f7ff);
      }
    }

    // 5. 飛入漆器碗中的金魚拋物線動畫
    for (let i = flyingFishList.length - 1; i >= 0; i--) {
      const item = flyingFishList[i];
      item.t += dt / item.duration;
      if (item.t >= 1) {
        if (bowlFishList.length >= 12) {
          const oldest = bowlFishList.shift();
          scene.remove(oldest.group);
        }
        item.fish.group.scale.multiplyScalar(0.65);
        bowlFishList.push({
          group: item.fish.group,
          tailPivot: item.fish.tailPivot,
          orbitAngle: Math.random() * Math.PI * 2,
          orbitRadius: 0.28 + Math.random() * 0.42,
          orbitSpeed: 1.2 + Math.random() * 0.9,
          phase: Math.random() * Math.PI * 2,
        });
        spawnRipple(bowlPos.x, bowlPos.z, 0.9);
        flyingFishList.splice(i, 1);
      } else {
        const p = item.t;
        const arcY = Math.sin(p * Math.PI) * 2.6;
        item.fish.group.position.lerpVectors(item.start, item.end, p);
        item.fish.group.position.y += arcY;
        item.fish.group.rotation.x = Math.sin(p * Math.PI * 2) * 0.5;
        item.fish.tailPivot.rotation.y = Math.sin(elapsed * 26) * 0.5;
      }
    }

    // 6. 接魚碗內的金魚轉圈悠游
    bowlFishList.forEach((bf) => {
      bf.orbitAngle += bf.orbitSpeed * dt;
      bf.group.position.set(
        bowlPos.x + Math.cos(bf.orbitAngle) * bf.orbitRadius,
        bowlPos.y + 0.02 + Math.sin(elapsed * 2.5 + bf.phase) * 0.02,
        bowlPos.z + Math.sin(bf.orbitAngle) * bf.orbitRadius
      );
      bf.group.rotation.set(0, -bf.orbitAngle, 0);
      bf.tailPivot.rotation.y = Math.sin(elapsed * 12 + bf.phase) * 0.35;
    });

    // 7. 水波漣漪、水花與氣泡更新
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.age += dt;
      if (rp.age >= rp.life) {
        scene.remove(rp.mesh);
        rp.mesh.geometry.dispose();
        rp.mesh.material.dispose();
        ripples.splice(i, 1);
      } else {
        const p = rp.age / rp.life;
        const s = 1 + p * rp.maxScale * 3.2;
        rp.mesh.scale.set(s, s, s);
        rp.mesh.material.opacity = (1 - p) * 0.55;
      }
    }

    for (let i = splashParticles.length - 1; i >= 0; i--) {
      const sp = splashParticles[i];
      sp.age += dt;
      if (sp.age >= sp.life) {
        scene.remove(sp.mesh);
        sp.mesh.material.dispose();
        splashParticles.splice(i, 1);
      } else {
        sp.vy -= 9.5 * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        sp.mesh.material.opacity = 1 - sp.age / sp.life;
      }
    }

    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.age += dt;
      if (b.age >= b.life || b.mesh.position.y >= WATER_Y + 0.05) {
        scene.remove(b.mesh);
        b.mesh.material.dispose();
        bubbles.splice(i, 1);
      } else {
        b.mesh.position.y += b.vy * dt;
        b.mesh.material.opacity = (1 - b.age / b.life) * 0.65;
      }
    }

    // 8. 鏡頭微震回饋
    if (state.shakeTime > 0) {
      state.shakeTime = Math.max(0, state.shakeTime - dt);
      const decay = state.shakeTime * 4;
      const sx = (Math.random() - 0.5) * state.shakePower * decay;
      const sy = (Math.random() - 0.5) * state.shakePower * decay;
      camera.position.set(baseCamPos.x + sx, baseCamPos.y + sy, baseCamPos.z);
      camera.lookAt(baseCamLook);
      if (state.shakeTime === 0) {
        state.shakePower = 0;
        camera.position.copy(baseCamPos);
        camera.lookAt(baseCamLook);
      }
    }

    renderer.render(scene, camera);
  }

  // ==================== 按鈕與鍵盤快捷鍵綁定 ====================
  btnStart.addEventListener('click', startGame);
  btnPlayAgain.addEventListener('click', startGame);
  btnRestart.addEventListener('click', startGame);

  function toggleSound() {
    const enabled = window.festivalAudio.toggle();
    btnSound.innerHTML = enabled
      ? '<i class="fa-solid fa-volume-high"></i>'
      : '<i class="fa-solid fa-volume-xmark"></i>';
  }
  btnSound.addEventListener('click', toggleSound);

  btnHelp.addEventListener('click', () => {
    state.paused = true;
    helpModal.classList.remove('hidden');
    container.classList.add('menu-open');
  });

  function closeHelp() {
    helpModal.classList.add('hidden');
    state.paused = false;
    if (state.playing) {
      container.classList.remove('menu-open');
    }
  }
  btnCloseHelp.addEventListener('click', closeHelp);

  // 鍵盤快捷鍵（Space/Enter 開始或重玩、M 靜音、Esc 關閉說明）
  window.addEventListener('keydown', (e) => {
    if (e.key === 'm' || e.key === 'M') {
      toggleSound();
    } else if (e.key === 'Escape' && !helpModal.classList.contains('hidden')) {
      closeHelp();
    } else if ((e.key === 'Enter' || e.key === ' ') && (!startModal.classList.contains('hidden') || !gameoverModal.classList.contains('hidden'))) {
      e.preventDefault();
      startGame();
    }
  });

  // ==================== 啟動初始化 ====================
  container.classList.add('menu-open');
  initScene();
  requestAnimationFrame(animate);
})();
