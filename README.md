# Pensum Inteligente · Ingeniería Civil UASD

Aplicación **web y Android (APK)** para gestionar la carrera de Ingeniería Civil de la UASD: pensum, calificaciones, índice académico, horario/calendario y recomendación inteligente de materias por semestre.

Se publica de dos formas, **sin instalar nada en tu computadora**:

1. **Sitio web estático** en GitHub Pages.
2. **APK Android** compilado automáticamente en la nube con GitHub Actions.

Todo se hace desde la interfaz web de GitHub. No necesitas Android Studio, Java ni Node.js local.

---

## 1. Módulos de la app

| Pestaña | Qué hace |
|---|---|
| **Pensum** | 70 materias oficiales agrupadas por semestre. Puedes marcar estado (Pendiente, Cursando, Aprobada, Reprobada, Retirada), poner nota, ver prerrequisitos/correquisitos, filtrar y buscar. |
| **Próximo** | Motor inteligente que recomienda qué materias tomar el próximo semestre priorizando reprobadas, atrasadas, ruta crítica y desbloqueo. Incluye simulador de preselección con límite de créditos. |
| **Notas** | Índice general y semestral, evolución por período (gráfica SVG), y calculadora de parciales con metas 70 / configurable / libre. |
| **Horario** | Cuadrícula semanal L–S 7:00–22:00, detección de choques, bloqueos personales y agenda de fechas clave (lista y mes). |
| **Ajustes** | Tema, período, límite de créditos, meta de nota, redondeo, créditos oficiales, respaldo JSON (exportar/importar), diagnóstico y borrado total. |

Funciona **offline-first**: sin backend, sin API keys, sin CDN externos, sin llamadas de red. Las fuentes usan el stack del sistema y los íconos son SVG inline.

---

## 2. Estructura de archivos (8 archivos en la raíz)
index.html
style.css
pensum-data.js
app.js
package.json
capacitor.config.json
.github/workflows/build-apk.yml
README.md


La carpeta `www/` y el proyecto `android/` **se generan en el CI**; no se versionan.

---

## 3. Cómo publicar la app (sin instalar nada, paso a paso)

### Paso 1 — Crear el repositorio en GitHub

1. Entra a <https://github.com> e inicia sesión.
2. Haz clic en el botón verde **"New"** (o "+" → "New repository").
3. Nombre del repositorio: por ejemplo `pensum-inteligente`.
4. Visibilidad: **Public** (necesario para GitHub Pages gratis) o **Private** (Pages requiere plan pago; el APK sí se puede generar igual).
5. **NO** marques "Add a README file" ni plantillas.
6. Clic en **"Create repository"**.

### Paso 2 — Subir los 7 archivos de la raíz

1. En la página del repo recién creado, clic en **"Add file" → "Upload files"**.
2. Arrastra (o selecciona) los 7 archivos de la raíz de tu carpeta:
   `index.html`, `style.css`, `pensum-data.js`, `app.js`, `package.json`, `capacitor.config.json`, `README.md`.
3. Abajo, en "Commit changes", escribe el mensaje `Versión inicial` y clic en **"Commit changes"**.

> **Importante:** los archivos deben quedar **en la raíz** del repo, no dentro de subcarpetas.

### Paso 3 — Crear el workflow de GitHub Actions

1. En la página del repo, clic en **"Add file" → "Create new file"**.
2. En el campo del nombre escribe **la ruta completa**:
   `.github/workflows/build-apk.yml`
   (las barras `/` crean las carpetas automáticamente).
3. Pega **todo** el contenido del archivo `build-apk.yml` que entregamos.
4. Abajo, "Commit changes" con el mensaje `Workflow de build` → **"Commit changes"**.

### Paso 4 — Activar GitHub Pages

1. En el repo, clic en **"Settings"** (arriba, junto a Code / Issues / Pull requests).
2. Menú izquierdo: **"Pages"**.
3. En "Build and deployment" → **Source**: selecciona **"GitHub Actions"** (no "Deploy from a branch").
4. No necesitas guardar; el cambio es inmediato.

### Paso 5 — Revisar la pestaña Actions

1. Entra a la pestaña **"Actions"** del repo.
2. Verás dos workflows ejecutándose (o por ejecutarse):
   - **Build APK y Deploy Pages** → job `build-apk` (compila el APK).
   - El mismo workflow, job `deploy-pages` (publica el sitio).
3. Espera unos **5–10 minutos** a que ambos terminen con ✓ verde.
4. Cuando termine `deploy-pages`, en **Settings → Pages** aparecerá la URL pública del sitio, algo como:
   `https://TU-USUARIO.github.io/pensum-inteligente/`

### Paso 6 — Descargar el APK

1. En la pestaña **Actions**, clic en la última ejecución exitosa de **Build APK y Deploy Pages**.
2. Baja hasta la sección **"Artifacts"** (al final de la página).
3. Clic en **"PensumInteligente-APK-debug"** → se descarga un `.zip`.
4. **Extrae** el `.zip`; dentro está `app-debug.apk`.

### Paso 7 — Instalar en el celular

1. Pasa el `app-debug.apk` a tu teléfono (USB, WhatsApp, Drive, etc.).
2. Toca el archivo para instalarlo.
3. Si el sistema lo bloquea, ve a **Ajustes → Seguridad → Instalar apps desconocidas** y permite la app con la que abriste el APK (Archivos / Chrome / Gmail).
4. Instalar y abrir.

> ⚠️ El APK es **debug** (firmado con la clave de debug de Android). Sirve para uso personal y pruebas. **Para Google Play** necesitarías un build *release* firmado y un `.aab`; este workflow no lo genera.

---

## 4. Cómo actualizar la app

1. Edita el archivo que quieras desde GitHub:
   - En el repo, clic en el archivo → ícono del **lápiz** (Edit) → cambia → **"Commit changes"**.
2. Al hacer commit en `main` (o `master`), el workflow se dispara **automáticamente**:
   - Se regenera el APK → nuevo artifact.
   - Se vuelve a publicar Pages → el sitio se actualiza solo.
3. Descarga el nuevo APK desde **Actions → ejecución → Artifacts**.

También puedes forzar el build sin cambiar nada: **Actions → Build APK y Deploy Pages → "Run workflow"**.

---

## 5. Respaldo y sincronización web ↔ APK

> ⚠️ **La versión web (GitHub Pages) y el APK NO comparten datos automáticamente.** Son orígenes distintos: el navegador guarda `localStorage` bajo `https://TU-USUARIO.github.io` y el APK lo guarda en su propio WebView. **No hay sincronización automática.**

Para mover datos entre ambos:

1. En la app de origen: **Ajustes → Respaldo → "Exportar JSON"**. Se descarga `pensum-respaldo-AAAA-MM-DD.json`.
2. En la app de destino: **Ajustes → Respaldo → "Importar"** → selecciona el archivo (o pega el JSON).
3. Elige **"Reemplazar todo"** o **"Combinar (lo importado prevalece)"**.

Antes de importar, la app guarda una instantánea en `pensumInteligente.v1.snapshot`, y ofrece **"Deshacer última importación"** por si algo salió mal.

En el APK, si los plugins `@capacitor/filesystem` y `@capacitor/share` están disponibles, la exportación usa el menú nativo de compartir de Android. Si no, cae a la descarga web o al botón "Copiar JSON".

---

## 6. Reglas de negocio y supuestos documentados

### Escala y aprobación
- Escala **0–100**, mínimo aprobatorio **70**.
- **Retirada (R)** no entra al índice ni a créditos intentados.

### Índice General
- Fórmula: `Σ(Nota × Créditos) / Σ(Créditos)` sobre materias en estado **Aprobada** o **Reprobada** con nota registrada.
- 2 decimales. Si no hay datos, muestra `—`.
- Las Aprobadas **sin nota** no entran; se avisa con una nota discreta.
- **Retiradas** nunca entran.

### Índice Semestral
- Misma fórmula, filtrando por `periodo`.
- Muestra tabla por período (índice, créditos intentados, créditos aprobados) y una gráfica SVG de evolución.

### Historial de estados
- Cuando una materia pasa de **Reprobada** o **Retirada** a **Cursando**, el registro anterior se mueve a `historial[]`.
- El índice usa **solo el registro vigente**.
- Historial se puede consultar en el modal de detalle de la materia.

### Coherencia nota/estado
- Aprobada con nota < 70 → pasa a **Reprobada** (toast "Deshacer").
- Reprobada con nota ≥ 70 → pasa a **Aprobada** (toast "Deshacer").
- Retirada → nota se fuerza a `null`.
- Al marcar un estado distinto de Pendiente se asigna `periodo = config.periodoActual` (editable).

### Créditos totales
- **Siempre** se calculan sumando `creditos` del pensum (nunca hardcodeados).
- El plan oficial publica **238 créditos**, pero la suma del listado suministrado es **239** (diferencia por verificar contra el pensum oficial).
- **No se altera ningún crédito para forzar 238.**
- En Ajustes hay un campo opcional `créditosTotalesOficiales`. Si tiene valor, se usa ese total y el `%` se calcula sobre él. El `%` nunca pasa de 100.

### Redondeo opcional de nota final
- Ajuste `redondearNotaFinal` (def. `false`).
- Si está activo, la nota final calculada desde parciales se redondea al entero más cercano con **mitad hacia arriba**.
- Luego se aplica la coherencia nota/estado anterior.

### Motor "Próximo"
- `prereqOK(m)`: todos sus `prereq` están **Aprobada**. Para `["ALL_APPROVED"]` (solo CIV-7000): las otras 69 deben estar Aprobadas.
- Un correquisito `c` se cumple si: `c` está Aprobada, o Cursando este período, o en preselección, o `prereqOK(c)`.
- `habilitada(m)` = estado ∈ {pendiente, reprobada, retirada} ∧ `prereqOK(m)` ∧ todos sus correquisitos se cumplen.
- Priorización: 1) Reprobadas, 2) Atrasadas (`semestre < semestreAvance`), 3) mayor `desbloquea` (transitivo, ignora ALL_APPROVED), 4) mayor `profundidad` (memoizada), 5) menor semestre, 6) mayor créditos, 7) código.
- Pares agrupados: CIV-4410↔CIV-4420 (mutuos). Otros: CIV-3610↔CIV-3600, CIV-4440↔CIV-4430, CIV-4460↔CIV-4140, CIV-4450↔CIV-4320, MAT-2510↔MAT-2300.
- Preseleccionar una materia con correquisito no cumplido **agrega automáticamente la pareja** (toast informativo). Quitar una materia **quita en cascada** las preseleccionadas que dependan de ella como correquisito.

### Horario y choques
- Cuadrícula L–S 7:00–22:00, resolución 30 min.
- Dos intervalos chocan si **mismo día** y `inicioA < finB && finA > inicioB`. Si uno termina exactamente cuando empieza el otro, **no chocan**.
- Los choques son **advertencias**, nunca bloquean.
- En pantallas < 720 px: vista de un día a la vez con lista vertical.

### Agenda
- Tipos: parcial, entrega, laboratorio, retiro, otro. Los de tipo **retiro** se resaltan.
- Vista Lista (orden por fecha, insignia "Hoy", "Mañana", "en N días", "vencido hace N días") y vista Mes (cuadrícula mensual con navegación, puntos por evento y detalle al tocar un día).
- **Sin notificaciones push ni locales** en esta versión.

### Zona horaria
- **America/Santo_Domingo (UTC−4, sin horario de verano).**
- Fechas locales con `new Date(año, mes-1, día)`. **Nunca** `new Date("YYYY-MM-DD")` (corre el día por UTC).
- Formato de pantalla: **DD/MM/YYYY**; semanas desde **Lunes**.

---

## 7. Versiones fijadas y cómo migrar a Capacitor 8

Este proyecto usa versiones fijas y compatibles entre sí:

- **Node.js 20**
- **Java 17 (Temurin)**
- **Capacitor 6.x** (`^6.2.0` core/android/cli, `^6.0.0` filesystem/share)

> **No actualices a Capacitor 7 u 8 sin actualizar también Java y Node**: Capacitor 7 y 8 exigen **Java 21** y/o **Node 22**, y el build fallaría.

### Cómo migrar a Capacitor 8 (si lo necesitas)

1. **Node 22** y **Java 21 (Temurin)** en tu entorno de CI.
2. Cambia en `package.json`:
   ```json
   "dependencies": {
     "@capacitor/core": "^8.0.0",
     "@capacitor/android": "^8.0.0",
     "@capacitor/filesystem": "^8.0.0",
     "@capacitor/share": "^8.0.0"
   },
   "devDependencies": {
     "@capacitor/cli": "^8.0.0"
   }
