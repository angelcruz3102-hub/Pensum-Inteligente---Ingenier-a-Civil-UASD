/* =========================================================================
   Pensum Inteligente · Ingeniería Civil UASD
   app.js — lógica completa
   v1.0.1 — Fix: acordeón de semestres + checkboxes de Próximo + nota directa.
   Submódulos en IIFE que comparten el namespace global App.
   ========================================================================= */

/* ---------- Utilidades ---------- */
(function () {
  'use strict';
  const App = window.App = window.App || {};
  const U = App.Util = {};

  U.escaparHTML = function (s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  };

  U.normalizar = function (s) {
    if (!s) return '';
    return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  };

  U.uid = function () {
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  };

  U.clamp = function (n, min, max) {
    return Math.max(min, Math.min(max, n));
  };

  U.debounce = function (fn, ms) {
    let t = null;
    return function () {
      const args = arguments, ctx = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, ms);
    };
  };

  U.clone = function (o) {
    return o === undefined || o === null ? o : JSON.parse(JSON.stringify(o));
  };

  U.parseFechaLocal = function (str) {
    if (!str || typeof str !== 'string') return null;
    const m = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const a = +m[1], me = +m[2], d = +m[3];
    const f = new Date(a, me - 1, d);
    if (f.getFullYear() !== a || f.getMonth() !== me - 1 || f.getDate() !== d) return null;
    return f;
  };

  U.formatearFechaDDMMYYYY = function (fecha) {
    if (!fecha) return '';
    const d = (typeof fecha === 'string') ? U.parseFechaLocal(fecha) : fecha;
    if (!d || isNaN(d.getTime())) return '';
    return String(d.getDate()).padStart(2, '0') + '/' +
           String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  };

  U.formatearFechaISO = function (fecha) {
    if (!fecha) return '';
    const d = (typeof fecha === 'string') ? U.parseFechaLocal(fecha) : fecha;
    if (!d || isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' +
           String(d.getMonth() + 1).padStart(2, '0') + '-' +
           String(d.getDate()).padStart(2, '0');
  };

  U.formatearHora12 = function (hhmm) {
    if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return '';
    const partes = hhmm.split(':').map(Number);
    let h = partes[0];
    const m = partes[1];
    const suf = h >= 12 ? 'PM' : 'AM';
    let h12 = h % 12; if (h12 === 0) h12 = 12;
    return h12 + ':' + String(m).padStart(2, '0') + ' ' + suf;
  };

  U.minutosDeHora = function (hhmm) {
    if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
    const p = hhmm.split(':').map(Number);
    return p[0] * 60 + p[1];
  };

  U.horaDeMinutos = function (min) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  };

  U.hoyLocal = function () {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  };

  U.diasEntre = function (a, b) {
    const A = (typeof a === 'string') ? U.parseFechaLocal(a) : a;
    const B = (typeof b === 'string') ? U.parseFechaLocal(b) : b;
    if (!A || !B) return null;
    return Math.round((B.getTime() - A.getTime()) / 86400000);
  };

  U.nombresDias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  U.nombresDiasCortos = ['L', 'M', 'X', 'J', 'V', 'S'];
})();

/* ---------- Store ---------- */
(function () {
  'use strict';
  const App = window.App;
  const U = App.Util;
  const S = App.Store = {};

  const KEY = 'pensumInteligente.v1';
  const SNAPSHOT_KEY = 'pensumInteligente.v1.snapshot';
  const VERSION = 1;

  S.KEY = KEY;
  S.SNAPSHOT_KEY = SNAPSHOT_KEY;
  S.VERSION = VERSION;
  S.estado = null;
  S.modoMemoria = false;

  function periodoInicial() {
    const n = new Date();
    return n.getMonth() + 1 <= 7 ? n.getFullYear() + '-1' : n.getFullYear() + '-2';
  }

  S.getDefault = function () {
    return {
      schemaVersion: VERSION,
      config: {
        tema: 'auto',
        periodoActual: periodoInicial(),
        limiteCreditos: 22,
        metaNota: 85,
        redondearNotaFinal: false,
        creditosTotalesOficiales: null,
        ultimoRespaldo: null
      },
      materias: {},
      preseleccion: [],
      bloqueos: [],
      agenda: []
    };
  };

  function safeGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function safeRemove(k) { try { window.localStorage.removeItem(k); } catch (e) {} }

  S.init = function () {
    const raw = safeGet(KEY);
    let estado = null;
    if (raw) {
      try { estado = JSON.parse(raw); } catch (e) { estado = null; }
    }
    if (!estado || typeof estado !== 'object') estado = S.getDefault();
    estado = S.migrar(estado);
    estado = S.validar(estado);
    S.estado = estado;
    if (!safeSet(KEY, JSON.stringify(estado))) S.modoMemoria = true;
  };

  S.migrar = function (estado) {
    if (!estado || typeof estado !== 'object') return S.getDefault();
    if (typeof estado.schemaVersion !== 'number') estado.schemaVersion = 1;
    if (estado.schemaVersion < 1) estado.schemaVersion = 1;
    return estado;
  };

  function validarFranja(f) {
    if (!f || typeof f !== 'object') return false;
    if (!Number.isInteger(f.dia) || f.dia < 1 || f.dia > 6) return false;
    if (!/^\d{2}:\d{2}$/.test(f.inicio) || !/^\d{2}:\d{2}$/.test(f.fin)) return false;
    const mi = U.minutosDeHora(f.inicio), mf = U.minutosDeHora(f.fin);
    if (mi === null || mf === null) return false;
    if (mi < 7 * 60 || mf > 22 * 60) return false;
    if (mf <= mi) return false;
    return true;
  }

  function validarComponente(c) {
    if (!c || typeof c !== 'object') return false;
    if (typeof c.nombre !== 'string' || !c.nombre.trim()) return false;
    if (typeof c.peso !== 'number' || c.peso < 0 || c.peso > 100) return false;
    if (c.nota !== null && c.nota !== undefined && (typeof c.nota !== 'number' || c.nota < 0 || c.nota > 100)) return false;
    return true;
  }

  function validarBloqueo(b) {
    if (!b || typeof b !== 'object') return false;
    if (typeof b.titulo !== 'string') return false;
    if (!Array.isArray(b.dias) || b.dias.length === 0) return false;
    if (!b.dias.every(d => Number.isInteger(d) && d >= 1 && d <= 6)) return false;
    if (!/^\d{2}:\d{2}$/.test(b.inicio) || !/^\d{2}:\d{2}$/.test(b.fin)) return false;
    const mi = U.minutosDeHora(b.inicio), mf = U.minutosDeHora(b.fin);
    if (mi === null || mf === null || mf <= mi) return false;
    return true;
  }

  function validarEvento(a) {
    if (!a || typeof a !== 'object') return false;
    if (typeof a.titulo !== 'string' || !a.titulo.trim()) return false;
    if (!['parcial', 'entrega', 'laboratorio', 'retiro', 'otro'].includes(a.tipo)) return false;
    if (typeof a.fecha !== 'string' || !U.parseFechaLocal(a.fecha)) return false;
    if (a.hora && !/^\d{2}:\d{2}$/.test(a.hora)) return false;
    return true;
  }

  S.validar = function (estado) {
    const def = S.getDefault();
    if (!estado || typeof estado !== 'object') estado = def;
    const cfg = estado.config || {};
    const config = {
      tema: ['auto', 'claro', 'oscuro'].includes(cfg.tema) ? cfg.tema : 'auto',
      periodoActual: (typeof cfg.periodoActual === 'string' && cfg.periodoActual.trim()) ? cfg.periodoActual.trim() : def.config.periodoActual,
      limiteCreditos: (typeof cfg.limiteCreditos === 'number' && cfg.limiteCreditos >= 12 && cfg.limiteCreditos <= 30) ? cfg.limiteCreditos : 22,
      metaNota: (typeof cfg.metaNota === 'number' && cfg.metaNota >= 0 && cfg.metaNota <= 100) ? cfg.metaNota : 85,
      redondearNotaFinal: !!cfg.redondearNotaFinal,
      creditosTotalesOficiales: (typeof cfg.creditosTotalesOficiales === 'number' && cfg.creditosTotalesOficiales > 0) ? cfg.creditosTotalesOficiales : null,
      ultimoRespaldo: (typeof cfg.ultimoRespaldo === 'string') ? cfg.ultimoRespaldo : null
    };
    const pensum = (window.PENSUM_DATA && window.PENSUM_DATA.materias) || [];
    const codigosValidos = new Set(pensum.map(m => m.codigo));
    const materias = {};
    if (estado.materias && typeof estado.materias === 'object') {
      for (const codigo in estado.materias) {
        if (!codigosValidos.has(codigo)) continue;
        const r = estado.materias[codigo];
        if (!r || typeof r !== 'object') continue;
        const estadosValidos = ['pendiente', 'cursando', 'aprobada', 'reprobada', 'retirada'];
        const est = estadosValidos.includes(r.estado) ? r.estado : 'pendiente';
        let nota = (typeof r.nota === 'number' && r.nota >= 0 && r.nota <= 100) ? r.nota : null;
        if (est === 'retirada') nota = null;
        const periodo = (typeof r.periodo === 'string' && r.periodo.trim()) ? r.periodo.trim() : null;
        const seccion = (typeof r.seccion === 'string') ? r.seccion : '';
        const horario = Array.isArray(r.horario) ? r.horario.filter(validarFranja).map(f => ({
          dia: f.dia, inicio: f.inicio, fin: f.fin,
          aula: typeof f.aula === 'string' ? f.aula : '',
          modalidad: ['Presencial', 'Virtual', 'Híbrida'].includes(f.modalidad) ? f.modalidad : 'Presencial'
        })) : [];
        const componentes = (r.parciales && Array.isArray(r.parciales.componentes))
          ? r.parciales.componentes.filter(validarComponente).map(c => ({
              nombre: c.nombre, peso: c.peso,
              nota: (c.nota === null || c.nota === undefined) ? null : c.nota
            })) : [];
        const historial = Array.isArray(r.historial) ? r.historial.filter(h => h && typeof h === 'object') : [];
        materias[codigo] = { estado: est, nota, periodo, seccion, horario, parciales: { componentes }, historial };
      }
    }
    const preseleccion = Array.isArray(estado.preseleccion) ? estado.preseleccion.filter(c => codigosValidos.has(c)) : [];
    const bloqueos = Array.isArray(estado.bloqueos) ? estado.bloqueos.filter(validarBloqueo).map(b => ({
      id: typeof b.id === 'string' ? b.id : U.uid(),
      titulo: b.titulo, dias: b.dias.slice(), inicio: b.inicio, fin: b.fin
    })) : [];
    const agenda = Array.isArray(estado.agenda) ? estado.agenda.filter(validarEvento).map(a => ({
      id: typeof a.id === 'string' ? a.id : U.uid(),
      titulo: a.titulo,
      tipo: a.tipo,
      materia: (typeof a.materia === 'string' && codigosValidos.has(a.materia)) ? a.materia : null,
      fecha: a.fecha,
      hora: (a.hora && /^\d{2}:\d{2}$/.test(a.hora)) ? a.hora : null,
      detalle: typeof a.detalle === 'string' ? a.detalle : ''
    })) : [];
    return { schemaVersion: VERSION, config, materias, preseleccion, bloqueos, agenda };
  };

  const guardarDebounced = U.debounce(function () { S.guardarAhora(); }, 250);
  S.guardar = function () { if (S.modoMemoria) return; guardarDebounced(); };
  S.guardarAhora = function () {
    if (S.modoMemoria) return false;
    const ok = safeSet(KEY, JSON.stringify(S.estado));
    if (!ok) S.modoMemoria = true;
    return ok;
  };

  S.reemplazar = function (nuevoEstado) {
    S.estado = S.validar(S.migrar(nuevoEstado));
    S.guardarAhora();
  };

  S.borrarTodo = function () {
    S.estado = S.getDefault();
    safeRemove(KEY);
    safeRemove(SNAPSHOT_KEY);
    S.guardarAhora();
  };

  S.guardarSnapshot = function () {
    safeSet(SNAPSHOT_KEY, JSON.stringify(S.estado));
  };
  S.leerSnapshot = function () {
    const raw = safeGet(SNAPSHOT_KEY);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  };
  S.restaurarSnapshot = function () {
    const snap = S.leerSnapshot();
    if (!snap) return false;
    S.reemplazar(snap);
    return true;
  };
})();

/* ---------- Pensum ---------- */
(function () {
  'use strict';
  const App = window.App;
  const U = App.Util;
  const P = App.Pensum = {};

  function todos() { return (window.PENSUM_DATA && window.PENSUM_DATA.materias) || []; }
  P.all = todos;

  P.byCode = function (codigo) {
    return todos().find(m => m.codigo === codigo) || null;
  };

  function _regDefault() {
    return {
      estado: 'pendiente', nota: null, periodo: null, seccion: '',
      horario: [], parciales: { componentes: [] }, historial: []
    };
  }
  P._regDefault = _regDefault;

  P.getRegistro = function (codigo) {
    return App.Store.estado.materias[codigo] || _regDefault();
  };
  P.getEstado = function (codigo) {
    const r = App.Store.estado.materias[codigo];
    return (r && r.estado) || 'pendiente';
  };
  P.getNota = function (codigo) {
    const r = App.Store.estado.materias[codigo];
    return (r && typeof r.nota === 'number') ? r.nota : null;
  };
  P.getPeriodo = function (codigo) {
    const r = App.Store.estado.materias[codigo];
    return (r && r.periodo) || null;
  };
  P.getSeccion = function (codigo) {
    const r = App.Store.estado.materias[codigo];
    return (r && r.seccion) || '';
  };
  P.getHorario = function (codigo) {
    const r = App.Store.estado.materias[codigo];
    return (r && Array.isArray(r.horario)) ? r.horario : [];
  };
  P.getParciales = function (codigo) {
    const r = App.Store.estado.materias[codigo];
    return (r && r.parciales && Array.isArray(r.parciales.componentes)) ? r.parciales.componentes : [];
  };
  P.getHistorial = function (codigo) {
    const r = App.Store.estado.materias[codigo];
    return (r && Array.isArray(r.historial)) ? r.historial : [];
  };

  P.verificarMarcar = function (codigo, nuevoEstado) {
    const m = P.byCode(codigo);
    if (!m) return { permitir: false, advertencia: null, error: 'Materia no encontrada' };
    if (nuevoEstado === 'pendiente') return { permitir: true, advertencia: null };
    if (nuevoEstado === 'cursando' || nuevoEstado === 'aprobada') {
      if (m.prereq.includes('ALL_APPROVED')) {
        const faltan = todos().filter(x => x.codigo !== codigo).filter(x => P.getEstado(x.codigo) !== 'aprobada').length;
        if (faltan > 0) {
          return { permitir: true, advertencia: `CIV-7000 (Tesis) requiere las otras 69 materias aprobadas. Te faltan ${faltan} materias.` };
        }
      } else {
        const faltantes = m.prereq.filter(p => P.getEstado(p) !== 'aprobada');
        if (faltantes.length > 0) {
          return { permitir: true, advertencia: 'Prerrequisitos sin aprobar: ' + faltantes.join(', ') + '. ¿Deseas continuar de todas formas?' };
        }
      }
    }
    return { permitir: true, advertencia: null };
  };

  P.setEstado = function (codigo, nuevoEstado) {
    const m = P.byCode(codigo);
    if (!m) return { cambiado: false, error: 'Materia no encontrada' };
    const validos = ['pendiente', 'cursando', 'aprobada', 'reprobada', 'retirada'];
    if (!validos.includes(nuevoEstado)) return { cambiado: false, error: 'Estado inválido' };
    const regs = App.Store.estado.materias;
    const regAnterior = regs[codigo] ? U.clone(regs[codigo]) : null;
    const reg = regs[codigo] || _regDefault();
    const estadoAntes = reg.estado;

    if (nuevoEstado === 'cursando' && (estadoAntes === 'reprobada' || estadoAntes === 'retirada')) {
      reg.historial = Array.isArray(reg.historial) ? reg.historial : [];
      reg.historial.push({ estado: estadoAntes, nota: reg.nota, periodo: reg.periodo });
      reg.nota = null;
    }
    reg.estado = nuevoEstado;

    if (nuevoEstado === 'retirada') {
      reg.nota = null;
    } else if (nuevoEstado === 'aprobada' && reg.nota !== null && reg.nota !== undefined && reg.nota < 70) {
      reg.estado = 'reprobada';
    } else if (nuevoEstado === 'reprobada' && reg.nota !== null && reg.nota !== undefined && reg.nota >= 70) {
      reg.estado = 'aprobada';
    }

    if (nuevoEstado !== 'pendiente' && !reg.periodo) {
      reg.periodo = App.Store.estado.config.periodoActual;
    }

    regs[codigo] = reg;
    App.Store.guardar();
    return {
      cambiado: true,
      anterior: regAnterior,
      estadoAplicado: reg.estado,
      corregido: reg.estado !== nuevoEstado
    };
  };

  /* F3: setNota infiere estado desde la nota si estaba pendiente/cursando. */
  P.setNota = function (codigo, nota) {
    if (nota !== null && nota !== undefined) {
      if (typeof nota !== 'number' || isNaN(nota) || nota < 0 || nota > 100) {
        return { cambiado: false, error: 'Nota inválida (0-100)' };
      }
    }
    const regs = App.Store.estado.materias;
    const regAnterior = regs[codigo] ? U.clone(regs[codigo]) : null;
    const reg = regs[codigo] || _regDefault();
    reg.nota = (nota === undefined) ? null : nota;
    const estadoAntes = reg.estado;

    if (reg.estado === 'retirada') {
      reg.nota = null;
    } else if (reg.nota !== null && reg.nota !== undefined) {
      if (reg.estado === 'pendiente' || reg.estado === 'cursando') {
        reg.estado = (reg.nota >= 70) ? 'aprobada' : 'reprobada';
        if (!reg.periodo) reg.periodo = App.Store.estado.config.periodoActual;
      } else if (reg.estado === 'aprobada' && reg.nota < 70) {
        reg.estado = 'reprobada';
      } else if (reg.estado === 'reprobada' && reg.nota >= 70) {
        reg.estado = 'aprobada';
      }
    }

    regs[codigo] = reg;
    App.Store.guardar();
    return {
      cambiado: true,
      anterior: regAnterior,
      estadoAplicado: reg.estado,
      estadoCambiado: estadoAntes !== reg.estado
    };
  };

  P.setPeriodo = function (codigo, periodo) {
    const reg = App.Store.estado.materias[codigo] || _regDefault();
    reg.periodo = (typeof periodo === 'string' && periodo.trim()) ? periodo.trim() : null;
    App.Store.estado.materias[codigo] = reg;
    App.Store.guardar();
  };

  P.setSeccion = function (codigo, seccion) {
    const reg = App.Store.estado.materias[codigo] || _regDefault();
    reg.seccion = (typeof seccion === 'string') ? seccion.trim() : '';
    App.Store.estado.materias[codigo] = reg;
    App.Store.guardar();
  };

  P.setHorario = function (codigo, franjas) {
    const reg = App.Store.estado.materias[codigo] || _regDefault();
    reg.horario = Array.isArray(franjas) ? franjas : [];
    App.Store.estado.materias[codigo] = reg;
    App.Store.guardar();
  };

  P.setParciales = function (codigo, componentes) {
    const reg = App.Store.estado.materias[codigo] || _regDefault();
    reg.parciales = { componentes: Array.isArray(componentes) ? componentes : [] };
    App.Store.estado.materias[codigo] = reg;
    App.Store.guardar();
  };

  P.restaurarRegistro = function (codigo, snapshot) {
    if (snapshot === null || snapshot === undefined) {
      delete App.Store.estado.materias[codigo];
    } else {
      App.Store.estado.materias[codigo] = snapshot;
    }
    App.Store.guardar();
  };

  P.getPreseleccion = function () {
    return Array.isArray(App.Store.estado.preseleccion) ? App.Store.estado.preseleccion : [];
  };
  P.setPreseleccion = function (arr) {
    App.Store.estado.preseleccion = Array.isArray(arr) ? arr.filter(c => P.byCode(c)) : [];
    App.Store.guardar();
  };
  P.estaPreseleccionada = function (codigo) {
    return P.getPreseleccion().includes(codigo);
  };
  P.esAprobadaOCursando = function (codigo) {
    const e = P.getEstado(codigo);
    return e === 'aprobada' || e === 'cursando';
  };

  P.agregarPreseleccion = function (codigo) {
    if (!P.byCode(codigo)) return { agregada: false };
    const arr = P.getPreseleccion();
    const agregadas = [];
    if (!arr.includes(codigo)) { arr.push(codigo); agregadas.push(codigo); }
    const m = P.byCode(codigo);
    if (m && Array.isArray(m.coreq)) {
      m.coreq.forEach(c => {
        if (arr.includes(c)) return;
        if (P.esAprobadaOCursando(c)) return;
        if (App.Motor.prereqOK(c)) { arr.push(c); agregadas.push(c); }
      });
    }
    P.setPreseleccion(arr);
    return { agregada: true, agregadas };
  };

  P.quitarPreseleccion = function (codigo) {
    let arr = P.getPreseleccion().filter(c => c !== codigo);
    let cambio = true;
    while (cambio) {
      cambio = false;
      for (const cod of arr.slice()) {
        const m = P.byCode(cod);
        if (!m) continue;
        for (const c of m.coreq) {
          if (arr.includes(c)) continue;
          if (P.esAprobadaOCursando(c)) continue;
          if (App.Motor.prereqOK(c)) continue;
          arr = arr.filter(x => x !== cod);
          cambio = true;
          break;
        }
      }
    }
    P.setPreseleccion(arr);
  };

  P.togglePreseleccion = function (codigo) {
    if (P.estaPreseleccionada(codigo)) {
      P.quitarPreseleccion(codigo);
      return { accion: 'quitada' };
    }
    return P.agregarPreseleccion(codigo);
  };

  P.creditosTotales = function () {
    const oficial = App.Store.estado.config.creditosTotalesOficiales;
    if (oficial !== null && oficial !== undefined && !isNaN(oficial) && oficial > 0) return oficial;
    return todos().reduce((s, m) => s + m.creditos, 0);
  };
  P.creditosAprobados = function () {
    return todos().reduce((s, m) => P.getEstado(m.codigo) === 'aprobada' ? s + m.creditos : s, 0);
  };
  P.creditosCursando = function () {
    return todos().reduce((s, m) => P.getEstado(m.codigo) === 'cursando' ? s + m.creditos : s, 0);
  };
  P.progreso = function () {
    const t = P.creditosTotales();
    if (t === 0) return 0;
    return Math.min(100, (P.creditosAprobados() / t) * 100);
  };
  P.contarPorEstado = function (estadoSim) {
    const estado = estadoSim || App.Store.estado;
    const c = { pendiente: 0, cursando: 0, aprobada: 0, reprobada: 0, retirada: 0 };
    todos().forEach(m => {
      const r = estado.materias && estado.materias[m.codigo];
      const e = (r && r.estado) || 'pendiente';
      c[e] = (c[e] || 0) + 1;
    });
    return c;
  };
  P.indiceGeneral = function (estadoSim) {
    return App.Notas.calcularIndiceGeneral(estadoSim);
  };
  P.semestreAvance = function (estadoSim) {
    const estado = estadoSim || App.Store.estado;
    let max = 0;
    todos().forEach(m => {
      const r = estado.materias && estado.materias[m.codigo];
      const e = (r && r.estado) || 'pendiente';
      if ((e === 'aprobada' || e === 'cursando') && m.semestre > max) max = m.semestre;
    });
    return max;
  };
  P.semestreStats = function (semestre) {
    const materias = todos().filter(m => m.semestre === semestre);
    let aprobadas = 0, creditosTot = 0, creditosAp = 0;
    materias.forEach(m => {
      creditosTot += m.creditos;
      if (P.getEstado(m.codigo) === 'aprobada') { aprobadas++; creditosAp += m.creditos; }
    });
    return { total: materias.length, aprobadas, creditosTot, creditosAp, materias };
  };
})();
/* ---------- Motor (recomendación de materias) ---------- */
(function () {
  'use strict';
  const App = window.App;
  const P = App.Pensum;
  const M = App.Motor = {};

  function dependientes(m) {
    const todos = P.all();
    const set = new Set();
    const cola = [m.codigo];
    while (cola.length) {
      const actual = cola.shift();
      for (const x of todos) {
        if (x.codigo === actual) continue;
        if (x.prereq.includes(actual) && !x.prereq.includes('ALL_APPROVED')) {
          if (!set.has(x.codigo)) { set.add(x.codigo); cola.push(x.codigo); }
        }
      }
    }
    return set;
  }

  M.desbloquea = function (codigo) {
    const m = P.byCode(codigo);
    if (!m) return { count: 0, creditos: 0 };
    const dep = dependientes(m);
    let creditos = 0;
    dep.forEach(c => { const mm = P.byCode(c); if (mm) creditos += mm.creditos; });
    return { count: dep.size, creditos };
  };

  M.profundidad = function (codigo) {
    const m = P.byCode(codigo);
    if (!m) return 0;
    const todos = P.all();
    const memo = new Map();
    function prof(cod) {
      if (memo.has(cod)) return memo.get(cod);
      let max = 0;
      for (const x of todos) {
        if (x.prereq.includes(cod) && !x.prereq.includes('ALL_APPROVED')) {
          max = Math.max(max, 1 + prof(x.codigo));
        }
      }
      memo.set(cod, max);
      return max;
    }
    return prof(codigo);
  };

  M.maximaProfundidad = function () {
    let max = 0;
    P.all().forEach(m => { const p = M.profundidad(m.codigo); if (p > max) max = p; });
    return max;
  };

  M.prereqOK = function (codigo, estadoSim) {
    const estado = estadoSim || App.Store.estado;
    const m = P.byCode(codigo);
    if (!m) return false;
    if (m.prereq.includes('ALL_APPROVED')) {
      return P.all().every(x => x.codigo === codigo || (estado.materias[x.codigo] && estado.materias[x.codigo].estado === 'aprobada'));
    }
    return m.prereq.every(p => estado.materias[p] && estado.materias[p].estado === 'aprobada');
  };

  M.coreqOK = function (codigo, estadoSim) {
    const estado = estadoSim || App.Store.estado;
    const m = P.byCode(codigo);
    if (!m) return false;
    const preseleccion = estado.preseleccion || [];
    const periodoActual = estado.config.periodoActual;
    return m.coreq.every(c => {
      const rc = estado.materias[c];
      const ec = (rc && rc.estado) || 'pendiente';
      if (ec === 'aprobada') return true;
      if (ec === 'cursando' && rc.periodo === periodoActual) return true;
      if (preseleccion.includes(c)) return true;
      if (M.prereqOK(c, estado)) return true;
      return false;
    });
  };

  M.habilitada = function (codigo, estadoSim) {
    const estado = estadoSim || App.Store.estado;
    const r = estado.materias[codigo];
    const e = (r && r.estado) || 'pendiente';
    if (!['pendiente', 'reprobada', 'retirada'].includes(e)) return false;
    if (!M.prereqOK(codigo, estado)) return false;
    if (!M.coreqOK(codigo, estado)) return false;
    return true;
  };

  M.pares = {
    'CIV-4410': 'CIV-4420',
    'CIV-4420': 'CIV-4410',
    'CIV-3610': 'CIV-3600',
    'CIV-3600': 'CIV-3610',
    'CIV-4440': 'CIV-4430',
    'CIV-4430': 'CIV-4440',
    'CIV-4460': 'CIV-4140',
    'CIV-4140': 'CIV-4460',
    'CIV-4450': 'CIV-4320',
    'CIV-4320': 'CIV-4450',
    'MAT-2510': 'MAT-2300',
    'MAT-2300': 'MAT-2510'
  };

  M.pareja = function (codigo) {
    return M.pares[codigo] || null;
  };

  M.priorizar = function (estadoSim) {
    const estado = estadoSim || App.Store.estado;
    const semestreAvance = P.semestreAvance(estado);
    const maxProf = M.maximaProfundidad();
    const umbral = maxProf > 0 ? 0.6 * maxProf : 0;
    const candidatas = P.all()
      .filter(m => M.habilitada(m.codigo, estado))
      .map(m => {
        const reg = estado.materias[m.codigo];
        const estadoReal = (reg && reg.estado) || 'pendiente';
        const des = M.desbloquea(m.codigo);
        const prof = M.profundidad(m.codigo);
        return {
          materia: m,
          estado: estadoReal,
          desbloquea: des.count,
          creditosDesbloqueados: des.creditos,
          profundidad: prof,
          atrasada: m.semestre < semestreAvance,
          rutaCritica: umbral > 0 && prof >= umbral
        };
      });
    candidatas.sort((a, b) => {
      const aRep = a.estado === 'reprobada' ? 1 : 0;
      const bRep = b.estado === 'reprobada' ? 1 : 0;
      if (aRep !== bRep) return bRep - aRep;
      if (a.atrasada !== b.atrasada) return a.atrasada ? -1 : 1;
      if (a.desbloquea !== b.desbloquea) return b.desbloquea - a.desbloquea;
      if (a.profundidad !== b.profundidad) return b.profundidad - a.profundidad;
      if (a.materia.semestre !== b.materia.semestre) return a.materia.semestre - b.materia.semestre;
      if (a.materia.creditos !== b.materia.creditos) return b.materia.creditos - a.materia.creditos;
      return a.materia.codigo.localeCompare(b.materia.codigo);
    });
    const agrupadas = [];
    const vistas = new Set();
    for (const item of candidatas) {
      if (vistas.has(item.materia.codigo)) continue;
      const pareja = M.pareja(item.materia.codigo);
      if (pareja && candidatas.find(c => c.materia.codigo === pareja)) {
        const pj = candidatas.find(c => c.materia.codigo === pareja);
        agrupadas.push({ tipo: 'par', principal: item, pareja: pj });
        vistas.add(item.materia.codigo);
        vistas.add(pareja);
      } else {
        agrupadas.push({ tipo: 'individual', principal: item });
        vistas.add(item.materia.codigo);
      }
    }
    return { items: agrupadas, semestreAvance, maxProf, umbral };
  };

  M.bloqueadas = function (estadoSim) {
    const estado = estadoSim || App.Store.estado;
    const res = [];
    P.all().forEach(m => {
      if (M.habilitada(m.codigo, estado)) return;
      const reg = estado.materias[m.codigo];
      const e = (reg && reg.estado) || 'pendiente';
      if (!['pendiente', 'reprobada', 'retirada'].includes(e)) return;
      const faltantes = [];
      if (m.prereq.includes('ALL_APPROVED')) {
        const falta = P.all().filter(x => x.codigo !== m.codigo && (!estado.materias[x.codigo] || estado.materias[x.codigo].estado !== 'aprobada'));
        if (falta.length > 0) {
          res.push({ materia: m, faltantes: [falta.length + ' materias para Tesis'], faltanCount: falta.length });
        }
        return;
      }
      m.prereq.forEach(p => {
        if (!estado.materias[p] || estado.materias[p].estado !== 'aprobada') faltantes.push(p);
      });
      m.coreq.forEach(c => {
        if (!M.coreqOK(m.codigo, estado) && !estado.materias[c]) faltantes.push('CO:' + c);
      });
      if (faltantes.length > 0) {
        res.push({ materia: m, faltantes, faltanCount: faltantes.length });
      }
    });
    res.sort((a, b) => a.faltanCount - b.faltanCount || a.materia.semestre - b.materia.semestre || a.materia.codigo.localeCompare(b.materia.codigo));
    return res;
  };
})();

/* ---------- Notas ---------- */
(function () {
  'use strict';
  const App = window.App;
  const P = App.Pensum;
  const U = App.Util;
  const N = App.Notas = {};

  N.calcularIndiceGeneral = function (estadoSim) {
    const estado = estadoSim || App.Store.estado;
    let suma = 0, creditos = 0;
    P.all().forEach(m => {
      const r = estado.materias && estado.materias[m.codigo];
      if (!r) return;
      if (r.estado !== 'aprobada' && r.estado !== 'reprobada') return;
      if (typeof r.nota !== 'number') return;
      suma += r.nota * m.creditos;
      creditos += m.creditos;
    });
    if (creditos === 0) return null;
    return Math.round((suma / creditos) * 100) / 100;
  };

  N.calcularIndicePeriodo = function (periodo, estadoSim) {
    const estado = estadoSim || App.Store.estado;
    let suma = 0, creditos = 0, intentados = 0, aprobados = 0;
    P.all().forEach(m => {
      const r = estado.materias && estado.materias[m.codigo];
      if (!r || r.periodo !== periodo) return;
      if (r.estado === 'aprobada') aprobados += m.creditos;
      if ((r.estado === 'aprobada' || r.estado === 'reprobada') && typeof r.nota === 'number') {
        suma += r.nota * m.creditos;
        creditos += m.creditos;
        intentados += m.creditos;
      }
    });
    return {
      periodo,
      indice: creditos > 0 ? Math.round((suma / creditos) * 100) / 100 : null,
      intentados,
      aprobados
    };
  };

  N.periodosConDatos = function (estadoSim) {
    const estado = estadoSim || App.Store.estado;
    const set = new Set();
    P.all().forEach(m => {
      const r = estado.materias && estado.materias[m.codigo];
      if (r && r.periodo && (r.estado === 'aprobada' || r.estado === 'reprobada' || r.estado === 'retirada' || r.estado === 'cursando')) {
        set.add(r.periodo);
      }
    });
    return Array.from(set).sort();
  };

  N.calcularParciales = function (componentes) {
    let acumulado = 0;
    let pesoRestante = 0;
    let pesoTotal = 0;
    let todosConNota = componentes.length > 0;
    componentes.forEach(c => {
      pesoTotal += c.peso;
      if (typeof c.nota === 'number') {
        acumulado += c.nota * (c.peso / 100);
      } else {
        pesoRestante += c.peso;
        todosConNota = false;
      }
    });
    acumulado = Math.round(acumulado * 100) / 100;
    return { acumulado, pesoRestante, pesoTotal, todosConNota };
  };

  N.necesarioParaMeta = function (meta, calculo) {
    const faltan = meta - calculo.acumulado;
    if (faltan <= 0) return { asegurada: true, necesario: 0, inalcanzable: false, maximoPosible: calculo.acumulado + calculo.pesoRestante };
    if (calculo.pesoRestante === 0) {
      return { asegurada: false, necesario: null, inalcanzable: faltan > 0, maximoPosible: calculo.acumulado };
    }
    const necesario = faltan / (calculo.pesoRestante / 100);
    const maximoPosible = calculo.acumulado + calculo.pesoRestante;
    return {
      asegurada: false,
      necesario: Math.round(necesario * 100) / 100,
      inalcanzable: necesario > 100,
      maximoPosible: Math.round(maximoPosible * 100) / 100
    };
  };

  N.redondearMitadArriba = function (n) {
    return Math.floor(n + 0.5);
  };

  N.aplicarNotaFinal = function (codigo, redondear) {
    const componentes = P.getParciales(codigo);
    const calculo = N.calcularParciales(componentes);
    if (!calculo.todosConNota) return { ok: false, error: 'Todos los componentes deben tener nota' };
    let notaFinal = calculo.acumulado;
    if (redondear) notaFinal = N.redondearMitadArriba(notaFinal);
    notaFinal = U.clamp(notaFinal, 0, 100);
    const reg = P.setNota(codigo, notaFinal);
    return { ok: true, nota: notaFinal, resultado: reg };
  };
})();

/* ---------- Horario ---------- */
(function () {
  'use strict';
  const App = window.App;
  const P = App.Pensum;
  const U = App.Util;
  const H = App.Horario = {};

  H.validarFranja = function (f) {
    if (!f) return { ok: false, error: 'Franja vacía' };
    if (!Number.isInteger(f.dia) || f.dia < 1 || f.dia > 6) return { ok: false, error: 'Día inválido' };
    const mi = U.minutosDeHora(f.inicio);
    const mf = U.minutosDeHora(f.fin);
    if (mi === null || mf === null) return { ok: false, error: 'Hora inválida' };
    if (mi < 7 * 60) return { ok: false, error: 'La hora de inicio no puede ser antes de 7:00' };
    if (mf > 22 * 60) return { ok: false, error: 'La hora de fin no puede ser después de 22:00' };
    if (mf <= mi) return { ok: false, error: 'La hora de fin debe ser mayor que la de inicio' };
    return { ok: true };
  };

  H.choque = function (a, b) {
    if (a.dia !== b.dia) return false;
    const ai = U.minutosDeHora(a.inicio), af = U.minutosDeHora(a.fin);
    const bi = U.minutosDeHora(b.inicio), bf = U.minutosDeHora(b.fin);
    if (ai === null || af === null || bi === null || bf === null) return false;
    return ai < bf && af > bi;
  };

  H.franjasDeMateria = function (codigo) {
    return P.getHorario(codigo).map(f => ({ ...f, codigo, tipo: 'materia' }));
  };

  H.todasLasFranjasActivas = function () {
    const res = [];
    P.all().forEach(m => {
      const e = P.getEstado(m.codigo);
      if (e === 'cursando') {
        P.getHorario(m.codigo).forEach(f => res.push({ ...f, codigo: m.codigo, tipo: 'cursando' }));
      }
    });
    P.getPreseleccion().forEach(cod => {
      const e = P.getEstado(cod);
      if (e === 'cursando') return;
      P.getHorario(cod).forEach(f => res.push({ ...f, codigo: cod, tipo: 'preseleccionada' }));
    });
    return res;
  };

  H.detectarChoques = function () {
    const franjas = H.todasLasFranjasActivas();
    const bloqueos = App.Store.estado.bloqueos || [];
    const choques = [];

    for (let i = 0; i < franjas.length; i++) {
      for (let j = i + 1; j < franjas.length; j++) {
        if (H.choque(franjas[i], franjas[j])) {
          choques.push({
            tipo: 'materia-materia',
            a: franjas[i], b: franjas[j],
            texto: `${franjas[i].codigo} · ${U.nombresDias[franjas[i].dia - 1]} ${U.formatearHora12(franjas[i].inicio)}–${U.formatearHora12(franjas[i].fin)} choca con ${franjas[j].codigo} · ${U.nombresDias[franjas[j].dia - 1]} ${U.formatearHora12(franjas[j].inicio)}–${U.formatearHora12(franjas[j].fin)}`
          });
        }
      }
    }

    franjas.forEach(fr => {
      bloqueos.forEach(b => {
        if (!b.dias.includes(fr.dia)) return;
        if (H.choque(fr, { dia: fr.dia, inicio: b.inicio, fin: b.fin })) {
          choques.push({
            tipo: 'materia-bloqueo',
            a: fr, b,
            texto: `${fr.codigo} · ${U.nombresDias[fr.dia - 1]} ${U.formatearHora12(fr.inicio)}–${U.formatearHora12(fr.fin)} choca con '${b.titulo}' · ${U.nombresDias[fr.dia - 1]} ${U.formatearHora12(b.inicio)}–${U.formatearHora12(b.fin)}`
          });
        }
      });
    });

    return choques;
  };

  H.colorParaCodigo = function (codigo) {
    let hash = 0;
    for (let i = 0; i < codigo.length; i++) hash = (hash * 31 + codigo.charCodeAt(i)) >>> 0;
    const h = hash % 360;
    return `hsl(${h}, 65%, 42%)`;
  };

  H.previewFranjaChoque = function (franja) {
    const activas = H.todasLasFranjasActivas();
    return activas.filter(f => H.choque(f, franja));
  };
})();

/* ---------- Agenda ---------- */
(function () {
  'use strict';
  const App = window.App;
  const U = App.Util;
  const A = App.Agenda = {};

  A.listar = function () {
    return (App.Store.estado.agenda || []).slice().sort((a, b) => {
      if (a.fecha !== b.fecha) return a.fecha < b.fecha ? -1 : 1;
      const ha = a.hora || '00:00', hb = b.hora || '00:00';
      return ha < hb ? -1 : ha > hb ? 1 : 0;
    });
  };

  A.porMes = function (anio, mes) {
    return A.listar().filter(ev => {
      const f = U.parseFechaLocal(ev.fecha);
      return f && f.getFullYear() === anio && f.getMonth() === mes - 1;
    });
  };

  A.diasRestantes = function (ev) {
    const f = U.parseFechaLocal(ev.fecha);
    if (!f) return null;
    return U.diasEntre(U.hoyLocal(), f);
  };

  A.etiquetaDiasRestantes = function (ev) {
    const d = A.diasRestantes(ev);
    if (d === null) return '';
    if (d === 0) return 'Hoy';
    if (d === 1) return 'Mañana';
    if (d > 1) return 'en ' + d + ' días';
    return 'vencido hace ' + Math.abs(d) + ' días';
  };

  A.agregar = function (ev) {
    const estado = App.Store.estado;
    ev.id = U.uid();
    estado.agenda.push(ev);
    App.Store.guardar();
    return ev;
  };

  A.actualizar = function (id, cambios) {
    const estado = App.Store.estado;
    const i = estado.agenda.findIndex(x => x.id === id);
    if (i < 0) return false;
    estado.agenda[i] = Object.assign({}, estado.agenda[i], cambios);
    App.Store.guardar();
    return true;
  };

  A.eliminar = function (id) {
    const estado = App.Store.estado;
    const idx = estado.agenda.findIndex(x => x.id === id);
    if (idx < 0) return null;
    const eliminado = estado.agenda[idx];
    estado.agenda.splice(idx, 1);
    App.Store.guardar();
    return eliminado;
  };

  A.restaurar = function (ev) {
    if (!ev || !ev.id) return;
    App.Store.estado.agenda.push(ev);
    App.Store.guardar();
  };
})();

/* ---------- Bloqueos ---------- */
(function () {
  'use strict';
  const App = window.App;
  const U = App.Util;
  const B = App.Bloqueos = {};

  B.listar = function () { return (App.Store.estado.bloqueos || []).slice(); };

  B.agregar = function (b) {
    b.id = U.uid();
    App.Store.estado.bloqueos.push(b);
    App.Store.guardar();
    return b;
  };

  B.actualizar = function (id, cambios) {
    const arr = App.Store.estado.bloqueos;
    const i = arr.findIndex(x => x.id === id);
    if (i < 0) return false;
    arr[i] = Object.assign({}, arr[i], cambios);
    App.Store.guardar();
    return true;
  };

  B.eliminar = function (id) {
    const arr = App.Store.estado.bloqueos;
    const idx = arr.findIndex(x => x.id === id);
    if (idx < 0) return null;
    const elim = arr[idx];
    arr.splice(idx, 1);
    App.Store.guardar();
    return elim;
  };

  B.restaurar = function (b) {
    if (!b || !b.id) return;
    App.Store.estado.bloqueos.push(b);
    App.Store.guardar();
  };

  B.plantillaLaboral = function () {
    return { titulo: 'Horario laboral', dias: [1, 2, 3, 4, 5], inicio: '08:00', fin: '16:00' };
  };
})();

/* ---------- Respaldo ---------- */
(function () {
  'use strict';
  const App = window.App;
  const U = App.Util;
  const R = App.Respaldo = {};

  R.exportarObjeto = function () {
    return {
      app: 'pensum-inteligente',
      schemaVersion: App.Store.VERSION,
      exportadoEn: new Date().toISOString(),
      datos: U.clone(App.Store.estado)
    };
  };

  R.nombreArchivo = function () {
    return 'pensum-respaldo-' + U.formatearFechaISO(new Date()) + '.json';
  };

  R.exportarJSON = function () {
    return JSON.stringify(R.exportarObjeto(), null, 2);
  };

  R.exportarNativo = async function () {
    try {
      const Cap = window.Capacitor;
      if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform()) return { ok: false, razon: 'no-nativo' };
      const plugins = Cap.Plugins || {};
      if (!plugins.Filesystem || !plugins.Share) return { ok: false, razon: 'sin-plugins' };
      const json = R.exportarJSON();
      const nombre = R.nombreArchivo();
      const escritura = await plugins.Filesystem.writeFile({
        path: nombre,
        data: json,
        directory: 'CACHE',
        encoding: 'utf8'
      });
      const uri = await plugins.Filesystem.getUri({ path: nombre, directory: 'CACHE' });
      await plugins.Share.share({
        title: 'Respaldo Pensum Inteligente',
        url: (uri && uri.uri) || escritura.uri || ''
      });
      return { ok: true, via: 'nativo' };
    } catch (e) {
      return { ok: false, razon: 'error', error: String(e && e.message || e) };
    }
  };

  R.exportarWeb = function () {
    try {
      const blob = new Blob([R.exportarJSON()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = R.nombreArchivo();
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return { ok: true, via: 'web' };
    } catch (e) {
      return { ok: false, error: String(e && e.message || e) };
    }
  };

  R.exportar = async function () {
    const nativo = await R.exportarNativo();
    if (nativo.ok) {
      App.Store.estado.config.ultimoRespaldo = new Date().toISOString();
      App.Store.guardar();
      return nativo;
    }
    const web = R.exportarWeb();
    if (web.ok) {
      App.Store.estado.config.ultimoRespaldo = new Date().toISOString();
      App.Store.guardar();
    }
    return web;
  };

  R.copiarAlPortapapeles = async function () {
    const json = R.exportarJSON();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(json);
        return { ok: true };
      }
    } catch (e) { /* cae a fallback */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = json;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return { ok: !!ok };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  };

  R.validarImportado = function (obj) {
    if (!obj || typeof obj !== 'object') return { ok: false, error: 'JSON inválido' };
    if (obj.app !== 'pensum-inteligente') return { ok: false, error: 'No es un respaldo de Pensum Inteligente' };
    if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 1) return { ok: false, error: 'schemaVersion inválido' };
    if (!obj.datos || typeof obj.datos !== 'object') return { ok: false, error: 'Faltan datos' };
    return { ok: true };
  };

  R.prepararImportacion = function (texto) {
    let obj;
    try { obj = JSON.parse(texto); } catch (e) { return { ok: false, error: 'JSON mal formado' }; }
    const v = R.validarImportado(obj);
    if (!v.ok) return v;
    const validado = App.Store.validar(App.Store.migrar(obj.datos));
    const ignorados = [];
    if (obj.datos.materias && typeof obj.datos.materias === 'object') {
      const codigosValidos = new Set(App.Pensum.all().map(m => m.codigo));
      Object.keys(obj.datos.materias).forEach(c => { if (!codigosValidos.has(c)) ignorados.push(c); });
    }
    return { ok: true, estado: validado, ignorados, original: obj };
  };

  R.aplicarImportacion = function (estadoNuevo, modo) {
    App.Store.guardarSnapshot();
    const actual = App.Store.estado;
    if (modo === 'reemplazar') {
      App.Store.reemplazar(estadoNuevo);
      return;
    }
    const combinado = U.clone(actual);
    Object.keys(estadoNuevo.materias).forEach(c => { combinado.materias[c] = estadoNuevo.materias[c]; });
    if (estadoNuevo.config) {
      Object.keys(estadoNuevo.config).forEach(k => {
        if (estadoNuevo.config[k] !== null && estadoNuevo.config[k] !== undefined) combinado.config[k] = estadoNuevo.config[k];
      });
    }
    combinado.preseleccion = Array.from(new Set([...(combinado.preseleccion || []), ...(estadoNuevo.preseleccion || [])]));
    const idsActuales = new Set((combinado.bloqueos || []).map(b => b.id));
    (estadoNuevo.bloqueos || []).forEach(b => { if (!idsActuales.has(b.id)) combinado.bloqueos.push(b); });
    const idsAgenda = new Set((combinado.agenda || []).map(a => a.id));
    (estadoNuevo.agenda || []).forEach(a => { if (!idsAgenda.has(a.id)) combinado.agenda.push(a); });
    App.Store.reemplazar(combinado);
  };

  R.resumenImportacion = function (estadoNuevo) {
    let conEstado = 0;
    Object.keys(estadoNuevo.materias).forEach(c => { if (estadoNuevo.materias[c].estado !== 'pendiente') conEstado++; });
    return {
      materias: conEstado,
      eventos: (estadoNuevo.agenda || []).length,
      bloqueos: (estadoNuevo.bloqueos || []).length,
      preseleccion: (estadoNuevo.preseleccion || []).length
    };
  };
})();
/* ---------- UI · helpers · tema · toast · modal · Pensum ---------- */
(function () {
  'use strict';
  const App = window.App;
  const U = App.Util;
  const P = App.Pensum;
  const UI = App.UI = {};

  UI.filtrosPensum = { texto: '', estados: 'todas', tipo: 'todos' };
  UI.semestresAbiertos = new Set([1, 2, 3]);
  UI.calculadoraCodigo = null;
  UI.calculadoraMetaLibre = 75;
  UI.tabHorario = 'semana';
  UI.diaSeleccionado = 1;
  UI.vistaAgenda = 'lista';
  UI.anioMesAgenda = { anio: new Date().getFullYear(), mes: new Date().getMonth() + 1 };
  UI._onCerrarModal = null;
  UI._handlerEscape = null;

  function el(tag, attrs, hijos) {
    const nodo = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        if (k === 'className') nodo.className = attrs[k];
        else if (k === 'textContent') nodo.textContent = attrs[k];
        else if (k === 'dataset') { for (const dk in attrs[k]) nodo.dataset[dk] = attrs[k][dk]; }
        else if (k === 'style') { for (const sk in attrs[k]) nodo.style[sk] = attrs[k][sk]; }
        else if (k.startsWith('on') && typeof attrs[k] === 'function') nodo.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
        else if (k === 'attrs') { for (const ak in attrs[k]) nodo.setAttribute(ak, attrs[k][ak]); }
        else nodo.setAttribute(k, attrs[k]);
      }
    }
    if (hijos) {
      (Array.isArray(hijos) ? hijos : [hijos]).forEach(h => {
        if (h === null || h === undefined) return;
        if (typeof h === 'string') nodo.appendChild(document.createTextNode(h));
        else nodo.appendChild(h);
      });
    }
    return nodo;
  }
  UI.el = el;

  function badgeEstado(estado) {
    const etiqueta = estado.charAt(0).toUpperCase() + estado.slice(1);
    return '<span class="insignia insignia-' + estado + '">' + U.escaparHTML(etiqueta) + '</span>';
  }
  UI.badgeEstado = badgeEstado;

  function icono(tipo) {
    const paths = {
      cerrar: '<path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>',
      mas: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>',
      editar: '<path d="M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
      borrar: '<path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
      atras: '<path d="M15 18l-6-6 6-6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
      adelante: '<path d="M9 18l6-6-6-6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
    };
    return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' + (paths[tipo] || '') + '</svg>';
  }
  UI.icono = icono;

  UI.aplicarTema = function () {
    const tema = App.Store.estado.config.tema || 'auto';
    document.documentElement.setAttribute('data-theme', tema);
  };

  UI.cicloTema = function () {
    const orden = ['auto', 'claro', 'oscuro'];
    const etiquetas = { auto: 'Automático', claro: 'Claro', oscuro: 'Oscuro' };
    const actual = App.Store.estado.config.tema || 'auto';
    const idx = orden.indexOf(actual);
    const siguiente = orden[(idx + 1) % 3];
    App.Store.estado.config.tema = siguiente;
    App.Store.guardar();
    UI.aplicarTema();
    UI.toast('Tema: ' + etiquetas[siguiente]);
  };

  UI.toast = function (mensaje, opciones) {
    opciones = opciones || {};
    const cont = document.getElementById('toast-container');
    if (!cont) return;
    const toast = el('div', { className: 'toast' });
    const msg = el('div', { className: 'toast-mensaje', textContent: mensaje });
    toast.appendChild(msg);
    if (opciones.accion) {
      const btn = el('button', { className: 'toast-accion', type: 'button', textContent: opciones.accion });
      btn.addEventListener('click', function () {
        try { if (opciones.onAccion) opciones.onAccion(); } catch (e) { console.error(e); }
        toast.remove();
      });
      toast.appendChild(btn);
    }
    cont.appendChild(toast);
    const duracion = opciones.duracion || (opciones.accion ? 6000 : 3500);
    setTimeout(function () { if (toast.parentNode) toast.remove(); }, duracion);
  };

  UI.modal = function (opciones) {
    opciones = opciones || {};
    const cont = document.getElementById('modal-container');
    if (!cont) return null;
    cont.innerHTML = '';
    UI._onCerrarModal = (typeof opciones.onCerrar === 'function') ? opciones.onCerrar : null;

    const modal = el('div', { className: 'modal', attrs: { role: 'dialog', 'aria-modal': 'true' } });
    const cab = el('div', { className: 'modal-cabecera' });
    const titulo = el('h2', { className: 'modal-titulo', textContent: opciones.titulo || '' });
    cab.appendChild(titulo);
    const btnCerrar = el('button', {
      className: 'btn-icono', type: 'button', attrs: { 'aria-label': 'Cerrar' },
      onClick: UI.cerrarModal
    });
    btnCerrar.innerHTML = icono('cerrar');
    cab.appendChild(btnCerrar);
    modal.appendChild(cab);

    const cuerpo = el('div', { className: 'modal-cuerpo' });
    if (typeof opciones.contenido === 'string') cuerpo.innerHTML = opciones.contenido;
    else if (opciones.contenido instanceof Node) cuerpo.appendChild(opciones.contenido);
    modal.appendChild(cuerpo);

    if (Array.isArray(opciones.acciones) && opciones.acciones.length) {
      const pie = el('div', { className: 'modal-pie' });
      opciones.acciones.forEach(function (acc) {
        const b = el('button', { className: 'btn ' + (acc.clase || ''), type: 'button', textContent: acc.texto || 'Aceptar' });
        b.addEventListener('click', function () {
          let res = true;
          if (typeof acc.onClick === 'function') res = acc.onClick();
          if (res !== false) UI.cerrarModal();
        });
        pie.appendChild(b);
      });
      modal.appendChild(pie);
    }

    cont.appendChild(modal);
    cont.classList.add('abierto');
    cont.setAttribute('aria-hidden', 'false');

    const primer = modal.querySelector('button, input, select, textarea, a[href]');
    if (primer && typeof primer.focus === 'function') primer.focus();

    UI._handlerEscape = function (ev) {
      if (ev.key === 'Escape') { UI.cerrarModal(); }
    };
    document.addEventListener('keydown', UI._handlerEscape);

    return modal;
  };

  UI.cerrarModal = function () {
    const cont = document.getElementById('modal-container');
    if (!cont) return;
    const cb = UI._onCerrarModal;
    UI._onCerrarModal = null;
    cont.classList.remove('abierto');
    cont.setAttribute('aria-hidden', 'true');
    cont.innerHTML = '';
    if (UI._handlerEscape) {
      document.removeEventListener('keydown', UI._handlerEscape);
      UI._handlerEscape = null;
    }
    if (cb) { try { cb(); } catch (e) { console.error(e); } }
  };

  UI.confirmar = function (titulo, mensaje, textoAceptar, textoCancelar) {
    return new Promise(function (resolve) {
      let resuelto = false;
      function resolver(v) { if (!resuelto) { resuelto = true; resolve(v); } }
      UI.modal({
        titulo: titulo,
        contenido: '<p>' + U.escaparHTML(mensaje) + '</p>',
        onCerrar: function () { resolver(false); },
        acciones: [
          { texto: textoCancelar || 'Cancelar', clase: 'btn-fantasma', onClick: function () { resolver(false); } },
          { texto: textoAceptar || 'Continuar', clase: 'btn-primario', onClick: function () { resolver(true); } }
        ]
      });
    });
  };

  UI.renderPensum = function () {
    const cont = document.getElementById('vista-pensum');
    if (!cont) return;

    cont.innerHTML = '';
    const resumen = el('div', { className: 'resumen-pensum', attrs: { id: 'pensum-resumen' } });
    cont.appendChild(resumen);

    const buscador = el('div', { className: 'buscador' });
    const inputBuscar = el('input', {
      className: 'campo', type: 'search', attrs: {
        id: 'pensum-buscar', 'aria-label': 'Buscar materia por código o nombre',
        placeholder: 'Buscar por código o nombre…', autocomplete: 'off'
      }
    });
    inputBuscar.value = UI.filtrosPensum.texto;
    buscador.appendChild(inputBuscar);
    cont.appendChild(buscador);

    const filtros = el('div', { className: 'filtros' });
    const grupoEstados = el('div', { className: 'filtros-grupo', attrs: { role: 'group', 'aria-label': 'Filtrar por estado' } });
    [['todas', 'Todas'], ['pendiente', 'Pendientes'], ['cursando', 'Cursando'],
     ['aprobada', 'Aprobadas'], ['reprobada', 'Reprobadas'], ['retirada', 'Retiradas']].forEach(function (par) {
      const chip = el('button', {
        className: 'chip' + (UI.filtrosPensum.estados === par[0] ? ' activo' : ''),
        type: 'button', textContent: par[1], dataset: { filtroEstado: par[0] }
      });
      grupoEstados.appendChild(chip);
    });
    filtros.appendChild(grupoEstados);

    const grupoTipos = el('div', { className: 'filtros-grupo', attrs: { role: 'group', 'aria-label': 'Filtrar por tipo' } });
    [['todos', 'Todos'], ['Básica', 'Básica'], ['Institucional', 'Institucional'],
     ['Ciencias', 'Ciencias'], ['Profesional', 'Profesional'], ['Grado', 'Grado']].forEach(function (par) {
      const chip = el('button', {
        className: 'chip' + (UI.filtrosPensum.tipo === par[0] ? ' activo' : ''),
        type: 'button', textContent: par[1], dataset: { filtroTipo: par[0] }
      });
      grupoTipos.appendChild(chip);
    });
    filtros.appendChild(grupoTipos);
    cont.appendChild(filtros);

    const contador = el('div', { className: 'contador-resultados', attrs: { id: 'pensum-contador' } });
    cont.appendChild(contador);

    const lista = el('div', { attrs: { id: 'pensum-lista' } });
    cont.appendChild(lista);

    const handlerBuscar = U.debounce(function () {
      UI.filtrosPensum.texto = inputBuscar.value;
      UI.actualizarListaPensum();
    }, 180);
    inputBuscar.addEventListener('input', handlerBuscar);

    grupoEstados.addEventListener('click', function (ev) {
      const chip = ev.target.closest('[data-filtro-estado]');
      if (!chip) return;
      UI.filtrosPensum.estados = chip.dataset.filtroEstado;
      grupoEstados.querySelectorAll('.chip').forEach(function (c) { c.classList.remove('activo'); });
      chip.classList.add('activo');
      UI.actualizarListaPensum();
    });

    grupoTipos.addEventListener('click', function (ev) {
      const chip = ev.target.closest('[data-filtro-tipo]');
      if (!chip) return;
      UI.filtrosPensum.tipo = chip.dataset.filtroTipo;
      grupoTipos.querySelectorAll('.chip').forEach(function (c) { c.classList.remove('activo'); });
      chip.classList.add('activo');
      UI.actualizarListaPensum();
    });

    lista.addEventListener('click', manejarClickPensum);
    lista.addEventListener('change', manejarCambioPensum);
    lista.addEventListener('click', manejarClickMateriaDetalle);

    UI.actualizarResumenPensum();
    UI.actualizarListaPensum();
  };

  UI.actualizarResumenPensum = function () {
    const cont = document.getElementById('pensum-resumen');
    if (!cont) return;
    const total = P.creditosTotales();
    const aprobados = P.creditosAprobados();
    const cursando = P.creditosCursando();
    const pct = P.progreso();
    const counts = P.contarPorEstado();
    const indice = P.indiceGeneral();
    const aprobadas = counts.aprobada;
    cont.innerHTML = '';

    const fila = el('div', { className: 'fila', style: { justifyContent: 'space-between', marginBottom: '8px' } });
    const titulo = el('strong', { textContent: 'Progreso del pensum' });
    fila.appendChild(titulo);
    const pctEl = el('span', { className: 'negrita', textContent: (Math.round(pct * 10) / 10).toFixed(1) + ' %' });
    fila.appendChild(pctEl);
    cont.appendChild(fila);

    const barra = el('div', { className: 'progreso' });
    const relleno = el('div', { className: 'progreso-barra', style: { width: Math.min(100, pct) + '%' } });
    barra.appendChild(relleno);
    cont.appendChild(barra);

    const datos = el('div', { className: 'fila-datos' });
    [
      ['Créditos aprobados', aprobados + ' / ' + total],
      ['Aprobadas', aprobadas + ' / 70'],
      ['Cursando', cursando + ' cr'],
      ['Índice general', indice === null ? '—' : indice.toFixed(2)]
    ].forEach(function (par) {
      const d = el('div', { className: 'dato' });
      d.appendChild(el('span', { className: 'dato-etiqueta', textContent: par[0] }));
      d.appendChild(el('span', { className: 'dato-valor', textContent: par[1] }));
      datos.appendChild(d);
    });
    cont.appendChild(datos);

    if (counts.aprobada > 0 && P.all().some(function (m) { return P.getEstado(m.codigo) === 'aprobada' && P.getNota(m.codigo) === null; })) {
      const aviso = el('div', { className: 'texto-tenue texto-pequeno', style: { marginTop: '8px' },
        textContent: 'Nota: hay materias aprobadas sin nota; no entran al índice.' });
      cont.appendChild(aviso);
    }
  };

  function coincideFiltros(m) {
    const f = UI.filtrosPensum;
    if (f.estados !== 'todas' && P.getEstado(m.codigo) !== f.estados) return false;
    if (f.tipo !== 'todos' && m.tipo !== f.tipo) return false;
    if (f.texto && f.texto.trim()) {
      const q = U.normalizar(f.texto);
      const cod = U.normalizar(m.codigo);
      const nom = U.normalizar(m.nombre);
      if (cod.indexOf(q) < 0 && nom.indexOf(q) < 0) return false;
    }
    return true;
  }

  /* F1: Handler JS explícito en <summary> con preventDefault() + toggle manual de details.open,
         ignorando clicks sobre [data-accion="marcar-semestre"]. */
  UI.actualizarListaPensum = function () {
    const lista = document.getElementById('pensum-lista');
    const contador = document.getElementById('pensum-contador');
    if (!lista) return;

    const semestres = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    let totalResultados = 0;
    const hayFiltroActivo = UI.filtrosPensum.estados !== 'todas' || UI.filtrosPensum.tipo !== 'todos' || Boolean(UI.filtrosPensum.texto.trim());
    lista.innerHTML = '';

    semestres.forEach(function (sem) {
      const materias = P.all().filter(function (m) { return m.semestre === sem && coincideFiltros(m); });
      if (materias.length === 0) return;
      totalResultados += materias.length;

      const stats = P.semestreStats(sem);
      const details = el('details', { className: 'semestre', dataset: { semestre: sem } });
      if (hayFiltroActivo || UI.semestresAbiertos.has(sem)) {
        details.open = true;
      }

      const summary = el('summary');
      const cabTexto = el('div', { className: 'semestre-cabecera-texto' });
      cabTexto.appendChild(el('strong', { textContent: 'Semestre ' + sem }));
      cabTexto.appendChild(el('span', {
        textContent: 'aprobadas ' + stats.aprobadas + '/' + stats.total + ' · créditos ' + stats.creditosAp + '/' + stats.creditosTot
      }));
      summary.appendChild(cabTexto);

      const btnMarcar = el('button', {
        className: 'btn btn-sm btn-fantasma', type: 'button',
        textContent: 'Marcar aprobado', dataset: { accion: 'marcar-semestre', semestre: sem }
      });
      summary.appendChild(btnMarcar);

      summary.addEventListener('click', function (ev) {
        if (ev.target.closest('[data-accion="marcar-semestre"]')) return;
        ev.preventDefault();
        details.open = !details.open;
        if (details.open) UI.semestresAbiertos.add(sem);
        else UI.semestresAbiertos.delete(sem);
      });

      details.appendChild(summary);

      const contMat = el('div', { className: 'semestre-materias' });
      materias.forEach(function (m) { contMat.appendChild(renderTarjetaMateria(m)); });
      details.appendChild(contMat);

      lista.appendChild(details);
    });

    if (totalResultados === 0) {
      lista.appendChild(el('div', { className: 'vacio', textContent: 'No hay materias que coincidan con los filtros.' }));
    }

    if (contador) {
      contador.innerHTML = '';
      contador.appendChild(el('span', { textContent: totalResultados + ' materia(s) mostrada(s)' }));
      const accBar = el('div', { className: 'fila', style: { gap: '6px' } });
      const todosAbiertos = UI.semestresAbiertos.size >= 11;
      const btnExpandir = el('button', {
        className: 'btn btn-sm btn-fantasma',
        type: 'button',
        textContent: todosAbiertos ? 'Contraer todos' : 'Expandir todos'
      });
      btnExpandir.addEventListener('click', function () {
        if (todosAbiertos) UI.semestresAbiertos.clear();
        else [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].forEach(function (s) { UI.semestresAbiertos.add(s); });
        UI.actualizarListaPensum();
      });
      accBar.appendChild(btnExpandir);

      if (hayFiltroActivo) {
        const btn = el('button', { className: 'btn btn-sm btn-fantasma', type: 'button', textContent: 'Limpiar filtros' });
        btn.addEventListener('click', function () {
          UI.filtrosPensum = { texto: '', estados: 'todas', tipo: 'todos' };
          UI.renderPensum();
        });
        accBar.appendChild(btn);
      }
      contador.appendChild(accBar);
    }
  };

  /* F2: inputNota.disabled solo cuando estado === 'retirada'. */
  function renderTarjetaMateria(m) {
    const estado = P.getEstado(m.codigo);
    const nota = P.getNota(m.codigo);
    const card = el('div', { className: 'materia', dataset: { codigo: m.codigo, estado: estado } });

    const cab = el('div', { className: 'materia-cabecera' });
    const titulo = el('div', { className: 'materia-titulo' });
    titulo.appendChild(el('div', { className: 'materia-codigo', textContent: m.codigo }));
    const nombreBtn = el('button', {
      type: 'button', className: 'materia-nombre', style: {
        background: 'none', border: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', color: 'inherit'
      }, textContent: m.nombre, dataset: { abrirDetalle: m.codigo }
    });
    titulo.appendChild(nombreBtn);
    cab.appendChild(titulo);

    const meta = el('div', { className: 'materia-meta' });
    meta.innerHTML = badgeEstado(estado) +
      ' <span class="insignia insignia-tipo">' + U.escaparHTML(m.tipo) + '</span>' +
      ' <span class="texto-tenue">' + m.creditos + ' cr</span>';
    cab.appendChild(meta);
    card.appendChild(cab);

    if (m.prereq.length > 0 || m.coreq.length > 0) {
      const chips = el('div', { className: 'materia-chips' });
      if (m.prereq.length > 0) {
        chips.appendChild(el('span', { className: 'materia-chips-label', textContent: 'PRE:' }));
        if (m.prereq.includes('ALL_APPROVED')) {
          const faltan = P.all().filter(function (x) { return x.codigo !== m.codigo && P.getEstado(x.codigo) !== 'aprobada'; }).length;
          chips.appendChild(el('span', {
            className: 'chip chip-sm ' + (faltan === 0 ? 'chip-prereq-ok' : 'chip-prereq-falta'),
            textContent: faltan === 0 ? '✓ Todas las 69' : '✗ Faltan ' + faltan
          }));
        } else {
          m.prereq.forEach(function (cod) {
            const ok = P.getEstado(cod) === 'aprobada';
            const chip = el('button', {
              className: 'chip chip-sm ' + (ok ? 'chip-prereq-ok' : 'chip-prereq-falta'),
              type: 'button', textContent: (ok ? '✓ ' : '✗ ') + cod, dataset: { abrirDetalle: cod }
            });
            chips.appendChild(chip);
          });
        }
      }
      if (m.coreq.length > 0) {
        chips.appendChild(el('span', { className: 'materia-chips-label', textContent: 'CO:' }));
        m.coreq.forEach(function (cod) {
          const e = P.getEstado(cod);
          let clase = 'chip-coreq-falta';
          if (e === 'aprobada') clase = 'chip-coreq-ok';
          else if (e === 'cursando' || P.estaPreseleccionada(cod)) clase = 'chip-coreq-cursando';
          const chip = el('button', {
            className: 'chip chip-sm ' + clase, type: 'button',
            textContent: 'CO ' + cod, dataset: { abrirDetalle: cod }
          });
          chips.appendChild(chip);
        });
      }
      card.appendChild(chips);
    }

    const acciones = el('div', { className: 'materia-acciones' });
    const select = el('select', {
      className: 'select', dataset: { codigo: m.codigo, accion: 'cambiar-estado' },
      attrs: { 'aria-label': 'Estado de ' + m.codigo }
    });
    [['pendiente', 'Pendiente'], ['cursando', 'Cursando'], ['aprobada', 'Aprobada'],
     ['reprobada', 'Reprobada'], ['retirada', 'Retirada']].forEach(function (op) {
      const opt = el('option', { value: op[0], textContent: op[1] });
      if (op[0] === estado) opt.selected = true;
      select.appendChild(opt);
    });
    acciones.appendChild(select);

    const inputNota = el('input', {
      className: 'campo', type: 'number', attrs: {
        min: 0, max: 100, step: 0.01, inputmode: 'decimal',
        'aria-label': 'Nota final de ' + m.codigo, placeholder: 'Nota (0-100)'
      }, dataset: { codigo: m.codigo, accion: 'cambiar-nota' }
    });
    if (nota !== null) inputNota.value = nota;
    inputNota.disabled = (estado === 'retirada');
    acciones.appendChild(inputNota);

    const btnDetalle = el('button', {
      className: 'btn btn-sm btn-fantasma', type: 'button', textContent: 'Detalle',
      dataset: { abrirDetalle: m.codigo }
    });
    acciones.appendChild(btnDetalle);

    card.appendChild(acciones);
    return card;
  }

  function manejarClickPensum(ev) {
    const btnMarcar = ev.target.closest('[data-accion="marcar-semestre"]');
    if (!btnMarcar) return;
    ev.preventDefault();
    ev.stopPropagation();
    const sem = parseInt(btnMarcar.dataset.semestre, 10);
    if (!isNaN(sem)) marcarSemestreAprobado(sem);
  }

  function manejarCambioPensum(ev) {
    const target = ev.target;
    if (!target || !target.dataset) return;
    if (target.dataset.accion === 'cambiar-estado') {
      const codigo = target.dataset.codigo;
      const nuevo = target.value;
      cambiarEstadoUI(codigo, nuevo);
    } else if (target.dataset.accion === 'cambiar-nota') {
      const codigo = target.dataset.codigo;
      const valorRaw = target.value.trim();
      let num = null;
      if (valorRaw !== '') {
        num = parseFloat(valorRaw);
        if (isNaN(num) || num < 0 || num > 100) {
          UI.toast('Nota inválida (0–100)');
          const reg = P.getRegistro(codigo);
          target.value = (reg && typeof reg.nota === 'number') ? reg.nota : '';
          return;
        }
      }
      const anterior = App.Store.estado.materias[codigo] ? U.clone(App.Store.estado.materias[codigo]) : null;
      const r = P.setNota(codigo, num);
      if (!r.cambiado) { UI.toast(r.error || 'No se pudo guardar la nota'); return; }
      if (r.estadoCambiado) {
        UI.toast(codigo + ' → ' + r.estadoAplicado + ' (' + num + ')', {
          accion: 'Deshacer',
          onAccion: function () { P.restaurarRegistro(codigo, anterior); refrescarPensumPreservando(); }
        });
      }
      refrescarPensumPreservando();
    }
  }

  function cambiarEstadoUI(codigo, nuevo) {
    const check = P.verificarMarcar(codigo, nuevo);
    const aplicar = function () {
      const anterior = App.Store.estado.materias[codigo] ? U.clone(App.Store.estado.materias[codigo]) : null;
      const r = P.setEstado(codigo, nuevo);
      if (!r.cambiado) { UI.toast(r.error || 'No se pudo cambiar'); return; }
      if (r.corregido) {
        UI.toast('Se aplicó ' + r.estadoAplicado + ' (coherencia nota/estado)', {
          accion: 'Deshacer',
          onAccion: function () { P.restaurarRegistro(codigo, anterior); refrescarPensumPreservando(); }
        });
      }
      refrescarPensumPreservando();
    };
    if (check && check.advertencia) {
      UI.confirmar('Confirmar cambio de estado', check.advertencia, 'Continuar', 'Cancelar').then(function (ok) {
        if (ok) aplicar(); else refrescarPensumPreservando();
      });
    } else {
      aplicar();
    }
  }

  function marcarSemestreAprobado(semestre) {
    const stats = P.semestreStats(semestre);
    const pendientes = stats.materias.filter(function (m) { return P.getEstado(m.codigo) !== 'aprobada'; });
    if (pendientes.length === 0) { UI.toast('Todas las materias del semestre ya están aprobadas'); return; }
    UI.confirmar('Marcar semestre ' + semestre,
      '¿Marcar las ' + pendientes.length + ' materias pendientes del semestre ' + semestre + ' como Aprobadas?',
      'Sí, marcar', 'Cancelar').then(function (ok) {
      if (!ok) return;
      const antes = {};
      pendientes.forEach(function (m) {
        antes[m.codigo] = App.Store.estado.materias[m.codigo] ? U.clone(App.Store.estado.materias[m.codigo]) : null;
        P.setEstado(m.codigo, 'aprobada');
      });
      UI.semestresAbiertos.add(semestre);
      UI.toast('Semestre ' + semestre + ' marcado como aprobado', {
        accion: 'Deshacer',
        onAccion: function () {
          Object.keys(antes).forEach(function (c) { P.restaurarRegistro(c, antes[c]); });
          refrescarPensumPreservando();
        }
      });
      refrescarPensumPreservando();
    });
  }

  function refrescarPensumPreservando() {
    const focoActivo = document.activeElement;
    const focoCodigo = (focoActivo && focoActivo.dataset) ? focoActivo.dataset.codigo : null;
    const focoAccion = (focoActivo && focoActivo.dataset) ? focoActivo.dataset.accion : null;

    UI.actualizarListaPensum();
    UI.actualizarResumenPensum();

    if (focoCodigo && focoAccion) {
      const nuevo = document.querySelector('[data-codigo="' + focoCodigo + '"][data-accion="' + focoAccion + '"]');
      if (nuevo && typeof nuevo.focus === 'function') nuevo.focus();
    }
  }
  UI.refrescarPensumPreservando = refrescarPensumPreservando;

  function manejarClickMateriaDetalle(ev) {
    const btn = ev.target.closest('[data-abrir-detalle]');
    if (!btn) return;
    ev.preventDefault();
    ev.stopPropagation();
    UI.abrirDetalleMateria(btn.dataset.abrirDetalle);
  }

  UI.abrirDetalleMateria = function (codigo) {
    const m = P.byCode(codigo);
    if (!m) return;
    const estado = P.getEstado(codigo);
    const nota = P.getNota(codigo);
    const periodo = P.getPeriodo(codigo);
    const historial = P.getHistorial(codigo);
    const des = App.Motor.desbloquea(codigo);
    const dependientes = P.all().filter(function (x) {
      return x.codigo !== codigo && (x.prereq.includes(codigo) || x.coreq.includes(codigo));
    });

    const html = [];
    html.push('<p><strong class="texto-mono">' + U.escaparHTML(m.codigo) + '</strong> · ' + U.escaparHTML(m.nombre) + '</p>');
    html.push('<p style="margin-top:8px;">' +
      badgeEstado(estado) +
      ' <span class="insignia insignia-tipo">' + U.escaparHTML(m.tipo) + '</span>' +
      ' <span class="texto-tenue">' + m.creditos + ' créditos · Semestre ' + m.semestre + '</span></p>');
    html.push('<p style="margin-top:8px;">Nota actual: <strong>' + (nota === null ? '—' : nota.toFixed(2)) + '</strong> · Período: <strong>' + U.escaparHTML(periodo || '—') + '</strong></p>');

    if (m.prereq.length > 0) {
      html.push('<div class="separador"></div><p class="negrita">Prerrequisitos</p><div class="materia-chips">');
      if (m.prereq.includes('ALL_APPROVED')) {
        const faltan = P.all().filter(function (x) { return x.codigo !== codigo && P.getEstado(x.codigo) !== 'aprobada'; }).length;
        html.push('<span class="chip chip-sm ' + (faltan === 0 ? 'chip-prereq-ok' : 'chip-prereq-falta') + '">' +
          (faltan === 0 ? '✓ Todas las 69 aprobadas' : '✗ Te faltan ' + faltan + ' materias') + '</span>');
      } else {
        m.prereq.forEach(function (cod) {
          const ok = P.getEstado(cod) === 'aprobada';
          html.push('<button class="chip chip-sm ' + (ok ? 'chip-prereq-ok' : 'chip-prereq-falta') +
            '" type="button" data-navegar="' + U.escaparHTML(cod) + '">' + (ok ? '✓ ' : '✗ ') + U.escaparHTML(cod) + '</button>');
        });
      }
      html.push('</div>');
    }

    if (m.coreq.length > 0) {
      html.push('<div class="separador"></div><p class="negrita">Correquisitos</p><div class="materia-chips">');
      m.coreq.forEach(function (cod) {
        const e = P.getEstado(cod);
        let clase = 'chip-coreq-falta';
        if (e === 'aprobada') clase = 'chip-coreq-ok';
        else if (e === 'cursando' || P.estaPreseleccionada(cod)) clase = 'chip-coreq-cursando';
        html.push('<button class="chip chip-sm ' + clase + '" type="button" data-navegar="' + U.escaparHTML(cod) + '">CO ' + U.escaparHTML(cod) + '</button>');
      });
      html.push('</div>');
    }

    html.push('<div class="separador"></div>');
    html.push('<p class="negrita">Desbloquea</p>');
    if (des.count === 0) {
      html.push('<p class="texto-tenue">No desbloquea ninguna otra materia.</p>');
    } else {
      html.push('<p class="texto-tenue">' + des.count + ' materia(s) dependen de esta (' + des.creditos + ' créditos).</p>');
      html.push('<div class="materia-chips" style="margin-top:6px;">');
      dependientes.forEach(function (x) {
        html.push('<button class="chip chip-sm" type="button" data-navegar="' + U.escaparHTML(x.codigo) + '">' + U.escaparHTML(x.codigo) + '</button>');
      });
      html.push('</div>');
    }

    if (historial.length > 0) {
      html.push('<div class="separador"></div>');
      html.push('<p class="negrita">Historial</p><div class="columna">');
      historial.forEach(function (h) {
        html.push('<div class="texto-tenue texto-pequeno">' +
          U.escaparHTML(h.periodo || '—') + ' · ' + U.escaparHTML(h.estado) +
          (h.nota !== null && h.nota !== undefined ? ' · Nota: ' + h.nota : '') + '</div>');
      });
      html.push('</div>');
    }

    const modal = UI.modal({
      titulo: 'Detalle · ' + m.codigo,
      contenido: '<div>' + html.join('') + '</div>',
      acciones: [
        { texto: 'Editar horario', clase: 'btn-fantasma', onClick: function () { UI.abrirEditorHorario(codigo); } },
        { texto: 'Cerrar', clase: 'btn-primario', onClick: function () {} }
      ]
    });

    if (modal) {
      modal.addEventListener('click', function (ev) {
        const btn = ev.target.closest('[data-navegar]');
        if (!btn) return;
        ev.preventDefault();
        UI.abrirDetalleMateria(btn.dataset.navegar);
      });
    }
  };
})();
/* ---------- UI · Próximo ---------- */
(function () {
  'use strict';
  const App = window.App;
  const U = App.Util;
  const P = App.Pensum;
  const UI = App.UI;
  const el = UI.el;

  UI.renderProximo = function () {
    const cont = document.getElementById('vista-proximo');
    if (!cont) return;
    cont.innerHTML = '';

    const header = el('div', { className: 'motor-resumen', attrs: { id: 'proximo-resumen' } });
    cont.appendChild(header);

    const acciones = el('div', { className: 'fila', style: { marginBottom: '12px', gap: '8px' } });
    const btnAuto = el('button', { className: 'btn btn-sm', type: 'button', textContent: 'Autoseleccionar hasta el límite', id: 'proximo-auto' });
    const btnMarcar = el('button', { className: 'btn btn-sm btn-primario', type: 'button', textContent: 'Marcar preselección como Cursando', id: 'proximo-marcar' });
    const btnLimpiar = el('button', { className: 'btn btn-sm btn-fantasma', type: 'button', textContent: 'Limpiar preselección', id: 'proximo-limpiar' });
    acciones.appendChild(btnAuto);
    acciones.appendChild(btnMarcar);
    acciones.appendChild(btnLimpiar);
    cont.appendChild(acciones);

    const lista = el('div', { className: 'motor-lista', attrs: { id: 'proximo-lista' } });
    cont.appendChild(lista);

    const bloqueadas = el('div', { className: 'bloqueadas', attrs: { id: 'proximo-bloqueadas' } });
    cont.appendChild(bloqueadas);

    btnAuto.addEventListener('click', function () { autoseleccionar(); });
    btnMarcar.addEventListener('click', function () { marcarPreseleccionCursando(); });
    btnLimpiar.addEventListener('click', function () {
      if (P.getPreseleccion().length === 0) return;
      const antes = P.getPreseleccion().slice();
      P.setPreseleccion([]);
      UI.toast('Preselección limpiada', {
        accion: 'Deshacer',
        onAccion: function () { P.setPreseleccion(antes); refrescarProximo(); }
      });
      refrescarProximo();
    });

    /* F5: change + fallback de click sobre checkbox */
    lista.addEventListener('change', manejarCambioProximo);
    lista.addEventListener('click', function (ev) {
      const chk = ev.target && ev.target.matches && ev.target.matches('input[type="checkbox"][data-codigo]') ? ev.target : null;
      if (!chk) return;
      setTimeout(function () {
        if (!chk.dataset || !chk.dataset.codigo) return;
        const codigos = chk.dataset.codigo.split(',');
        const esperado = codigos.every(function (c) { return P.estaPreseleccionada(c); });
        if (chk.checked !== esperado) manejarCambioProximo({ target: chk });
      }, 0);
    });

    refrescarProximo();
  };

  /* F4: .motor-item construido como <label> para que toda la tarjeta sea zona de toque del checkbox. */
  function refrescarProximo() {
    const resumen = document.getElementById('proximo-resumen');
    const lista = document.getElementById('proximo-lista');
    const bloqueadas = document.getElementById('proximo-bloqueadas');
    if (!resumen || !lista || !bloqueadas) return;

    const prioridad = App.Motor.priorizar();
    const presel = P.getPreseleccion();
    const config = App.Store.estado.config;
    const totalCred = presel.reduce(function (s, c) { const m = P.byCode(c); return s + (m ? m.creditos : 0); }, 0);
    const limite = config.limiteCreditos;
    const ratio = limite > 0 ? totalCred / limite : 0;
    const cerca = ratio >= 0.9 && totalCred <= limite;
    const excedido = totalCred > limite;

    resumen.innerHTML = '';
    const barra = el('div', { className: 'preseleccion-barra' });
    barra.appendChild(el('span', { textContent: 'Preselección: ' + presel.length + ' materia(s)' }));
    const totalEl = el('span', {
      className: 'preseleccion-total' + (excedido ? ' excedido' : cerca ? ' cerca' : ''),
      textContent: totalCred + ' / ' + limite + ' cr'
    });
    barra.appendChild(totalEl);
    resumen.appendChild(barra);

    const prog = el('div', { className: 'progreso' });
    const relleno = el('div', {
      className: 'progreso-barra' + (excedido ? ' peligro' : cerca ? ' aviso' : ''),
      style: { width: Math.min(100, (ratio * 100)) + '%' }
    });
    prog.appendChild(relleno);
    resumen.appendChild(prog);

    if (excedido) {
      resumen.appendChild(el('div', {
        className: 'texto-pequeno', style: { color: 'var(--danger)', marginTop: '6px' },
        textContent: 'Excedes el límite en ' + (totalCred - limite) + ' créditos.'
      }));
    }

    resumen.appendChild(el('p', {
      className: 'texto-tenue texto-pequeno', style: { marginTop: '8px' },
      textContent: 'Semestre de avance: ' + prioridad.semestreAvance + '. Profundidad máxima del grafo: ' + prioridad.maxProf + '.'
    }));

    lista.innerHTML = '';
    if (prioridad.items.length === 0) {
      lista.appendChild(el('div', { className: 'vacio', textContent: 'No hay materias habilitadas para el próximo semestre.' }));
    }

    prioridad.items.forEach(function (item) {
      if (item.tipo === 'par') {
        const a = item.principal;
        const b = item.pareja;
        const codigos = [a.materia.codigo, b.materia.codigo];
        const marcado = codigos.every(function (c) { return presel.includes(c); });
        const itemEl = el('label', { className: 'motor-item', style: { cursor: 'pointer' } });
        const chk = el('input', {
          type: 'checkbox', dataset: { codigo: codigos.join(','), par: '1' },
          attrs: { 'aria-label': 'Seleccionar par ' + codigos.join(' + ') }
        });
        if (marcado) chk.checked = true;
        itemEl.appendChild(chk);

        const contenido = el('div', { className: 'motor-item-contenido' });
        const titulo = el('div');
        titulo.innerHTML =
          '<strong class="texto-mono">' + U.escaparHTML(codigos[0]) + ' + ' + U.escaparHTML(codigos[1]) + '</strong>' +
          ' · ' + (a.materia.creditos + b.materia.creditos) + ' cr';
        contenido.appendChild(titulo);
        contenido.appendChild(el('div', { className: 'texto-tenue texto-pequeno',
          textContent: a.materia.nombre + ' + ' + b.materia.nombre }));
        contenido.appendChild(el('div', { className: 'motor-razon',
          textContent: 'Par obligatorio · ' + textoRazon(a) }));
        const insig = el('div', { className: 'motor-insignias' });
        insig.innerHTML = insigniasItem(a) + insigniasItem(b);
        contenido.appendChild(insig);
        itemEl.appendChild(contenido);
        lista.appendChild(itemEl);
      } else {
        const a = item.principal;
        const codigo = a.materia.codigo;
        const marcado = presel.includes(codigo);
        const itemEl = el('label', { className: 'motor-item', style: { cursor: 'pointer' } });
        const chk = el('input', {
          type: 'checkbox', dataset: { codigo: codigo },
          attrs: { 'aria-label': 'Seleccionar ' + codigo }
        });
        if (marcado) chk.checked = true;
        itemEl.appendChild(chk);

        const contenido = el('div', { className: 'motor-item-contenido' });
        const titulo = el('div');
        titulo.innerHTML =
          '<strong class="texto-mono">' + U.escaparHTML(codigo) + '</strong>' +
          ' · ' + U.escaparHTML(a.materia.nombre) +
          ' <span class="texto-tenue">(' + a.materia.creditos + ' cr)</span>';
        contenido.appendChild(titulo);
        contenido.appendChild(el('div', { className: 'motor-razon', textContent: textoRazon(a) }));
        const insig = el('div', { className: 'motor-insignias' });
        insig.innerHTML = insigniasItem(a);
        contenido.appendChild(insig);

        if (marcado) {
          const choques = App.Horario.detectarChoques().filter(function (ch) {
            return (ch.a && ch.a.codigo === codigo) || (ch.b && ch.b.codigo === codigo);
          });
          if (choques.length > 0) {
            contenido.appendChild(el('div', {
              className: 'texto-pequeno', style: { color: 'var(--danger)', marginTop: '4px' },
              textContent: '⚠️ Tiene ' + choques.length + ' choque(s) de horario.'
            }));
          }
        }
        itemEl.appendChild(contenido);
        lista.appendChild(itemEl);
      }
    });

    bloqueadas.innerHTML = '';
    const bl = App.Motor.bloqueadas();
    if (bl.length > 0) {
      bloqueadas.appendChild(el('h3', { style: { fontSize: '1rem', marginBottom: '8px' },
        textContent: 'Bloqueadas (' + bl.length + ')' }));
      bl.forEach(function (x) {
        const item = el('div', { className: 'bloqueada-item' });
        item.innerHTML =
          '<div><strong class="texto-mono">' + U.escaparHTML(x.materia.codigo) + '</strong> · ' +
          U.escaparHTML(x.materia.nombre) +
          ' <span class="texto-tenue">(' + x.materia.creditos + ' cr · Sem ' + x.materia.semestre + ')</span></div>' +
          '<div class="bloqueada-prereqs">' +
          x.faltantes.map(function (f) {
            return '<span class="chip chip-sm chip-prereq-falta">✗ ' + U.escaparHTML(f) + '</span>';
          }).join('') +
          '</div>';
        bloqueadas.appendChild(item);
      });
    }
  }

  function textoRazon(a) {
    const partes = [];
    if (a.estado === 'reprobada') partes.push('Repetir');
    if (a.atrasada) partes.push('Atrasada');
    if (a.desbloquea > 0) partes.push('Desbloquea ' + a.desbloquea + ' materia(s) (' + a.creditosDesbloqueados + ' cr)');
    if (a.rutaCritica) partes.push('Ruta crítica');
    if (partes.length === 0) partes.push('Habilitada');
    return partes.join(' · ');
  }

  function insigniasItem(a) {
    let h = '';
    if (a.estado === 'reprobada') h += '<span class="insignia insignia-reprobada">Repetir</span> ';
    if (a.atrasada) h += '<span class="insignia insignia-retirada">Atrasada</span> ';
    if (a.rutaCritica) h += '<span class="insignia insignia-info">Ruta crítica</span> ';
    if (a.desbloquea > 0) h += '<span class="insignia insignia-tipo">Desbloquea ' + a.desbloquea + '</span> ';
    return h;
  }

  /* F5: Guardas para dataset.codigo ausente */
  function manejarCambioProximo(ev) {
    const chk = ev.target;
    if (!chk || chk.type !== 'checkbox' || !chk.dataset || !chk.dataset.codigo) return;
    const codigos = chk.dataset.codigo.split(',').filter(Boolean);
    if (codigos.length === 0) return;
    const esPar = chk.dataset.par === '1';
    if (chk.checked) {
      if (esPar) {
        codigos.forEach(function (c) {
          if (!P.estaPreseleccionada(c)) P.agregarPreseleccion(c);
        });
        UI.toast('Par ' + codigos.join(' + ') + ' preseleccionado');
      } else {
        const res = P.agregarPreseleccion(codigos[0]);
        if (res.agregadas && res.agregadas.length > 1) {
          UI.toast('Se agregó correquisito: ' + res.agregadas.slice(1).join(', '));
        }
      }
    } else {
      codigos.forEach(function (c) { P.quitarPreseleccion(c); });
    }
    refrescarProximo();
  }

  function autoseleccionar() {
    const config = App.Store.estado.config;
    const limite = config.limiteCreditos;
    const prioridad = App.Motor.priorizar();
    const nueva = [];
    let total = 0;
    prioridad.items.forEach(function (item) {
      let candidatos = [];
      if (item.tipo === 'par') {
        candidatos = [item.principal.materia, item.pareja.materia];
      } else {
        candidatos = [item.principal.materia];
      }
      const cred = candidatos.reduce(function (s, m) { return s + m.creditos; }, 0);
      if (total + cred > limite) return;
      candidatos.forEach(function (m) { nueva.push(m.codigo); });
      total += cred;
    });
    const antes = P.getPreseleccion().slice();
    P.setPreseleccion(nueva);
    UI.toast('Autoseleccionadas ' + nueva.length + ' materia(s) · ' + total + ' cr', {
      accion: 'Deshacer',
      onAccion: function () { P.setPreseleccion(antes); refrescarProximo(); }
    });
    refrescarProximo();
  }

  function marcarPreseleccionCursando() {
    const presel = P.getPreseleccion();
    if (presel.length === 0) { UI.toast('No hay materias preseleccionadas'); return; }
    const periodo = App.Store.estado.config.periodoActual;
    UI.confirmar('Marcar preselección como Cursando',
      'Se marcarán ' + presel.length + ' materia(s) como Cursando en el período ' + periodo + '.',
      'Sí, marcar', 'Cancelar').then(function (ok) {
      if (!ok) return;
      const antes = {};
      presel.forEach(function (c) {
        antes[c] = App.Store.estado.materias[c] ? U.clone(App.Store.estado.materias[c]) : null;
        P.setEstado(c, 'cursando');
        P.setPeriodo(c, periodo);
      });
      P.setPreseleccion([]);
      UI.toast(presel.length + ' materia(s) marcadas como Cursando', {
        accion: 'Deshacer',
        onAccion: function () {
          Object.keys(antes).forEach(function (c) { P.restaurarRegistro(c, antes[c]); });
          refrescarProximo();
        }
      });
      refrescarProximo();
    });
  }

  UI.refrescarProximo = refrescarProximo;
})();

/* ---------- UI · Notas ---------- */
(function () {
  'use strict';
  const App = window.App;
  const U = App.Util;
  const P = App.Pensum;
  const UI = App.UI;
  const el = UI.el;

  UI.renderNotas = function () {
    const cont = document.getElementById('vista-notas');
    if (!cont) return;
    cont.innerHTML = '';

    const indices = el('div', { className: 'notas-indices' });
    const indiceGen = P.indiceGeneral();
    const tarjGen = el('div', { className: 'indice-tarjeta' });
    tarjGen.appendChild(el('div', { className: 'indice-etiqueta', textContent: 'Índice general' }));
    tarjGen.appendChild(el('div', { className: 'indice-valor', textContent: indiceGen === null ? '—' : indiceGen.toFixed(2) }));
    const sinNota = P.all().filter(function (m) { return P.getEstado(m.codigo) === 'aprobada' && P.getNota(m.codigo) === null; });
    if (sinNota.length > 0) {
      tarjGen.appendChild(el('div', { className: 'texto-tenue texto-pequeno',
        textContent: sinNota.length + ' aprobada(s) sin nota no entran al índice.' }));
    }
    indices.appendChild(tarjGen);

    const tarjSem = el('div', { className: 'indice-tarjeta' });
    tarjSem.appendChild(el('div', { className: 'indice-etiqueta', textContent: 'Índice por período' }));
    const periodos = App.Notas.periodosConDatos();
    if (periodos.length === 0) {
      tarjSem.appendChild(el('div', { className: 'indice-valor', textContent: '—' }));
      tarjSem.appendChild(el('div', { className: 'texto-tenue texto-pequeno', textContent: 'Sin períodos con datos.' }));
    } else {
      const select = el('select', { className: 'select', id: 'notas-periodo-select', attrs: { 'aria-label': 'Seleccionar período' } });
      periodos.slice().reverse().forEach(function (p) {
        const opt = el('option', { value: p, textContent: p });
        select.appendChild(opt);
      });
      const valEl = el('div', { className: 'indice-valor', id: 'notas-periodo-valor', textContent: '—' });
      const detEl = el('div', { className: 'texto-tenue texto-pequeno', id: 'notas-periodo-detalle' });
      tarjSem.appendChild(select);
      tarjSem.appendChild(valEl);
      tarjSem.appendChild(detEl);
      select.addEventListener('change', function () { actualizarPeriodo(select.value); });
      setTimeout(function () { actualizarPeriodo(select.value); }, 0);
    }
    indices.appendChild(tarjSem);
    cont.appendChild(indices);

    const secTabla = el('div', { className: 'seccion' });
    secTabla.appendChild(el('h2', { className: 'seccion-titulo', textContent: 'Por período' }));
    if (periodos.length === 0) {
      secTabla.appendChild(el('div', { className: 'vacio', textContent: 'Aún no hay períodos con datos.' }));
    } else {
      const wrapper = el('div', { className: 'tabla-wrapper' });
      const tabla = el('table', { className: 'tabla' });
      const thead = el('thead');
      const trh = el('tr');
      ['Período', 'Índice', 'Cr. intentados', 'Cr. aprobados'].forEach(function (t) {
        trh.appendChild(el('th', { textContent: t }));
      });
      thead.appendChild(trh);
      tabla.appendChild(thead);
      const tbody = el('tbody');
      periodos.forEach(function (p) {
        const info = App.Notas.calcularIndicePeriodo(p);
        const tr = el('tr');
        tr.appendChild(el('td', { textContent: p }));
        tr.appendChild(el('td', { className: 'num', textContent: info.indice === null ? '—' : info.indice.toFixed(2) }));
        tr.appendChild(el('td', { className: 'num', textContent: String(info.intentados) }));
        tr.appendChild(el('td', { className: 'num', textContent: String(info.aprobados) }));
        tbody.appendChild(tr);
      });
      tabla.appendChild(tbody);
      wrapper.appendChild(tabla);
      secTabla.appendChild(wrapper);
      secTabla.appendChild(renderGraficoPeriodos(periodos));
    }
    cont.appendChild(secTabla);

    cont.appendChild(renderCalculadora());
  };

  function actualizarPeriodo(periodo) {
    const valEl = document.getElementById('notas-periodo-valor');
    const detEl = document.getElementById('notas-periodo-detalle');
    if (!valEl || !detEl) return;
    const info = App.Notas.calcularIndicePeriodo(periodo);
    valEl.textContent = info.indice === null ? '—' : info.indice.toFixed(2);
    detEl.textContent = 'Créditos intentados: ' + info.intentados + ' · aprobados: ' + info.aprobados;
  }

  function renderGraficoPeriodos(periodos) {
    const datos = periodos.map(function (p) {
      const info = App.Notas.calcularIndicePeriodo(p);
      return { periodo: p, indice: info.indice };
    }).filter(function (d) { return d.indice !== null; });
    if (datos.length === 0) {
      return el('div', { className: 'vacio', textContent: 'Sin índices registrados para graficar.' });
    }
    const w = 600, h = 220, pad = 32;
    const puntos = datos.map(function (d, i) {
      const x = datos.length === 1 ? pad + (w - pad * 2) / 2 : pad + (i * (w - pad * 2)) / (datos.length - 1);
      const y = pad + (1 - (d.indice / 100)) * (h - pad * 2);
      return { x: x, y: y, indice: d.indice, periodo: d.periodo };
    });
    const pathPuntos = puntos.map(function (p) { return p.x + ',' + p.y; }).join(' ');
    const lineas = [];
    lineas.push('<svg viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Evolución del índice por período" xmlns="http://www.w3.org/2000/svg" style="background:transparent;">');
    [0, 25, 50, 75, 100].forEach(function (y) {
      const py = pad + (1 - y / 100) * (h - pad * 2);
      lineas.push('<line x1="' + pad + '" y1="' + py + '" x2="' + (w - pad) + '" y2="' + py + '" stroke="currentColor" stroke-opacity="0.15" stroke-width="1"/>');
      lineas.push('<text x="' + (pad - 6) + '" y="' + (py + 3) + '" text-anchor="end" font-size="10" fill="currentColor" opacity="0.6">' + y + '</text>');
    });
    lineas.push('<polyline points="' + pathPuntos + '" fill="none" stroke="#2563eb" stroke-width="2"/>');
    puntos.forEach(function (p) {
      lineas.push('<circle cx="' + p.x + '" cy="' + p.y + '" r="4" fill="#2563eb"/>');
      lineas.push('<text x="' + p.x + '" y="' + (p.y - 8) + '" text-anchor="middle" font-size="10" fill="currentColor">' + p.indice.toFixed(1) + '</text>');
      lineas.push('<text x="' + p.x + '" y="' + (h - 8) + '" text-anchor="middle" font-size="9" fill="currentColor" opacity="0.7">' + U.escaparHTML(p.periodo) + '</text>');
    });
    lineas.push('</svg>');
    const cont = el('div', { className: 'grafico-contenedor' });
    cont.innerHTML = lineas.join('');
    return cont;
  }

  function renderCalculadora() {
    const sec = el('div', { className: 'seccion', attrs: { id: 'notas-calculadora' } });
    sec.appendChild(el('h2', { className: 'seccion-titulo', textContent: 'Calculadora de parciales' }));

    const cursando = P.all().filter(function (m) { return P.getEstado(m.codigo) === 'cursando'; });
    if (cursando.length === 0) {
      sec.appendChild(el('div', { className: 'vacio', textContent: 'No hay materias en estado Cursando.' }));
      return sec;
    }

    const card = el('div', { className: 'tarjeta' });
    const selectMateria = el('select', { className: 'select', id: 'calc-materia', attrs: { 'aria-label': 'Materia para calcular parciales' } });
    cursando.forEach(function (m) {
      const opt = el('option', { value: m.codigo, textContent: m.codigo + ' · ' + m.nombre });
      if (UI.calculadoraCodigo === m.codigo) opt.selected = true;
      selectMateria.appendChild(opt);
    });
    if (!UI.calculadoraCodigo || !cursando.some(function (m) { return m.codigo === UI.calculadoraCodigo; })) {
      UI.calculadoraCodigo = cursando[0].codigo;
      selectMateria.value = UI.calculadoraCodigo;
    }
    card.appendChild(selectMateria);

    const areaCalc = el('div', { attrs: { id: 'calc-area' } });
    card.appendChild(areaCalc);

    selectMateria.addEventListener('change', function () {
      UI.calculadoraCodigo = selectMateria.value;
      pintarCalculadora(areaCalc);
    });

    sec.appendChild(card);
    pintarCalculadora(areaCalc);
    return sec;
  }

  function pintarCalculadora(area) {
    if (!area) return;
    const codigo = UI.calculadoraCodigo;
    if (!codigo) { area.innerHTML = '<p class="texto-tenue">Selecciona una materia.</p>'; return; }
    let componentes = P.getParciales(codigo).slice();
    if (componentes.length === 0) {
      componentes = [
        { nombre: '1er Parcial', peso: 25, nota: null },
        { nombre: '2do Parcial', peso: 25, nota: null },
        { nombre: 'Prácticas/Lab', peso: 20, nota: null },
        { nombre: 'Examen Final', peso: 30, nota: null }
      ];
    }

    function redibujar() {
      area.innerHTML = '';
      const cont = el('div', { className: 'calculadora-componentes' });
      componentes.forEach(function (c, i) {
        const fila = el('div', { className: 'componente' });
        const nombre = el('input', { className: 'campo', type: 'text', value: c.nombre, attrs: { 'aria-label': 'Nombre componente ' + (i + 1) } });
        const peso = el('input', { className: 'campo componente-peso', type: 'number', min: 0, max: 100, step: 0.1, value: c.peso, attrs: { 'aria-label': 'Peso componente ' + (i + 1) } });
        const nota = el('input', { className: 'campo', type: 'number', min: 0, max: 100, step: 0.01, placeholder: 'Nota', attrs: { 'aria-label': 'Nota componente ' + (i + 1) } });
        if (typeof c.nota === 'number') nota.value = c.nota;
        const btn = el('button', { className: 'componente-eliminar', type: 'button', attrs: { 'aria-label': 'Eliminar componente' } });
        btn.innerHTML = UI.icono('borrar');

        nombre.addEventListener('input', function () { componentes[i].nombre = nombre.value; });
        peso.addEventListener('change', function () {
          let v = parseFloat(peso.value);
          if (isNaN(v) || v < 0) v = 0;
          if (v > 100) v = 100;
          componentes[i].peso = v;
          redibujar();
        });
        nota.addEventListener('change', function () {
          if (nota.value.trim() === '') { componentes[i].nota = null; }
          else {
            let v = parseFloat(nota.value);
            if (isNaN(v) || v < 0 || v > 100) { UI.toast('Nota inválida'); nota.value = ''; componentes[i].nota = null; }
            else componentes[i].nota = v;
          }
          redibujar();
        });
        btn.addEventListener('click', function () {
          componentes.splice(i, 1);
          redibujar();
        });

        fila.appendChild(nombre);
        fila.appendChild(peso);
        fila.appendChild(nota);
        fila.appendChild(btn);
        cont.appendChild(fila);
      });
      area.appendChild(cont);

      const btnAgregar = el('button', { className: 'btn btn-sm btn-fantasma', type: 'button', textContent: '+ Agregar componente' });
      btnAgregar.addEventListener('click', function () {
        componentes.push({ nombre: 'Nuevo componente', peso: 0, nota: null });
        redibujar();
      });
      area.appendChild(btnAgregar);

      const calculo = App.Notas.calcularParciales(componentes);
      if (Math.abs(calculo.pesoTotal - 100) > 0.01) {
        const alerta = el('div', { className: 'pesos-alerta' });
        alerta.appendChild(el('span', { textContent: 'Los pesos suman ' + calculo.pesoTotal.toFixed(1) + ' %. Deberían sumar 100 %.' }));
        const btnNorm = el('button', { className: 'btn btn-sm', type: 'button', textContent: 'Normalizar' });
        btnNorm.addEventListener('click', function () {
          const total = componentes.reduce(function (s, c) { return s + c.peso; }, 0);
          if (total === 0) { UI.toast('No se puede normalizar: todos los pesos son 0'); return; }
          componentes.forEach(function (c) { c.peso = Math.round((c.peso / total) * 1000) / 10; });
          redibujar();
        });
        alerta.appendChild(btnNorm);
        area.appendChild(alerta);
      }

      const info = el('div', { className: 'tarjeta', style: { marginTop: '12px' } });
      info.innerHTML =
        '<p><strong>Acumulado:</strong> ' + calculo.acumulado.toFixed(2) + '</p>' +
        '<p><strong>Peso restante:</strong> ' + calculo.pesoRestante.toFixed(1) + ' %</p>';
      area.appendChild(info);

      const metas = el('div', { className: 'calculadora-metas' });
      [70, App.Store.estado.config.metaNota, UI.calculadoraMetaLibre].forEach(function (meta) {
        if (typeof meta !== 'number' || isNaN(meta)) return;
        const res = App.Notas.necesarioParaMeta(meta, calculo);
        const caja = el('div', { className: 'meta-resultado' + (res.asegurada ? ' asegurada' : (res.inalcanzable ? ' inalcanzable' : '')) });
        let txt = 'Meta ' + meta + ': ';
        if (res.asegurada) txt += 'Meta asegurada.';
        else if (res.inalcanzable) txt += 'No alcanzable. Máximo posible: ' + res.maximoPosible.toFixed(1) + '.';
        else {
          const compsSinNota = componentes.filter(function (c) { return c.nota === null; });
          if (compsSinNota.length === 1) {
            txt += 'Necesitas ' + res.necesario.toFixed(2) + ' en "' + compsSinNota[0].nombre + '".';
          } else {
            txt += 'Necesitas promedio ' + res.necesario.toFixed(2) + ' en lo restante (' + calculo.pesoRestante.toFixed(1) + ' %).';
          }
        }
        caja.textContent = txt;
        metas.appendChild(caja);
      });

      const metaLibreInput = el('input', { className: 'campo', type: 'number', min: 0, max: 100, step: 1, value: UI.calculadoraMetaLibre, attrs: { 'aria-label': 'Meta libre' } });
      metaLibreInput.addEventListener('change', function () {
        let v = parseFloat(metaLibreInput.value);
        if (isNaN(v) || v < 0 || v > 100) { UI.toast('Meta inválida'); return; }
        UI.calculadoraMetaLibre = v;
        redibujar();
      });
      const filaMeta = el('div', { className: 'campo-fila', style: { marginTop: '8px' } });
      filaMeta.appendChild(el('label', { textContent: 'Meta libre:', style: { flex: '0 0 auto' } }));
      filaMeta.appendChild(metaLibreInput);
      metas.appendChild(filaMeta);
      area.appendChild(metas);

      if (calculo.todosConNota && componentes.length > 0) {
        const btnAplicar = el('button', { className: 'btn btn-primario btn-bloque', type: 'button', style: { marginTop: '12px' },
          textContent: 'Aplicar como nota final' + (App.Store.estado.config.redondearNotaFinal ? ' (redondeada)' : '') });
        btnAplicar.addEventListener('click', function () {
          const antes = App.Store.estado.materias[codigo] ? U.clone(App.Store.estado.materias[codigo]) : null;
          P.setParciales(codigo, componentes);
          const res = App.Notas.aplicarNotaFinal(codigo, App.Store.estado.config.redondearNotaFinal);
          if (!res.ok) { UI.toast(res.error || 'No se pudo aplicar'); return; }
          UI.toast('Nota final aplicada: ' + res.nota.toFixed(2), {
            accion: 'Deshacer',
            onAccion: function () { P.restaurarRegistro(codigo, antes); UI.renderNotas(); }
          });
          setTimeout(function () { UI.renderNotas(); }, 150);
        });
        area.appendChild(btnAplicar);
      }

      P.setParciales(codigo, componentes);
    }

    redibujar();
  }

  UI.refrescarNotas = function () {
    if (document.getElementById('vista-notas') && !document.getElementById('vista-notas').hidden) {
      UI.renderNotas();
    }
  };
})();
/* ---------- UI · Horario ---------- */
(function () {
  'use strict';
  const App = window.App;
  const U = App.Util;
  const P = App.Pensum;
  const UI = App.UI;
  const el = UI.el;

  UI.renderHorario = function () {
    const cont = document.getElementById('vista-horario');
    if (!cont) return;
    cont.innerHTML = '';

    const ctrl = el('div', { className: 'control-segmentado', attrs: { role: 'tablist', 'aria-label': 'Vistas de horario' } });
    [['semana', 'Semana'], ['bloqueos', 'Bloqueos'], ['agenda', 'Agenda']].forEach(function (par) {
      const btn = el('button', {
        type: 'button', textContent: par[1], dataset: { tabHorario: par[0] },
        attrs: { role: 'tab', 'aria-selected': UI.tabHorario === par[0] ? 'true' : 'false' }
      });
      ctrl.appendChild(btn);
    });
    cont.appendChild(ctrl);

    const area = el('div', { attrs: { id: 'horario-area' } });
    cont.appendChild(area);

    ctrl.addEventListener('click', function (ev) {
      const btn = ev.target.closest('[data-tab-horario]');
      if (!btn) return;
      UI.tabHorario = btn.dataset.tabHorario;
      ctrl.querySelectorAll('button').forEach(function (b) {
        b.setAttribute('aria-selected', b.dataset.tabHorario === UI.tabHorario ? 'true' : 'false');
      });
      pintarHorario(area);
    });

    pintarHorario(area);
  };

  function pintarHorario(area) {
    if (!area) return;
    area.innerHTML = '';
    if (UI.tabHorario === 'semana') area.appendChild(renderSemana());
    else if (UI.tabHorario === 'bloqueos') area.appendChild(renderBloqueos());
    else area.appendChild(renderAgenda());
  }

  function renderSemana() {
    const wrap = el('div');
    const choques = App.Horario.detectarChoques();

    if (choques.length > 0) {
      const panel = el('div', { className: 'choques-panel' });
      panel.appendChild(el('h3', { textContent: '⚠️ Choques detectados (' + choques.length + ')' }));
      const ul = el('ul');
      choques.forEach(function (ch) { ul.appendChild(el('li', { textContent: ch.texto })); });
      panel.appendChild(ul);
      wrap.appendChild(panel);
    }

    const activas = App.Horario.todasLasFranjasActivas();
    const bloqueos = App.Store.estado.bloqueos || [];

    const desktop = el('div', { className: 'horario-semana' });
    const grid = el('div', { className: 'horario-grid' });
    grid.appendChild(el('div', { className: 'hora-celda', textContent: '' }));
    U.nombresDias.forEach(function (d) {
      grid.appendChild(el('div', { className: 'dia-celda', textContent: d }));
    });

    const inicio = 7 * 60, fin = 22 * 60;
    for (let min = inicio; min < fin; min += 30) {
      grid.appendChild(el('div', { className: 'hora-celda', textContent: U.formatearHora12(U.horaDeMinutos(min)) }));
      for (let dia = 1; dia <= 6; dia++) {
        const celda = el('div', { className: 'dia-celda', style: { minHeight: '28px', padding: '2px', fontSize: '0.75rem' } });
        activas.forEach(function (fr) {
          if (fr.dia !== dia) return;
          const mi = U.minutosDeHora(fr.inicio);
          const mf = U.minutosDeHora(fr.fin);
          if (min >= mi && min < mf) {
            const esInicio = min === mi;
            const chip = el('div', {
              style: {
                background: App.Horario.colorParaCodigo(fr.codigo),
                color: '#fff',
                borderRadius: '4px',
                padding: '2px 4px',
                marginBottom: '2px',
                opacity: fr.tipo === 'preseleccionada' ? '0.75' : '1'
              },
              textContent: esInicio ? (fr.codigo + (fr.aula ? ' · ' + fr.aula : '')) : '│'
            });
            celda.appendChild(chip);
          }
        });
        bloqueos.forEach(function (b) {
          if (!b.dias.includes(dia)) return;
          const mi = U.minutosDeHora(b.inicio);
          const mf = U.minutosDeHora(b.fin);
          if (min >= mi && min < mf) {
            const chip = el('div', {
              style: {
                background: 'rgba(220, 38, 38, 0.15)',
                borderLeft: '3px solid var(--danger, #dc2626)',
                padding: '2px 4px',
                borderRadius: '3px'
              },
              textContent: min === mi ? b.titulo : '·'
            });
            celda.appendChild(chip);
          }
        });
        grid.appendChild(celda);
      }
    }
    desktop.appendChild(grid);
    wrap.appendChild(desktop);

    const movil = el('div', { className: 'horario-movil' });
    const diasBar = el('div', { className: 'fila', style: { gap: '6px', marginBottom: '10px', flexWrap: 'wrap' } });
    U.nombresDiasCortos.forEach(function (dc, idx) {
      const diaNum = idx + 1;
      const b = el('button', {
        className: 'chip' + (UI.diaSeleccionado === diaNum ? ' activo' : ''),
        type: 'button',
        textContent: dc + ' · ' + U.nombresDias[idx]
      });
      b.addEventListener('click', function () {
        UI.diaSeleccionado = diaNum;
        UI.renderHorario();
      });
      diasBar.appendChild(b);
    });
    movil.appendChild(diasBar);

    const eventosDia = [];
    activas.forEach(function (fr) {
      if (fr.dia === UI.diaSeleccionado) {
        eventosDia.push({
          inicio: fr.inicio,
          fin: fr.fin,
          titulo: fr.codigo + ' (' + (fr.tipo === 'preseleccionada' ? 'Preselección' : 'Cursando') + ')',
          detalle: [fr.modalidad, fr.aula].filter(Boolean).join(' · '),
          esBloqueo: false
        });
      }
    });
    bloqueos.forEach(function (b) {
      if (b.dias.includes(UI.diaSeleccionado)) {
        eventosDia.push({
          inicio: b.inicio,
          fin: b.fin,
          titulo: 'Bloqueo: ' + b.titulo,
          detalle: 'Horario ocupado',
          esBloqueo: true
        });
      }
    });
    eventosDia.sort(function (a, b) { return a.inicio.localeCompare(b.inicio); });

    if (eventosDia.length === 0) {
      movil.appendChild(el('div', { className: 'vacio', textContent: 'Sin clases ni bloqueos el ' + U.nombresDias[UI.diaSeleccionado - 1] + '.' }));
    } else {
      eventosDia.forEach(function (ev) {
        const card = el('div', {
          className: 'tarjeta',
          style: {
            marginBottom: '8px',
            borderLeft: ev.esBloqueo ? '4px solid var(--danger, #dc2626)' : '4px solid var(--primary, #2563eb)'
          }
        });
        card.appendChild(el('div', { className: 'negrita', textContent: U.formatearHora12(ev.inicio) + ' – ' + U.formatearHora12(ev.fin) + ' · ' + ev.titulo }));
        if (ev.detalle) card.appendChild(el('div', { className: 'texto-tenue texto-pequeno', textContent: ev.detalle }));
        movil.appendChild(card);
      });
    }
    wrap.appendChild(movil);

    const secMaterias = el('div', { className: 'seccion', style: { marginTop: '16px' } });
    secMaterias.appendChild(el('h3', { className: 'seccion-titulo', textContent: 'Materias cursando / preseleccionadas' }));
    const codigosActivos = Array.from(new Set(
      P.all().filter(function (m) { return P.getEstado(m.codigo) === 'cursando'; }).map(function (m) { return m.codigo; })
        .concat(P.getPreseleccion())
    ));
    if (codigosActivos.length === 0) {
      secMaterias.appendChild(el('div', { className: 'vacio', textContent: 'Marca materias como Cursando o Preseleccionadas para asignarles horario.' }));
    } else {
      codigosActivos.forEach(function (cod) {
        const m = P.byCode(cod);
        if (!m) return;
        const franjas = P.getHorario(cod);
        const sec = P.getSeccion(cod);
        const card = el('div', { className: 'tarjeta', style: { marginBottom: '8px' } });
        const top = el('div', { className: 'fila', style: { justifyContent: 'space-between', alignItems: 'center' } });
        const info = el('div');
        info.innerHTML = '<strong class="texto-mono">' + U.escaparHTML(cod) + '</strong> · ' + U.escaparHTML(m.nombre) +
          (sec ? ' <span class="insignia insignia-tipo">Sec. ' + U.escaparHTML(sec) + '</span>' : '');
        top.appendChild(info);
        const btnEdit = el('button', {
          className: 'btn btn-sm btn-fantasma',
          type: 'button',
          textContent: 'Editar horario',
          onClick: function () { UI.abrirEditorHorario(cod); }
        });
        top.appendChild(btnEdit);
        card.appendChild(top);
        if (franjas.length === 0) {
          card.appendChild(el('div', { className: 'texto-tenue texto-pequeno', textContent: 'Sin horario asignado.' }));
        } else {
          const resumen = franjas.map(function (f) {
            return U.nombresDias[f.dia - 1] + ' ' + U.formatearHora12(f.inicio) + '–' + U.formatearHora12(f.fin) +
              (f.aula ? ' (' + f.aula + ')' : '');
          }).join(' · ');
          card.appendChild(el('div', { className: 'texto-tenue texto-pequeno', style: { marginTop: '4px' }, textContent: resumen }));
        }
        secMaterias.appendChild(card);
      });
    }
    wrap.appendChild(secMaterias);
    return wrap;
  }

  UI.abrirEditorHorario = function (codigo) {
    const m = P.byCode(codigo);
    if (!m) return;
    let franjas = U.clone(P.getHorario(codigo));
    let seccion = P.getSeccion(codigo);

    const cont = el('div');
    const secInput = el('input', {
      className: 'campo',
      type: 'text',
      value: seccion,
      placeholder: 'Ej. 01, W02',
      attrs: { 'aria-label': 'Sección de ' + codigo }
    });
    cont.appendChild(el('label', { className: 'negrita', textContent: 'Sección' }));
    cont.appendChild(secInput);
    cont.appendChild(el('div', { className: 'separador' }));

    const listaFranjas = el('div');
    cont.appendChild(el('p', { className: 'negrita', textContent: 'Franjas horarias' }));
    cont.appendChild(listaFranjas);

    function pintarLista() {
      listaFranjas.innerHTML = '';
      if (franjas.length === 0) {
        listaFranjas.appendChild(el('p', { className: 'texto-tenue texto-pequeno', textContent: 'Sin franjas agregadas.' }));
      }
      franjas.forEach(function (f, idx) {
        const row = el('div', { className: 'tarjeta', style: { marginBottom: '8px', padding: '8px' } });
        const fila1 = el('div', { className: 'fila', style: { gap: '6px', marginBottom: '6px' } });

        const selDia = el('select', { className: 'select' });
        U.nombresDias.forEach(function (d, i) {
          const opt = el('option', { value: String(i + 1), textContent: d });
          if (f.dia === i + 1) opt.selected = true;
          selDia.appendChild(opt);
        });
        selDia.addEventListener('change', function () { franjas[idx].dia = parseInt(selDia.value, 10); pintarLista(); });

        const inpIni = el('input', { className: 'campo', type: 'time', value: f.inicio, min: '07:00', max: '22:00' });
        inpIni.addEventListener('change', function () { franjas[idx].inicio = inpIni.value; pintarLista(); });

        const inpFin = el('input', { className: 'campo', type: 'time', value: f.fin, min: '07:00', max: '22:00' });
        inpFin.addEventListener('change', function () { franjas[idx].fin = inpFin.value; pintarLista(); });

        fila1.appendChild(selDia);
        fila1.appendChild(inpIni);
        fila1.appendChild(inpFin);
        row.appendChild(fila1);

        const fila2 = el('div', { className: 'fila', style: { gap: '6px' } });
        const inpAula = el('input', { className: 'campo', type: 'text', value: f.aula || '', placeholder: 'Aula / Enlace' });
        inpAula.addEventListener('input', function () { franjas[idx].aula = inpAula.value; });

        const selMod = el('select', { className: 'select' });
        ['Presencial', 'Virtual', 'Híbrida'].forEach(function (mod) {
          const opt = el('option', { value: mod, textContent: mod });
          if ((f.modalidad || 'Presencial') === mod) opt.selected = true;
          selMod.appendChild(opt);
        });
        selMod.addEventListener('change', function () { franjas[idx].modalidad = selMod.value; });

        const btnDel = el('button', {
          className: 'btn btn-sm btn-fantasma',
          type: 'button',
          textContent: 'Quitar',
          onClick: function () { franjas.splice(idx, 1); pintarLista(); }
        });

        fila2.appendChild(inpAula);
        fila2.appendChild(selMod);
        fila2.appendChild(btnDel);
        row.appendChild(fila2);

        const val = App.Horario.validarFranja(f);
        if (!val.ok) {
          row.appendChild(el('div', { className: 'texto-pequeno', style: { color: 'var(--danger, #dc2626)', marginTop: '4px' }, textContent: val.error }));
        } else {
          const choques = App.Horario.previewFranjaChoque(f).filter(function (c) { return c.codigo !== codigo; });
          if (choques.length > 0) {
            row.appendChild(el('div', {
              className: 'texto-pequeno',
              style: { color: 'var(--danger, #dc2626)', marginTop: '4px' },
              textContent: '⚠️ Choca con: ' + choques.map(function (c) { return c.codigo; }).join(', ')
            }));
          }
        }
        listaFranjas.appendChild(row);
      });
    }

    pintarLista();

    const btnAdd = el('button', {
      className: 'btn btn-sm btn-fantasma',
      type: 'button',
      textContent: '+ Agregar franja',
      onClick: function () {
        franjas.push({ dia: 1, inicio: '18:00', fin: '20:00', aula: '', modalidad: 'Presencial' });
        pintarLista();
      }
    });
    cont.appendChild(btnAdd);

    UI.modal({
      titulo: 'Horario · ' + codigo,
      contenido: cont,
      acciones: [
        { texto: 'Cancelar', clase: 'btn-fantasma', onClick: function () {} },
        {
          texto: 'Guardar',
          clase: 'btn-primario',
          onClick: function () {
            for (let i = 0; i < franjas.length; i++) {
              const v = App.Horario.validarFranja(franjas[i]);
              if (!v.ok) {
                UI.toast('Franja ' + (i + 1) + ': ' + v.error);
                return false;
              }
            }
            P.setSeccion(codigo, secInput.value);
            P.setHorario(codigo, franjas);
            UI.toast('Horario guardado para ' + codigo);
            UI.refrescarHorario();
            return true;
          }
        }
      ]
    });
  };

  function renderBloqueos() {
    const wrap = el('div');
    const lista = App.Bloqueos.listar();

    const barra = el('div', { className: 'fila', style: { gap: '8px', marginBottom: '12px', flexWrap: 'wrap' } });
    const btnNuevo = el('button', {
      className: 'btn btn-sm btn-primario',
      type: 'button',
      textContent: '+ Nuevo bloqueo',
      onClick: function () { abrirModalBloqueo(null); }
    });
    const btnLab = el('button', {
      className: 'btn btn-sm btn-fantasma',
      type: 'button',
      textContent: '+ Horario laboral (L–V 8:00 AM–4:00 PM)',
      onClick: function () {
        App.Bloqueos.agregar(App.Bloqueos.plantillaLaboral());
        UI.toast('Horario laboral agregado');
        UI.renderHorario();
      }
    });
    barra.appendChild(btnNuevo);
    barra.appendChild(btnLab);
    wrap.appendChild(barra);

    if (lista.length === 0) {
      wrap.appendChild(el('div', { className: 'vacio', textContent: 'No tienes bloqueos de horario registrados.' }));
      return wrap;
    }

    lista.forEach(function (b) {
      const card = el('div', { className: 'tarjeta', style: { marginBottom: '8px' } });
      const top = el('div', { className: 'fila', style: { justifyContent: 'space-between', alignItems: 'center' } });
      const info = el('div');
      const diasTxt = b.dias.map(function (d) { return U.nombresDiasCortos[d - 1]; }).join(', ');
      info.innerHTML = '<strong>' + U.escaparHTML(b.titulo) + '</strong>' +
        '<div class="texto-tenue texto-pequeno">' + U.escaparHTML(diasTxt) + ' · ' +
        U.formatearHora12(b.inicio) + ' – ' + U.formatearHora12(b.fin) + '</div>';
      top.appendChild(info);

      const acc = el('div', { className: 'fila', style: { gap: '6px' } });
      acc.appendChild(el('button', {
        className: 'btn btn-sm btn-fantasma',
        type: 'button',
        textContent: 'Editar',
        onClick: function () { abrirModalBloqueo(b); }
      }));
      acc.appendChild(el('button', {
        className: 'btn btn-sm btn-fantasma',
        type: 'button',
        textContent: 'Eliminar',
        onClick: function () {
          const elim = App.Bloqueos.eliminar(b.id);
          if (elim) {
            UI.toast('Bloqueo eliminado', {
              accion: 'Deshacer',
              onAccion: function () { App.Bloqueos.restaurar(elim); UI.renderHorario(); }
            });
            UI.renderHorario();
          }
        }
      }));
      top.appendChild(acc);
      card.appendChild(top);
      wrap.appendChild(card);
    });

    return wrap;
  }

  function abrirModalBloqueo(existente) {
    const datos = existente ? U.clone(existente) : { titulo: '', dias: [1, 2, 3, 4, 5], inicio: '08:00', fin: '16:00' };
    const cont = el('div');

    cont.appendChild(el('label', { className: 'negrita', textContent: 'Título' }));
    const inpTit = el('input', { className: 'campo', type: 'text', value: datos.titulo, placeholder: 'Ej. Trabajo, Transporte' });
    cont.appendChild(inpTit);

    cont.appendChild(el('p', { className: 'negrita', style: { marginTop: '10px' }, textContent: 'Días' }));
    const diasWrap = el('div', { className: 'fila', style: { gap: '6px', flexWrap: 'wrap', marginBottom: '10px' } });
    U.nombresDias.forEach(function (nombre, idx) {
      const d = idx + 1;
      const chip = el('button', {
        type: 'button',
        className: 'chip' + (datos.dias.includes(d) ? ' activo' : ''),
        textContent: nombre
      });
      chip.addEventListener('click', function () {
        if (datos.dias.includes(d)) datos.dias = datos.dias.filter(function (x) { return x !== d; });
        else datos.dias.push(d);
        datos.dias.sort();
        chip.classList.toggle('activo', datos.dias.includes(d));
      });
      diasWrap.appendChild(chip);
    });
    cont.appendChild(diasWrap);

    const filaHoras = el('div', { className: 'fila', style: { gap: '8px' } });
    const inpIni = el('input', { className: 'campo', type: 'time', value: datos.inicio, min: '07:00', max: '22:00' });
    const inpFin = el('input', { className: 'campo', type: 'time', value: datos.fin, min: '07:00', max: '22:00' });
    filaHoras.appendChild(inpIni);
    filaHoras.appendChild(inpFin);
    cont.appendChild(filaHoras);

    UI.modal({
      titulo: existente ? 'Editar bloqueo' : 'Nuevo bloqueo',
      contenido: cont,
      acciones: [
        { texto: 'Cancelar', clase: 'btn-fantasma', onClick: function () {} },
        {
          texto: 'Guardar',
          clase: 'btn-primario',
          onClick: function () {
            const titulo = inpTit.value.trim();
            if (!titulo) { UI.toast('Escribe un título'); return false; }
            if (datos.dias.length === 0) { UI.toast('Selecciona al menos un día'); return false; }
            const mi = U.minutosDeHora(inpIni.value);
            const mf = U.minutosDeHora(inpFin.value);
            if (mi === null || mf === null || mf <= mi) { UI.toast('Rango de horas inválido'); return false; }
            const payload = { titulo: titulo, dias: datos.dias, inicio: inpIni.value, fin: inpFin.value };
            if (existente) App.Bloqueos.actualizar(existente.id, payload);
            else App.Bloqueos.agregar(payload);
            UI.toast('Bloqueo guardado');
            UI.renderHorario();
            return true;
          }
        }
      ]
    });
  }

  function renderAgenda() {
    const wrap = el('div');
    const top = el('div', { className: 'fila', style: { justifyContent: 'space-between', marginBottom: '12px', gap: '8px', flexWrap: 'wrap' } });
    const vistas = el('div', { className: 'fila', style: { gap: '6px' } });
    [['lista', 'Lista'], ['mes', 'Mes']].forEach(function (par) {
      const b = el('button', {
        type: 'button',
        className: 'chip' + (UI.vistaAgenda === par[0] ? ' activo' : ''),
        textContent: par[1],
        onClick: function () { UI.vistaAgenda = par[0]; UI.renderHorario(); }
      });
      vistas.appendChild(b);
    });
    top.appendChild(vistas);

    top.appendChild(el('button', {
      type: 'button',
      className: 'btn btn-sm btn-primario',
      textContent: '+ Nuevo evento',
      onClick: function () { abrirModalEvento(null); }
    }));
    wrap.appendChild(top);

    if (UI.vistaAgenda === 'lista') {
      const eventos = App.Agenda.listar();
      if (eventos.length === 0) {
        wrap.appendChild(el('div', { className: 'vacio', textContent: 'No tienes fechas clave registradas en la agenda.' }));
        return wrap;
      }
      eventos.forEach(function (ev) {
        const esRetiro = ev.tipo === 'retiro';
        const card = el('div', {
          className: 'tarjeta',
          style: {
            marginBottom: '8px',
            borderLeft: esRetiro ? '4px solid var(--danger, #dc2626)' : '4px solid var(--primary, #2563eb)'
          }
        });
        const fila = el('div', { className: 'fila', style: { justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' } });
        const info = el('div');
        const badgeTipo = '<span class="insignia ' + (esRetiro ? 'insignia-reprobada' : 'insignia-tipo') + '">' + U.escaparHTML(ev.tipo) + '</span>';
        const badgeRel = '<span class="insignia insignia-info">' + U.escaparHTML(App.Agenda.etiquetaDiasRestantes(ev)) + '</span>';
        info.innerHTML = '<div><strong>' + U.escaparHTML(ev.titulo) + '</strong> ' + badgeTipo + ' ' + badgeRel + '</div>' +
          '<div class="texto-tenue texto-pequeno">' + U.formatearFechaDDMMYYYY(ev.fecha) +
          (ev.hora ? ' · ' + U.formatearHora12(ev.hora) : '') +
          (ev.materia ? ' · ' + U.escaparHTML(ev.materia) : '') + '</div>' +
          (ev.detalle ? '<div class="texto-pequeno" style="margin-top:4px;">' + U.escaparHTML(ev.detalle) + '</div>' : '');
        fila.appendChild(info);

        const acc = el('div', { className: 'fila', style: { gap: '6px' } });
        acc.appendChild(el('button', {
          className: 'btn btn-sm btn-fantasma',
          type: 'button',
          textContent: 'Editar',
          onClick: function () { abrirModalEvento(ev); }
        }));
        acc.appendChild(el('button', {
          className: 'btn btn-sm btn-fantasma',
          type: 'button',
          textContent: 'Eliminar',
          onClick: function () {
            const elim = App.Agenda.eliminar(ev.id);
            if (elim) {
              UI.toast('Evento eliminado', {
                accion: 'Deshacer',
                onAccion: function () { App.Agenda.restaurar(elim); UI.renderHorario(); }
              });
              UI.renderHorario();
            }
          }
        }));
        fila.appendChild(acc);
        card.appendChild(fila);
        wrap.appendChild(card);
      });
    } else {
      wrap.appendChild(renderCalendarioMes());
    }

    return wrap;
  }

  function renderCalendarioMes() {
    const anio = UI.anioMesAgenda.anio;
    const mes = UI.anioMesAgenda.mes;
    const nombresMes = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    const box = el('div', { className: 'tarjeta' });

    const nav = el('div', { className: 'fila', style: { justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' } });
    const btnPrev = el('button', {
      className: 'btn btn-sm btn-fantasma',
      type: 'button',
      textContent: '◀',
      onClick: function () {
        if (UI.anioMesAgenda.mes === 1) { UI.anioMesAgenda.mes = 12; UI.anioMesAgenda.anio--; }
        else UI.anioMesAgenda.mes--;
        UI.renderHorario();
      }
    });
    const btnNext = el('button', {
      className: 'btn btn-sm btn-fantasma',
      type: 'button',
      textContent: '▶',
      onClick: function () {
        if (UI.anioMesAgenda.mes === 12) { UI.anioMesAgenda.mes = 1; UI.anioMesAgenda.anio++; }
        else UI.anioMesAgenda.mes++;
        UI.renderHorario();
      }
    });
    nav.appendChild(btnPrev);
    nav.appendChild(el('strong', { textContent: nombresMes[mes - 1] + ' ' + anio }));
    nav.appendChild(btnNext);
    box.appendChild(nav);

    const eventosMes = App.Agenda.porMes(anio, mes);
    const grid = el('div', {
      style: { display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', textAlign: 'center' }
    });
    ['L', 'M', 'X', 'J', 'V', 'S', 'D'].forEach(function (d) {
      grid.appendChild(el('div', { className: 'texto-tenue texto-pequeno negrita', textContent: d }));
    });

    const primerDia = new Date(anio, mes - 1, 1).getDay();
    const offsetLunes = (primerDia + 6) % 7;
    const diasEnMes = new Date(anio, mes, 0).getDate();
    const detalleDia = el('div', { style: { marginTop: '12px' } });

    for (let i = 0; i < offsetLunes; i++) {
      grid.appendChild(el('div'));
    }
    for (let d = 1; d <= diasEnMes; d++) {
      const iso = anio + '-' + String(mes).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      const evs = eventosMes.filter(function (e) { return e.fecha === iso; });
      const celda = el('button', {
        type: 'button',
        className: 'btn btn-sm ' + (evs.length > 0 ? 'btn-primario' : 'btn-fantasma'),
        style: { padding: '6px 2px', minWidth: '0' },
        textContent: evs.length > 0 ? (d + ' (' + evs.length + ')') : String(d),
        onClick: function () {
          detalleDia.innerHTML = '';
          detalleDia.appendChild(el('p', { className: 'negrita', textContent: U.formatearFechaDDMMYYYY(iso) }));
          if (evs.length === 0) {
            detalleDia.appendChild(el('p', { className: 'texto-tenue texto-pequeno', textContent: 'Sin eventos este día.' }));
          } else {
            evs.forEach(function (ev) {
              detalleDia.appendChild(el('div', {
                className: 'texto-pequeno',
                style: { marginTop: '4px' },
                textContent: '• [' + ev.tipo.toUpperCase() + '] ' + ev.titulo + (ev.materia ? ' (' + ev.materia + ')' : '')
              }));
            });
          }
        }
      });
      grid.appendChild(celda);
    }
    box.appendChild(grid);
    box.appendChild(detalleDia);
    return box;
  }

  function abrirModalEvento(existente) {
    const datos = existente ? U.clone(existente) : {
      titulo: '',
      tipo: 'parcial',
      materia: null,
      fecha: U.formatearFechaISO(new Date()),
      hora: '',
      detalle: ''
    };
    const cont = el('div');

    cont.appendChild(el('label', { className: 'negrita', textContent: 'Título' }));
    const inpTit = el('input', { className: 'campo', type: 'text', value: datos.titulo, placeholder: 'Ej. 1er Parcial Cálculo II' });
    cont.appendChild(inpTit);

    cont.appendChild(el('label', { className: 'negrita', style: { display: 'block', marginTop: '8px' }, textContent: 'Tipo' }));
    const selTipo = el('select', { className: 'select' });
    [['parcial', 'Parcial'], ['entrega', 'Entrega'], ['laboratorio', 'Laboratorio'], ['retiro', 'Fecha límite de retiro'], ['otro', 'Otro']].forEach(function (par) {
      const opt = el('option', { value: par[0], textContent: par[1] });
      if (datos.tipo === par[0]) opt.selected = true;
      selTipo.appendChild(opt);
    });
    cont.appendChild(selTipo);

    cont.appendChild(el('label', { className: 'negrita', style: { display: 'block', marginTop: '8px' }, textContent: 'Materia (opcional)' }));
    const selMat = el('select', { className: 'select' });
    selMat.appendChild(el('option', { value: '', textContent: '— Ninguna —' }));
    P.all().forEach(function (m) {
      const opt = el('option', { value: m.codigo, textContent: m.codigo + ' · ' + m.nombre });
      if (datos.materia === m.codigo) opt.selected = true;
      selMat.appendChild(opt);
    });
    cont.appendChild(selMat);

    const filaFH = el('div', { className: 'fila', style: { gap: '8px', marginTop: '8px' } });
    const inpFecha = el('input', { className: 'campo', type: 'date', value: datos.fecha });
    const inpHora = el('input', { className: 'campo', type: 'time', value: datos.hora || '' });
    filaFH.appendChild(inpFecha);
    filaFH.appendChild(inpHora);
    cont.appendChild(filaFH);

    cont.appendChild(el('label', { className: 'negrita', style: { display: 'block', marginTop: '8px' }, textContent: 'Detalle (opcional)' }));
    const inpDet = el('input', { className: 'campo', type: 'text', value: datos.detalle || '', placeholder: 'Aula, temas o notas' });
    cont.appendChild(inpDet);

    UI.modal({
      titulo: existente ? 'Editar evento' : 'Nuevo evento',
      contenido: cont,
      acciones: [
        { texto: 'Cancelar', clase: 'btn-fantasma', onClick: function () {} },
        {
          texto: 'Guardar',
          clase: 'btn-primario',
          onClick: function () {
            const titulo = inpTit.value.trim();
            if (!titulo) { UI.toast('Escribe un título'); return false; }
            if (!U.parseFechaLocal(inpFecha.value)) { UI.toast('Fecha inválida'); return false; }
            const payload = {
              titulo: titulo,
              tipo: selTipo.value,
              materia: selMat.value || null,
              fecha: inpFecha.value,
              hora: inpHora.value || null,
              detalle: inpDet.value.trim()
            };
            if (existente) App.Agenda.actualizar(existente.id, payload);
            else App.Agenda.agregar(payload);
            UI.toast('Evento guardado');
            UI.renderHorario();
            return true;
          }
        }
      ]
    });
  }

  UI.refrescarHorario = function () {
    const v = document.getElementById('vista-horario');
    if (v && !v.hidden) UI.renderHorario();
  };
})();

/* ---------- UI · Ajustes ---------- */
(function () {
  'use strict';
  const App = window.App;
  const UI = App.UI;
  const el = UI.el;

  UI.renderAjustes = function () {
    const cont = document.getElementById('vista-ajustes');
    if (!cont) return;
    cont.innerHTML = '';
    const cfg = App.Store.estado.config;

    const secPref = el('div', { className: 'seccion' });
    secPref.appendChild(el('h2', { className: 'seccion-titulo', textContent: 'Preferencias académicas' }));
    const cardPref = el('div', { className: 'tarjeta' });

    cardPref.appendChild(el('label', { className: 'negrita', textContent: 'Tema de interfaz' }));
    const selTema = el('select', { className: 'select' });
    [['auto', 'Automático (según sistema)'], ['claro', 'Claro'], ['oscuro', 'Oscuro']].forEach(function (op) {
      const opt = el('option', { value: op[0], textContent: op[1] });
      if (cfg.tema === op[0]) opt.selected = true;
      selTema.appendChild(opt);
    });
    selTema.addEventListener('change', function () {
      cfg.tema = selTema.value;
      App.Store.guardar();
      UI.aplicarTema();
    });
    cardPref.appendChild(selTema);

    cardPref.appendChild(el('label', { className: 'negrita', style: { display: 'block', marginTop: '10px' }, textContent: 'Período actual (ej. 2027-1)' }));
    const inpPer = el('input', { className: 'campo', type: 'text', value: cfg.periodoActual });
    inpPer.addEventListener('change', function () {
      if (inpPer.value.trim()) {
        cfg.periodoActual = inpPer.value.trim();
        App.Store.guardar();
        UI.toast('Período actualizado');
      }
    });
    cardPref.appendChild(inpPer);

    cardPref.appendChild(el('label', { className: 'negrita', style: { display: 'block', marginTop: '10px' }, textContent: 'Límite de créditos por semestre (12–30)' }));
    const inpLim = el('input', { className: 'campo', type: 'number', min: 12, max: 30, value: cfg.limiteCreditos });
    inpLim.addEventListener('change', function () {
      const v = parseInt(inpLim.value, 10);
      if (!isNaN(v) && v >= 12 && v <= 30) {
        cfg.limiteCreditos = v;
        App.Store.guardar();
        UI.toast('Límite de créditos guardado');
      } else {
        inpLim.value = cfg.limiteCreditos;
        UI.toast('Debe estar entre 12 y 30');
      }
    });
    cardPref.appendChild(inpLim);

    cardPref.appendChild(el('label', { className: 'negrita', style: { display: 'block', marginTop: '10px' }, textContent: 'Meta de nota en calculadora (0–100)' }));
    const inpMeta = el('input', { className: 'campo', type: 'number', min: 0, max: 100, value: cfg.metaNota });
    inpMeta.addEventListener('change', function () {
      const v = parseFloat(inpMeta.value);
      if (!isNaN(v) && v >= 0 && v <= 100) {
        cfg.metaNota = v;
        App.Store.guardar();
        UI.toast('Meta guardada');
      } else {
        inpMeta.value = cfg.metaNota;
      }
    });
    cardPref.appendChild(inpMeta);

    cardPref.appendChild(el('label', { className: 'negrita', style: { display: 'block', marginTop: '10px' }, textContent: 'Créditos totales oficiales (opcional, vacío = suma real del pensum)' }));
    const inpCredOf = el('input', {
      className: 'campo',
      type: 'number',
      min: 1,
      placeholder: '238',
      value: cfg.creditosTotalesOficiales !== null ? cfg.creditosTotalesOficiales : ''
    });
    inpCredOf.addEventListener('change', function () {
      const raw = inpCredOf.value.trim();
      if (raw === '') {
        cfg.creditosTotalesOficiales = null;
      } else {
        const v = parseInt(raw, 10);
        if (!isNaN(v) && v > 0) cfg.creditosTotalesOficiales = v;
      }
      App.Store.guardar();
      UI.toast('Total de créditos actualizado');
    });
    cardPref.appendChild(inpCredOf);

    const filaRed = el('label', { className: 'fila', style: { gap: '8px', marginTop: '12px', cursor: 'pointer' } });
    const chkRed = el('input', { type: 'checkbox' });
    chkRed.checked = !!cfg.redondearNotaFinal;
    chkRed.addEventListener('change', function () {
      cfg.redondearNotaFinal = chkRed.checked;
      App.Store.guardar();
    });
    filaRed.appendChild(chkRed);
    filaRed.appendChild(el('span', { textContent: 'Redondear nota final de parciales (mitad hacia arriba)' }));
    cardPref.appendChild(filaRed);

    secPref.appendChild(cardPref);
    cont.appendChild(secPref);

    const secResp = el('div', { className: 'seccion' });
    secResp.appendChild(el('h2', { className: 'seccion-titulo', textContent: 'Respaldo y sincronización (Web ↔ APK)' }));
    const cardResp = el('div', { className: 'tarjeta' });
    cardResp.appendChild(el('p', {
      className: 'texto-tenue texto-pequeno',
      textContent: 'La versión web y el APK guardan sus datos por separado. Exporta en JSON para mover tu progreso entre dispositivos.'
    }));

    const filaExp = el('div', { className: 'fila', style: { gap: '8px', marginTop: '10px', flexWrap: 'wrap' } });
    filaExp.appendChild(el('button', {
      className: 'btn btn-sm btn-primario',
      type: 'button',
      textContent: 'Exportar JSON',
      onClick: async function () {
        const res = await App.Respaldo.exportar();
        UI.toast(res.ok ? 'Respaldo exportado' : 'No se pudo exportar');
      }
    }));
    filaExp.appendChild(el('button', {
      className: 'btn btn-sm btn-fantasma',
      type: 'button',
      textContent: 'Copiar JSON',
      onClick: async function () {
        const res = await App.Respaldo.copiarAlPortapapeles();
        UI.toast(res.ok ? 'JSON copiado al portapapeles' : 'No se pudo copiar');
      }
    }));
    filaExp.appendChild(el('button', {
      className: 'btn btn-sm btn-fantasma',
      type: 'button',
      textContent: 'Importar JSON',
      onClick: function () { abrirModalImportar(); }
    }));
    if (App.Store.leerSnapshot()) {
      filaExp.appendChild(el('button', {
        className: 'btn btn-sm btn-fantasma',
        type: 'button',
        textContent: 'Deshacer última importación',
        onClick: function () {
          if (App.Store.restaurarSnapshot()) {
            UI.toast('Se restauró el estado previo a la importación');
            UI.renderAjustes();
          }
        }
      }));
    }
    cardResp.appendChild(filaExp);
    secResp.appendChild(cardResp);
    cont.appendChild(secResp);

    const secDiag = el('div', { className: 'seccion' });
    secDiag.appendChild(el('h2', { className: 'seccion-titulo', textContent: 'Diagnóstico y datos' }));
    const cardDiag = el('div', { className: 'tarjeta' });

    const outDiag = el('div', { style: { marginTop: '10px' } });
    const filaDiag = el('div', { className: 'fila', style: { gap: '8px', flexWrap: 'wrap' } });
    filaDiag.appendChild(el('button', {
      className: 'btn btn-sm btn-fantasma',
      type: 'button',
      textContent: 'Diagnóstico de datos y motor',
      onClick: function () {
        const res = App.Pruebas.ejecutar();
        outDiag.innerHTML = '';
        res.resultados.forEach(function (r) {
          outDiag.appendChild(el('div', {
            className: 'texto-pequeno',
            style: { color: r.ok ? 'var(--success, #16a34a)' : 'var(--danger, #dc2626)' },
            textContent: (r.ok ? '✓ APROBÓ · ' : '✗ FALLÓ · ') + r.nombre + (r.error ? ' (' + r.error + ')' : '')
          }));
        });
      }
    }));
    filaDiag.appendChild(el('button', {
      className: 'btn btn-sm btn-fantasma',
      type: 'button',
      style: { color: 'var(--danger, #dc2626)' },
      textContent: 'Borrar todos los datos',
      onClick: function () {
        UI.confirmar(
          'Borrar todos los datos',
          'Esta acción eliminará todas tus notas, estados, horarios y eventos guardados en este dispositivo. ¿Continuar?',
          'Sí, borrar todo',
          'Cancelar'
        ).then(function (ok) {
          if (!ok) return;
          App.Store.borrarTodo();
          UI.aplicarTema();
          UI.toast('Todos los datos fueron borrados');
          UI.renderAjustes();
        });
      }
    }));
    cardDiag.appendChild(filaDiag);
    cardDiag.appendChild(outDiag);
    secDiag.appendChild(cardDiag);
    cont.appendChild(secDiag);
  };

  function abrirModalImportar() {
    const cont = el('div');
    cont.appendChild(el('p', { className: 'texto-tenue texto-pequeno', textContent: 'Selecciona un archivo .json o pega el contenido abajo:' }));
    const inpFile = el('input', { type: 'file', accept: '.json,application/json', style: { margin: '8px 0' } });
    const ta = el('textarea', { className: 'campo', rows: 6, placeholder: '{"app":"pensum-inteligente", ...}' });
    const resumenBox = el('div', { className: 'texto-tenue texto-pequeno', style: { marginTop: '6px' } });

    function actualizarPreview() {
      if (!ta.value.trim()) { resumenBox.textContent = ''; return; }
      const prep = App.Respaldo.prepararImportacion(ta.value);
      if (!prep.ok) {
        resumenBox.textContent = '⚠️ ' + prep.error;
        return;
      }
      const r = App.Respaldo.resumenImportacion(prep.estado);
      resumenBox.textContent = 'Contenido válido: ' + r.materias + ' materia(s), ' +
        r.eventos + ' evento(s), ' + r.bloqueos + ' bloqueo(s), ' + r.preseleccion + ' preseleccionada(s).';
    }

    inpFile.addEventListener('change', function () {
      const file = inpFile.files && inpFile.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () { ta.value = String(reader.result || ''); actualizarPreview(); };
      reader.readAsText(file);
    });
    ta.addEventListener('input', actualizarPreview);

    cont.appendChild(inpFile);
    cont.appendChild(ta);
    cont.appendChild(resumenBox);

    UI.modal({
      titulo: 'Importar respaldo JSON',
      contenido: cont,
      acciones: [
        { texto: 'Cancelar', clase: 'btn-fantasma', onClick: function () {} },
        {
          texto: 'Combinar',
          clase: 'btn-fantasma',
          onClick: function () {
            const prep = App.Respaldo.prepararImportacion(ta.value);
            if (!prep.ok) { UI.toast(prep.error); return false; }
            App.Respaldo.aplicarImportacion(prep.estado, 'combinar');
            UI.toast('Respaldo combinado correctamente');
            UI.renderAjustes();
            return true;
          }
        },
        {
          texto: 'Reemplazar todo',
          clase: 'btn-primario',
          onClick: function () {
            const prep = App.Respaldo.prepararImportacion(ta.value);
            if (!prep.ok) { UI.toast(prep.error); return false; }
            App.Respaldo.aplicarImportacion(prep.estado, 'reemplazar');
            UI.toast('Respaldo importado');
            UI.aplicarTema();
            UI.renderAjustes();
            return true;
          }
        }
      ]
    });
  }
})();

/* ---------- Router ---------- */
(function () {
  'use strict';
  const App = window.App;
  const UI = App.UI;
  const R = App.Router = {};

  const VISTAS = ['pensum', 'proximo', 'notas', 'horario', 'ajustes'];
  R.vistaActual = 'pensum';

  R.irA = function (vista) {
    if (!VISTAS.includes(vista)) vista = 'pensum';
    R.vistaActual = vista;

    VISTAS.forEach(function (v) {
      const sec = document.getElementById('vista-' + v);
      if (sec) sec.hidden = (v !== vista);
    });

    document.querySelectorAll('[data-vista], [data-tab]').forEach(function (btn) {
      const destino = btn.dataset.vista || btn.dataset.tab;
      const activo = destino === vista;
      btn.classList.toggle('activo', activo);
      btn.setAttribute('aria-selected', activo ? 'true' : 'false');
    });

    if (vista === 'pensum') UI.renderPensum();
    else if (vista === 'proximo') UI.renderProximo();
    else if (vista === 'notas') UI.renderNotas();
    else if (vista === 'horario') UI.renderHorario();
    else if (vista === 'ajustes') UI.renderAjustes();
  };

  R.init = function () {
    document.addEventListener('click', function (ev) {
      const navBtn = ev.target.closest('[data-vista], [data-tab]');
      if (navBtn) {
        ev.preventDefault();
        R.irA(navBtn.dataset.vista || navBtn.dataset.tab);
        return;
      }
      const temaBtn = ev.target.closest('#btn-tema, [data-accion="tema"]');
      if (temaBtn) {
        ev.preventDefault();
        UI.cicloTema();
      }
    });

    const hash = (window.location.hash || '').replace('#', '');
    R.irA(VISTAS.includes(hash) ? hash : 'pensum');
  };
})();

/* ---------- Pruebas ---------- */
(function () {
  'use strict';
  const App = window.App;
  const Pr = App.Pruebas = {};

  Pr.ejecutar = function () {
    const resultados = [];
    function probar(nombre, fn) {
      try {
        fn();
        resultados.push({ nombre: nombre, ok: true });
      } catch (e) {
        resultados.push({ nombre: nombre, ok: false, error: e.message || String(e) });
      }
    }
    function assert(cond, msg) { if (!cond) throw new Error(msg || 'Fallo de aserción'); }

    probar('T1: Pensum tiene 70 materias únicas', function () {
      const lista = App.Pensum.all();
      assert(lista.length === 70, 'Se esperaban 70, hay ' + lista.length);
      const cods = new Set(lista.map(function (m) { return m.codigo; }));
      assert(cods.size === 70, 'Códigos duplicados');
    });

    probar('T2: Prerrequisitos referencian códigos válidos', function () {
      const cods = new Set(App.Pensum.all().map(function (m) { return m.codigo; }));
      App.Pensum.all().forEach(function (m) {
        m.prereq.forEach(function (p) {
          assert(p === 'ALL_APPROVED' || cods.has(p), 'Prereq inválido ' + p + ' en ' + m.codigo);
        });
      });
    });

    probar('T3: Estado inicial habilita materias sin prerrequisitos', function () {
      const sim = App.Store.getDefault();
      assert(App.Motor.habilitada('MAT-0140', sim), 'MAT-0140 debe estar habilitada');
      assert(!App.Motor.habilitada('MAT-2300', sim), 'MAT-2300 no debe estar habilitada sin MAT-0140');
    });

    probar('T4: Aprobar MAT-0140 habilita MAT-2300 y MAT-2510 (correquisito)', function () {
      const sim = App.Store.getDefault();
      sim.materias['MAT-0140'] = { estado: 'aprobada', nota: 85, periodo: '2026-1', seccion: '', horario: [], parciales: { componentes: [] }, historial: [] };
      assert(App.Motor.habilitada('MAT-2300', sim), 'MAT-2300 debe habilitarse');
      assert(App.Motor.habilitada('MAT-2510', sim), 'MAT-2510 debe habilitarse por correquisito');
    });

    probar('T5: CIV-7000 requiere las otras 69 aprobadas', function () {
      const sim = App.Store.getDefault();
      assert(!App.Motor.habilitada('CIV-7000', sim), 'CIV-7000 no debe habilitarse al inicio');
      App.Pensum.all().forEach(function (m) {
        if (m.codigo !== 'CIV-7000') {
          sim.materias[m.codigo] = { estado: 'aprobada', nota: 80, periodo: '2026-1', seccion: '', horario: [], parciales: { componentes: [] }, historial: [] };
        }
      });
      assert(App.Motor.habilitada('CIV-7000', sim), 'CIV-7000 debe habilitarse con 69 aprobadas');
    });

    probar('T6: Cálculo de índice general ponderado por créditos', function () {
      const sim = App.Store.getDefault();
      sim.materias['MAT-0140'] = { estado: 'aprobada', nota: 80, periodo: '2026-1', seccion: '', horario: [], parciales: { componentes: [] }, historial: [] };
      sim.materias['BIO-0140'] = { estado: 'aprobada', nota: 90, periodo: '2026-1', seccion: '', horario: [], parciales: { componentes: [] }, historial: [] };
      sim.materias['FIS-0140'] = { estado: 'retirada', nota: null, periodo: '2026-1', seccion: '', horario: [], parciales: { componentes: [] }, historial: [] };
      const idx = App.Notas.calcularIndiceGeneral(sim);
      const esperado = Math.round(((80 * 4 + 90 * 3) / 7) * 100) / 100;
      assert(idx === esperado, 'Esperado ' + esperado + ', obtenido ' + idx);
    });

    probar('T7: Calculadora de parciales y meta', function () {
      const calc = App.Notas.calcularParciales([
        { nombre: 'P1', peso: 25, nota: 80 },
        { nombre: 'P2', peso: 25, nota: 80 },
        { nombre: 'Final', peso: 50, nota: null }
      ]);
      assert(calc.acumulado === 40 && calc.pesoRestante === 50, 'Acumulado incorrecto');
      const meta70 = App.Notas.necesarioParaMeta(70, calc);
      assert(meta70.necesario === 60, 'Necesario esperado 60, obtenido ' + meta70.necesario);
    });

    probar('T8: Redondeo mitad hacia arriba', function () {
      assert(App.Notas.redondearMitadArriba(69.5) === 70, '69.5 debe redondear a 70');
      assert(App.Notas.redondearMitadArriba(69.49) === 69, '69.49 debe redondear a 69');
    });

    probar('T9: Detección de choques de horario y bordes contiguos', function () {
      assert(App.Horario.choque({ dia: 1, inicio: '08:00', fin: '10:00' }, { dia: 1, inicio: '09:00', fin: '11:00' }), 'Debe detectar choque');
      assert(!App.Horario.choque({ dia: 1, inicio: '08:00', fin: '10:00' }, { dia: 1, inicio: '10:00', fin: '12:00' }), 'Horarios contiguos no chocan');
    });

    probar('T10: Priorización coloca reprobadas primero', function () {
      const sim = App.Store.getDefault();
      sim.materias['BIO-0140'] = { estado: 'reprobada', nota: 60, periodo: '2026-1', seccion: '', horario: [], parciales: { componentes: [] }, historial: [] };
      const res = App.Motor.priorizar(sim);
      assert(res.items.length > 0 && res.items[0].principal.materia.codigo === 'BIO-0140', 'Reprobada debe ir primero');
    });

    return { resultados: resultados, todoOk: resultados.every(function (r) { return r.ok; }) };
  };
})();

/* ---------- Arranque ---------- */
(function () {
  'use strict';
  document.addEventListener('DOMContentLoaded', function () {
    App.Store.init();
    App.UI.aplicarTema();
    App.Router.init();
  });
})();
