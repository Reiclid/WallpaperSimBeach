declare const THREE: any;

interface Coordinate {
  x: number;
  y: number;
  z: number;
}

interface Sizes {
  x: number;
  y: number;
  z: number;
}

interface Vector3 {
  Vx: number;
  Vy: number;
  Vz: number;
}

interface Physics {
  mass: number;
  velocity: Vector3;
  pressure: number;
}

interface SandParticle {
  coordinate: Coordinate;
  size: Sizes;
  type: 'sand';
  color: [];
}

interface WaterParticle {
  coordinate: Coordinate;
  size: Sizes;
  physics: Physics;
  type: 'water';
  color: [68, 164, 253, 0.7];
}

interface AirParticle {
  coordinate: Coordinate;
  size: Sizes;
  type: 'air';
  color: [0, 0, 0, 0];
}

type Particle = SandParticle | WaterParticle | AirParticle;

interface World {
  size: {
    x: number;
    y: number;
    z: number;
  },
  particles: Particle[][][];
}

class PerlinNoise {
  private p: number[] = new Array(512);

  constructor() {
    // Стандартний масив перестановок для шуму Перліна
    const permutation = [
      151, 160, 137, 91, 90, 15, 131, 13, 201, 95, 96, 53, 194, 233, 7, 225, 140, 36, 103, 30, 69, 142, 8, 99, 37, 240, 21, 10, 23,
      190, 6, 148, 247, 120, 234, 75, 0, 26, 197, 62, 94, 252, 219, 203, 117, 35, 11, 32, 57, 177, 33, 88, 237, 149, 56, 87, 174,
      20, 125, 136, 171, 168, 68, 175, 74, 165, 71, 134, 139, 48, 27, 166, 77, 146, 158, 231, 83, 111, 229, 122, 60, 211, 133,
      230, 220, 105, 92, 41, 55, 46, 245, 40, 244, 102, 143, 54, 65, 25, 63, 161, 1, 216, 80, 73, 209, 76, 132, 187, 208, 89,
      18, 169, 200, 196, 135, 130, 116, 188, 159, 86, 164, 100, 109, 198, 173, 186, 3, 64, 52, 217, 226, 250, 124, 123, 5, 202,
      38, 147, 118, 126, 255, 82, 85, 212, 207, 206, 59, 227, 47, 16, 58, 17, 182, 189, 28, 42, 223, 183, 170, 213, 119, 248, 152,
      2, 44, 154, 163, 70, 221, 153, 101, 155, 167, 43, 172, 9, 129, 22, 39, 253, 19, 98, 108, 110, 79, 113, 224, 232, 178, 185,
      112, 104, 218, 246, 97, 228, 251, 34, 242, 193, 238, 210, 144, 12, 191, 179, 162, 241, 81, 51, 145, 235, 249, 14, 239, 107,
      49, 192, 214, 31, 181, 199, 106, 157, 184, 84, 204, 176, 115, 121, 50, 45, 127, 4, 150, 254, 138, 236, 205, 93, 222, 114,
      67, 29, 24, 72, 243, 141, 128, 195, 78, 66, 215, 61, 156, 180
    ];
    // Дублюємо масив для уникнення виходу за межі буфера
    for (let i = 0; i < 256; i++) {
      this.p[i] = permutation[i];
      this.p[256 + i] = permutation[i];
    }
  }

  private fade(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  private lerp(t: number, a: number, b: number): number {
    return a + t * (b - a);
  }

  private grad(hash: number, x: number, y: number): number {
    const h = hash & 7;
    const u = h < 4 ? x : y;
    const v = h < 4 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -2.0 * v : 2.0 * v);
  }

  // Головний метод: повертає значення від -1 до 1 для координат x, y
  public noise(x: number, y: number): number {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;

    x -= Math.floor(x);
    y -= Math.floor(y);

    const u = this.fade(x);
    const v = this.fade(y);

    const A = this.p[X] + Y;
    const B = this.p[X + 1] + Y;

    return this.lerp(v,
      this.lerp(u, this.grad(this.p[A], x, y),
        this.grad(this.p[B], x - 1, y)),
      this.lerp(u, this.grad(this.p[A + 1], x, y - 1),
        this.grad(this.p[B + 1], x - 1, y - 1))
    );
  }
}

function gaussianRandom(mean: number = 0, stdev: number = 1): number {
  // Math.random() дає [0, 1), але для логарифма ln(U1) нам потрібне значення строго більше 0.
  // Тому трансформуємо 0 в мізерне число, близьке до нуля.
  let u1 = Math.random();
  let u2 = Math.random();

  while (u1 === 0) u1 = Math.random();
  while (u2 === 0) u2 = Math.random();

  // Перетворення Бокса-Мюллера
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);

  // Масштабуємо під потрібне середнє значення та стандартне відхилення
  return z0 * stdev + mean;
}

class BeachSystem {
  world!: World;
  airParticles: AirParticle[] = [];
  staticParticles: SandParticle[] = [];
  dynamicParticles: WaterParticle[] = [];

  canvasWidth: number = 800;
  canvasHeight: number = 800;
  worldX: number = 300;
  worldZ: number = 300;
  worldY: number = 100;
  cellSize: number = 8;
  waterParticlesCount: number = 1;

  time: number = 0;
  perlin = new PerlinNoise();


  private scene!: any;
  private camera!: any;
  private controls: any;
  private renderer!: any;
  private instancedMesh!: any;
  private dummy = new THREE.Object3D();


  constructor() {
    this.canvasWidth = window.innerWidth;
    this.canvasHeight = window.innerHeight;

    this.world = {
      size: {
        x: this.worldX,
        y: this.worldY,
        z: this.worldZ,
      },
      particles: []
    };

    // 2. ІНІЦІАЛІЗАЦІЯ THREE.JS СЦЕНИ
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x202020); // Темний фон

    // Камера (Кут огляду 45, пропорції екрана, ближня і дальня межа)
    this.camera = new THREE.PerspectiveCamera(45, this.canvasWidth / this.canvasHeight, 0.1, 1000);

    // Ставимо камеру зверху під кутом, щоб бачити 3D об'єм
    this.camera.position.set(this.worldX * 1.2, this.worldY * 0.1, this.worldX * 0.3);
    this.camera.lookAt(this.worldX / 2, this.worldY / 2, 0);

    // Рендерер
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(this.canvasWidth, this.canvasHeight);
    document.body.appendChild(this.renderer.domElement);

    // Додамо трохи світла, щоб бачити об'єм вокселів
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.6);
    dirLight.position.set(this.worldX / 2, -this.worldY, 200);
    this.scene.add(dirLight);

    // 3. СТВОРЕННЯ INSTANCED MESH
    // Максимальна кількість кубів = всі клітинки піску + ліміт води (15000)
    const maxInstances = (this.worldX * this.worldY * this.worldZ);

    // Створюємо базову геометрію куба розміром 1х1х1 логічна одиниця
    const geometry = new THREE.BoxGeometry(1.0, 1.0, 1.0); // 0.95 щоб було видно межі кубів
    const material = new THREE.MeshPhongMaterial({ color: 0xffffff });

    this.instancedMesh = new THREE.InstancedMesh(geometry, material, maxInstances);
    this.scene.add(this.instancedMesh);

    this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; // Плавне гальмування (ефект інерції)
    this.controls.dampingFactor = 0.05;
    // this.controls.maxPolarAngle = Math.PI / 2 - 0.05; // Не дозволяє камері заглядати ПІД землю
    this.controls.minDistance = 10;  // Максимальне наближення
    this.controls.maxDistance = 1500; // Максимальне віддалення

    // 2. Спрямоване світло (наше "Сонце")
    const sunLight = new THREE.DirectionalLight(0xffffff, 0.8);
    // Позиціонуємо сонце високо над центром світу
    sunLight.position.set(this.worldX / 2, this.worldY * 2, 150);
    this.scene.add(sunLight);

    sunLight.castShadow = true;
    // Налаштування якості тіней (чим більше, тим чіткіше, але важче для відеокарти)
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;

    // Межі, в яких сонце "бачить" світ для тіней
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 500;
    const d = 150; // Розмір зони покриття тінями
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;

    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.init();
  }

  init() {
    this.worldInit(this.world);
    this.initSandParticles(this.world);

    this.initStaticBuffer(this.world.particles);
    this.initWaterParticles(this.world);
  }

  worldInit(world: World) {
    world.particles = Array.from({ length: world.size.x }, (_, x) =>
      Array.from({ length: world.size.y }, (_, y) =>
        Array.from({ length: world.size.z }, (_, z) => {
          const airParticle: AirParticle = {
            coordinate: { x, y, z },
            size: { x: 1, y: 1, z: 1 },
            type: 'air',
            color: [0, 0, 0, 0]
          };

          return airParticle;
        })
      )
    ) as World['particles'];
  }

  initSandParticles(world: World) {
    for (let i = 0; i < world.size.x; i++) {
      for (let j = 0; j < world.size.z; j++) {

        // Повертаємо твою оригінальну математику хвилі
        // j + this.worldZ ділимо на size.z
        let colory = (Math.cos(((j + this.worldZ) / this.world.size.z) * Math.PI) * this.worldZ + this.worldZ) * 0.5;

        // Масштабуємо висоту, щоб вона давала адекватну кількість кубів (наприклад, округляємо до цілих вокселів)
        const sandHeight = Math.max(1, Math.round(colory / 10));

        for (let y = 0; y < sandHeight; y++) {
          // Створюємо чистий об'єкт піску
          const sand: SandParticle = {
            coordinate: { x: i, y, z: j },
            size: { x: 1, y: 1, z: 1 },
            type: 'sand',
            color: []
          };

          // Записуємо його у світ замість повітря
          world.particles[i][y][j] = sand;

          // Тепер пуш у масив пройде без помилок
          this.staticParticles.push(sand);
        }
      }
    }
  }

  initWaterParticles(world: World) {

    let spawnX = Math.floor(Math.random() * world.size.x);
    let spawnZ = Math.floor(Math.random() * world.size.z);

    const water: WaterParticle = {
      coordinate: {
        x: spawnX,
        y: 25.0,
        z: spawnZ,
      },
      size: {
        x: 1.0,
        y: 1.0,
        z: 1.0,
      },
      physics: {
        mass: 1.0,
        velocity: {
          Vx: 0.0,
          Vy: 0.0,
          Vz: 0.0,
        },
        pressure: 1.0
      },
      type: 'water',
      color: [68, 164, 253, 0.7],
    }

    world.particles[spawnX][29][spawnZ] = water;

    this.dynamicParticles.push(water);
  }


  updateWaterPhysics(waterParticle: WaterParticle[]) {

  }

  private isBlockHidden(x: number, y: number, z: number, particles3D: Particle[][][]): boolean {
    const neighbors = [
      { dx: -1, dy: 0, dz: 0 }, // зліва
      { dx: 1, dy: 0, dz: 0 }, // справа
      { dx: 0, dy: -1, dz: 0 }, // знизу
      { dx: 0, dy: 1, dz: 0 }, // зверху
      { dx: 0, dy: 0, dz: -1 }, // ззаду
      { dx: 0, dy: 0, dz: 1 }  // спереду
    ];

    for (const n of neighbors) {
      const nx = x + n.dx;
      const ny = y + n.dy;
      const nz = z + n.dz;

      if (nx < 0 || ny < 0 || nz < 0) return false;

      const neighbor = particles3D[nx]?.[ny]?.[nz];

      if (!neighbor || neighbor.type === 'air') {
        return false;
      }
    }


    return true;
  }

  initStaticBuffer(particles3D: Particle[][][]) {
    if (!this.instancedMesh) return;

    let instanceIdx = 0;

    for (const particle of this.staticParticles) {
      const px = Math.floor(particle.coordinate.x);
      const py = Math.floor(particle.coordinate.y);
      const pz = Math.floor(particle.coordinate.z);

      if (this.isBlockHidden(px, py, pz, particles3D)) {
        continue;
      }

      // Встановлюємо позицію та масштаб лише для ВИДИМИХ блоків
      this.dummy.position.set(particle.coordinate.x, particle.coordinate.y + 0.5, particle.coordinate.z);
      this.dummy.scale.set(particle.size.x, particle.size.y, particle.size.z);
      this.dummy.updateMatrix();
      this.instancedMesh.setMatrixAt(instanceIdx, this.dummy.matrix);

      // Розрахунок кольору
      let r = 0, g = 0, b = 0;
      if (particle.type === 'sand') {
        const colorFactor = particle.coordinate.y / 10;
        r = 252 / 255;
        g = (150 + (64 * colorFactor)) / 255;
        b = 110 / 255;
      } else if (particle.type === 'water') {
        r = 68 / 255; g = 164 / 255; b = 253 / 255;
      }

      this.instancedMesh.setColorAt(instanceIdx, new THREE.Color(r, g, b));
      instanceIdx++;
    }

    // Задаємо реальну кількість видимих інстансів для рендеру
    this.instancedMesh.count = instanceIdx;

    // Оновлюємо буфери
    this.instancedMesh.instanceMatrix.needsUpdate = true;
    if (this.instancedMesh.instanceColor) {
      this.instancedMesh.instanceColor.needsUpdate = true;
    }
  }

  // Допоміжний метод для отримання твоїх пріоритетних напрямків
  // private getShuffledDirections(): [number, number][] {

  // }


  loop() {
    this.controls.update();

    this.updateWaterPhysics(this.dynamicParticles);


    // for (const particle of this.dynamicParticles) {

    // }




    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(() => this.loop());
  }



}



let beachSystem = new BeachSystem();

beachSystem.loop();



