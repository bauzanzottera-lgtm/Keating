/* =========================================================
   Lecturas Diarias — Vida Contemplativa
   Lógica de la aplicación: carga el JSON, calcula la fecha
   del dispositivo y controla la navegación entre días.
   ========================================================= */

(function () {
  "use strict";

  // ---------- Referencias a elementos del DOM ----------
  const elReadingContainer = document.getElementById("readingContainer");
  const elWeekday = document.getElementById("weekday");
  const elLongDate = document.getElementById("longdate");
  const elBtnPrev = document.getElementById("btnPrev");
  const elBtnNext = document.getElementById("btnNext");
  const elBtnToday = document.getElementById("btnToday");
  const elDatePicker = document.getElementById("datePicker");
  const elRibbon = document.getElementById("ribbon");

  // ---------- Nombres en español ----------
  const WEEKDAYS = [
    "Domingo", "Lunes", "Martes", "Miércoles",
    "Jueves", "Viernes", "Sábado"
  ];

  const MONTHS = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
  ];

  // ---------- Estado ----------
  let lecturas = null;          // contenido cargado desde lecturas.json
  let displayedDate = new Date(); // fecha actualmente mostrada (objeto Date real)

  // ---------- Utilidades de fecha ----------

  /**
   * Construye una clave "MM-DD" a partir de un objeto Date,
   * usando la fecha LOCAL del dispositivo (nunca UTC), para
   * evitar que un desfase horario muestre el día equivocado.
   */
  function toKey(date) {
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    return `${mm}-${dd}`;
  }

  /** Formatea una fecha larga en español, ej. "2 de julio". */
  function toLongDate(date) {
    return `${date.getDate()} de ${MONTHS[date.getMonth()]}`;
  }

  /** Valor "yyyy-mm-dd" seguro para <input type="date">, sin desfase UTC. */
  function toInputValue(date) {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  /** Compara si dos fechas caen en el mismo día calendario. */
  function isSameDay(a, b) {
    return (
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()
    );
  }

  /** Posición aproximada (0–1) del día dentro del año, para la cinta marcadora. */
  function yearProgress(date) {
    const start = new Date(date.getFullYear(), 0, 1);
    const end = new Date(date.getFullYear() + 1, 0, 1);
    return (date - start) / (end - start);
  }

  // ---------- Separación del texto en epígrafe / cuerpo / cita final ----------

  /**
   * Cada lectura del libro sigue, casi siempre, esta forma:
   *   1) una breve frase de oración con su cita (el "epígrafe")
   *   2) la reflexión (uno o más párrafos)
   *   3) una cita bíblica extensa de cierre
   * El texto ya viene separado por líneas en blanco ("\n\n").
   * Usamos la longitud del primer bloque para reconocer si es
   * un epígrafe breve o si, en cambio, ya es el inicio de la
   * reflexión (algunas páginas del libro no traen epígrafe).
   */
  function splitTexto(texto) {
    const blocks = texto.split("\n\n").map((b) => b.trim()).filter(Boolean);

    if (blocks.length === 0) {
      return { epigraph: null, reflectionParagraphs: [], closing: null };
    }
    if (blocks.length === 1) {
      return { epigraph: null, reflectionParagraphs: blocks, closing: null };
    }

    const EPIGRAPH_MAX_LENGTH = 150;
    let start = 0;
    let epigraph = null;

    if (blocks[0].length < EPIGRAPH_MAX_LENGTH) {
      epigraph = blocks[0];
      start = 1;
    }

    const closing = blocks[blocks.length - 1];
    const reflectionParagraphs = blocks.slice(start, blocks.length - 1);

    // Si no quedó ninguna reflexión (caso raro), no separamos cita de cierre.
    if (reflectionParagraphs.length === 0 && start > 0) {
      return { epigraph, reflectionParagraphs: [closing], closing: null };
    }

    return { epigraph, reflectionParagraphs, closing };
  }

  /** Envuelve la primera letra de un texto en un <span> para la capitular. */
  function withDropCap(text) {
    if (!text) return "";
    const first = text.charAt(0);
    const rest = text.slice(1);
    return `<span class="dropcap">${escapeHTML(first)}</span>${escapeHTML(rest)}`;
  }

  function escapeHTML(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  // ---------- Render ----------

  function renderReading(key) {
    const entry = lecturas[key];

    if (!entry) {
      elReadingContainer.innerHTML = `
        <div class="reading__unavailable">
          <span class="glyph">✦</span>
          <p>No hay una lectura disponible para esta fecha. Puede que el calendario del libro no incluya este día — te invitamos a elegir otra fecha cercana.</p>
        </div>
      `;
      return;
    }

    const { epigraph, reflectionParagraphs, closing } = splitTexto(entry.texto);

    let html = `<h2 class="reading__title">${escapeHTML(entry.titulo)}</h2>`;
    html += `<span class="reading__ornament">· · ·</span>`;

    if (epigraph) {
      html += `<p class="reading__epigraph">${escapeHTML(epigraph)}</p>`;
    }

    reflectionParagraphs.forEach((paragraph, index) => {
      const content = index === 0 ? withDropCap(paragraph) : escapeHTML(paragraph);
      html += `<p class="reading__body">${content}</p>`;
    });

    if (closing) {
      html += `<p class="reading__closing">${escapeHTML(closing)}</p>`;
    }

    elReadingContainer.innerHTML = html;
  }

  function renderDateHeader(date) {
    elWeekday.textContent = WEEKDAYS[date.getDay()];
    elLongDate.textContent = toLongDate(date);
    elDatePicker.value = toInputValue(date);
    elRibbon.style.left = `calc(${(yearProgress(date) * 84 + 8).toFixed(2)}% - 10px)`;
    elBtnToday.classList.toggle("is-active", isSameDay(date, new Date()));
  }

  function render() {
    const key = toKey(displayedDate);
    renderDateHeader(displayedDate);
    renderReading(key);

    // Animación discreta de "vuelta de página"
    elReadingContainer.classList.remove("is-turning");
    // Forzamos reflow para poder reiniciar la animación en cada cambio.
    void elReadingContainer.offsetWidth;
    elReadingContainer.classList.add("is-turning");
  }

  // ---------- Navegación ----------

  function goToDate(date) {
    displayedDate = date;
    render();
  }

  function goToToday() {
    goToDate(new Date());
  }

  function goToOffset(days) {
    const next = new Date(displayedDate);
    next.setDate(next.getDate() + days);
    goToDate(next);
  }

  function goToPicked(value) {
    // value viene como "yyyy-mm-dd"; lo interpretamos como fecha LOCAL
    // (no usamos `new Date(value)` porque eso lo interpreta como UTC).
    const [yyyy, mm, dd] = value.split("-").map(Number);
    if (!yyyy || !mm || !dd) return;
    goToDate(new Date(yyyy, mm - 1, dd));
  }

  // ---------- Inicialización ----------

  function bindEvents() {
    elBtnPrev.addEventListener("click", () => goToOffset(-1));
    elBtnNext.addEventListener("click", () => goToOffset(1));
    elBtnToday.addEventListener("click", goToToday);
    elDatePicker.addEventListener("change", (e) => goToPicked(e.target.value));
  }

  async function init() {
    bindEvents();
    try {
      const response = await fetch("lecturas.json");
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      lecturas = await response.json();
      render();
    } catch (err) {
      elReadingContainer.innerHTML = `
        <div class="reading__unavailable">
          <span class="glyph">✦</span>
          <p>No se pudo cargar el archivo <code>lecturas.json</code>. Si abriste este archivo directamente desde tu computadora, tu navegador puede estar bloqueando la lectura local: prueba servirlo con un servidor local (por ejemplo <code>python3 -m http.server</code>) o publícalo en GitHub Pages.</p>
        </div>
      `;
      // eslint-disable-next-line no-console
      console.error("Error al cargar lecturas.json:", err);
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
