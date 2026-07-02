declare const THREE: any;

interface Coordinate {
  x: number;
  y: number;
  z: number;
}

interface SandParticle {
  coordinate: Coordinate;
  type: 'sand';
  color: [number, number, number, number]; // [R, G, B, A]
}

interface WaterParticle {
  coordinate: Coordinate;
  type: 'water';
  color: [number, number, number, number];
}

type Particle = SandParticle | WaterParticle;

interface World {
  size: {
    x: number,
    y: number,
    z: number,
  },
  particles: Particle[];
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
  particles: Particle[] = [];
  sandParticles: SandParticle[] = [];
  waterParticles: WaterParticle[] = [];

  canvasWidth: number = 1600;
  canvasHeight: number = 800;
  worldX: number = 0;
  worldY: number = 0;
  cellSize: number = 8;
  waterParticlesCount: number = 1;

  time: number = 0;
  perlin = new PerlinNoise();
  grid: Particle[][] = [];

  private scene!: any;
  private camera!: any;
  private renderer!: any;
  private instancedMesh!: any; // Один меш для всіх кубів світу
  private dummy = new THREE.Object3D(); // Допоміжний об'єкт для трансформацій


  constructor() {

    this.worldX = Math.floor(this.canvasWidth / this.cellSize);
    this.worldY = Math.floor(this.canvasHeight / this.cellSize);

    this.world = {
      size: {
        x: this.worldX,
        y: this.worldY,
        z: 100,
      },
      particles: []
    };

    // 2. ІНІЦІАЛІЗАЦІЯ THREE.JS СЦЕНИ
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x202020); // Темний фон

    // Камера (Кут огляду 45, пропорції екрана, ближня і дальня межа)
    this.camera = new THREE.PerspectiveCamera(45, this.canvasWidth / this.canvasHeight, 0.1, 1000);

    // Ставимо камеру зверху під кутом, щоб бачити 3D об'єм
    this.camera.position.set(this.worldX / 2, -this.worldY * 0.8, this.worldX * 0.7);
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

    this.init();

    // 3. СТВОРЕННЯ INSTANCED MESH
    // Максимальна кількість кубів = всі клітинки піску + ліміт води (15000)
    const maxInstances = (this.worldX * this.worldY) + 15000;

    // Створюємо базову геометрію куба розміром 1х1х1 логічна одиниця
    const geometry = new THREE.BoxGeometry(0.95, 0.95, 0.95); // 0.95 щоб було видно межі кубів
    const material = new THREE.MeshPhongMaterial({ vertexColors: true });

    this.instancedMesh = new THREE.InstancedMesh(geometry, material, maxInstances);
    this.scene.add(this.instancedMesh);
  }

  init() {
    this.world.particles = [];
    this.waterParticles = [];
    this.waterParticlesCount = 0;

    this.grid = Array.from({ length: this.world.size.x }, () => []);

    for (let i = 0; i < this.world.size.x; i++) {
      for (let j = 0; j < this.world.size.y; j++) {
        let sandParticles: SandParticle = {
          coordinate: {
            x: i,
            y: j,
            z: 1,
          },
          type: 'sand',
          color: [252, 214, 110, 1.0]
        };

        let colory = (Math.cos(((j + this.worldY) / this.world.size.y) * Math.PI) * this.worldY + this.worldY) * 0.5;
        sandParticles.coordinate.z = colory / this.worldY;

        sandParticles.color = [252, 214, 110, 1.0];

        this.grid[i][j] = sandParticles;
        this.world.particles.push(sandParticles);
      }
    }


  }

  updateWaterPhysics() {

    if (this.waterParticlesCount < 15000) {
      for (let i = 0; i < 100; i++) {
        // 1. Додаємо 1 нову краплю води у випадкове місце (як у вашому коді)
        const spawnX = Math.floor(Math.random() * this.world.size.x);
        const spawnY = Math.floor(Math.random() * this.world.size.y);

        let waterParticle: Particle = {
          coordinate: {
            x: spawnX,
            y: spawnY,
            // Фізична висота води = висота піску в цій точці + невеликий бонус, що вона зверху
            z: this.grid[spawnX][spawnY].coordinate.z + 1
          },
          type: 'water',
          color: [68, 164, 253, 0.1]

        };

        this.waterParticlesCount++;
        this.waterParticles.push(waterParticle);
        this.world.particles.push(waterParticle);
      }
    }

    // --- 2. СТВОРЮЄМО КАРТУ ЩІЛЬНОСТІ ВОДИ ---
    // Масив розміром з карту, де рахуємо скільки крапель у кожній клітинці
    const waterMap: number[][] = Array.from({ length: this.world.size.x }, () =>
      new Array(this.world.size.y).fill(0)
    );

    for (let water of this.waterParticles) {
      waterMap[water.coordinate.x][water.coordinate.y]++;
    }

    // Висота, яку додає ОДНА крапля води до загального рівня
    const WATER_HEIGHT_STEP = 0.2;

    // 2. Прораховуємо рух ЛИШЕ для існуючих частинок води
    for (let water of this.waterParticles) {

      // 1. Заповнюємо групи (як і було)
      const straightDirections: [number, number][] = [];
      const diagonalDirections: [number, number][] = [];

      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (dx === 0 && dy === 0) continue;
          if (dx === 0 || dy === 0) straightDirections.push([dx, dy]);
          else diagonalDirections.push([dx, dy]);
        }
      }

      // 2. Функція для ІДЕАЛЬНОГО перемішування (Fisher-Yates)
      function shuffle(array: [number, number][]) {
        for (let i = array.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [array[i], array[j]] = [array[j], array[i]];
        }
      }

      // 3. Перемішуємо кожну групу чесно
      shuffle(straightDirections);
      shuffle(diagonalDirections);

      // 4. Об'єднуємо
      const directions = [...straightDirections, ...diagonalDirections];

      let lowestNeighborX = water.coordinate.x;
      let lowestNeighborY = water.coordinate.y;

      // Повна висота ПОТОЧНОЇ клітинки = пісок + вся вода над ним
      let currentSandZ = this.grid[water.coordinate.x][water.coordinate.y].coordinate.z;
      let currentWaterCount = waterMap[water.coordinate.x][water.coordinate.y];
      let currentTotalMinZ = currentSandZ + (currentWaterCount * WATER_HEIGHT_STEP);

      let currentTotalZ = currentSandZ + (currentWaterCount * WATER_HEIGHT_STEP);

      // Шукаємо сусідів з найменшою ПОВНОЮ висотою
      for (let [dx, dy] of directions) {
        let nX = water.coordinate.x + dx;
        let nY = water.coordinate.y + dy;

        if (nX >= 0 && nX < this.world.size.x && nY >= 0 && nY < this.world.size.y) {
          let neighborSand = this.grid[nX][nY];
          let neighborWaterCount = waterMap[nX][nY];

          // Повна висота сусіда (пісок + вода)
          let neighborTotalZ = neighborSand.coordinate.z + (neighborWaterCount * WATER_HEIGHT_STEP);

          // Вода потече ТІЛЬКИ якщо сусід нижчий мінімум на величину порогу FLOW_THRESHOLD
          if (currentTotalZ > neighborTotalZ) {
            if (neighborTotalZ < currentTotalMinZ) {
              currentTotalMinZ = neighborTotalZ;
              lowestNeighborX = nX;
              lowestNeighborY = nY;
            }
          }
        }
      }

      // Якщо знайшли місце, де сумарна висота менша — перетікаємо туди
      if (lowestNeighborX !== water.coordinate.x || lowestNeighborY !== water.coordinate.y) {
        // Оновлюємо карту води (крапля йде з поточної клітинки в нову)
        waterMap[water.coordinate.x][water.coordinate.y]--;
        waterMap[lowestNeighborX][lowestNeighborY]++;

        // Міняємо координати самої краплі
        water.coordinate.x = lowestNeighborX;
        water.coordinate.y = lowestNeighborY;

        // Візуальне z для рендеру (просто кладемо її поверх нового рельєфу)
        water.coordinate.z = this.grid[lowestNeighborX][lowestNeighborY].coordinate.z + (waterMap[lowestNeighborX][lowestNeighborY] * WATER_HEIGHT_STEP);
      }
    }
  }



  loop() {

    this.updateWaterPhysics();

    let instanceIdx = 0;

    // Оновлюємо позицію та колір кожного куба в 3D просторі
    for (let particle of this.world.particles) {
      
      // Встановлюємо 3D позицію для поточного куба
      // X та Y беремо з сітки, а Z — це реальна фізична висота частинки!
      this.dummy.position.set(
        particle.coordinate.x,
        particle.coordinate.y,
        particle.coordinate.z * 10 // Множимо на 10 для більшої візуальної рельєфності
      );
      
      // Якщо це вода, можна зробити куб трохи вищим, або масштабувати залежно від типу
      this.dummy.scale.set(1, 1, particle.type === 'water' ? 0.5 : 1);
      this.dummy.updateMatrix();

      // Передаємо матрицю трансформації в InstancedMesh
      this.instancedMesh.setMatrixAt(instanceIdx, this.dummy.matrix);

      // Передаємо колір у форматі THREE.Color (значення від 0 до 1)
      const r = particle.color[0] / 255;
      const g = particle.color[1] / 255;
      const b = particle.color[2] / 255;
      this.instancedMesh.setColorAt(instanceIdx, new THREE.Color(r, g, b));

      instanceIdx++;
    }

    // Повідомляємо Three.js, що дані оновилися і треба перемалювати кадр
    this.instancedMesh.instanceMatrix.needsUpdate = true;
    if (this.instancedMesh.instanceColor) {
      this.instancedMesh.instanceColor.needsUpdate = true;
    }

    // Робимо рендер сцени з нашою камерою
    this.renderer.render(this.scene, this.camera);

    // Обертаємо трохи сцену для ефекту динамічного 3D, якщо потрібно
    // this.camera.position.x = this.worldX / 2 + Math.sin(Date.now() * 0.0005) * 20;

    requestAnimationFrame(() => this.loop());
  }



}



let beachSystem = new BeachSystem();

beachSystem.loop();



