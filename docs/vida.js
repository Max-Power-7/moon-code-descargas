/**
 * Movimiento: la luna, las letras que vuelan hacia ella y la escritura de muestra de la portada.
 * Con «reducir movimiento» la luna queda quieta y las letras aparecen directamente en su sitio.
 */
(() => {
    const MC = globalThis.MC;
    const lienzo = document.getElementById("luna");
    if (!lienzo) return;
    const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const FASES = [
        [0.05, "Luna nueva"],
        [0.46, "Luna creciente"],
        [0.56, "Cuarto creciente"],
        [0.985, "Casi llena"],
        [9, "Luna llena"],
    ];
    const INICIAL = Number(lienzo.dataset.fase ?? 0.2);
    const POR_LETRA = 0.007;

    const texto = (document.querySelector("main")?.textContent ?? "luna").slice(0, 9000);
    const luna = new MC.Luna(lienzo, texto, INICIAL);
    luna.giro = -0.35;
    let meta = INICIAL;
    let visible = true;
    let llena = false;

    const vuelos = document.getElementById("vuelos");
    const aire = vuelos?.getContext("2d");
    const enVuelo = [];

    /** Actualiza la luna pequeña y el texto de la barra de abajo. */
    function mostrarFase() {
        const luz = document.getElementById("fase-luz");
        if (!luz) return;
        const curva = (1 - 2 * Math.min(1, luna.fase)) * 30;
        luz.setAttribute(
            "d",
            `M32 2A30 30 0 0 0 32 62A${Math.abs(curva).toFixed(1)} 30 0 0 ${curva > 0 ? 1 : 0} 32 2Z`
        );
        const nombre = FASES.find(([tope]) => luna.fase < tope)[1];
        const destino = document.getElementById("fase-texto");
        const nuevo = `${nombre}, ${Math.round(luna.fase * 100)} %`;
        if (destino.textContent !== nuevo) destino.textContent = nuevo;
    }

    /** Cuando se llena: las letras saltan, vuelven, y queda plenilunio. */
    let salto = 0;
    function celebrar() {
        llena = true;
        salto = quieto ? 0 : 0.001;
        MC.sonar?.("llena");
        document.documentElement.classList.add("plenilunio");
        const anuncio = document.getElementById("anuncio");
        if (anuncio) anuncio.textContent = "Luna llena";
        document.dispatchEvent(new CustomEvent("plenilunio"));
    }

    /** Suma luz a la luna; `tope` evita que la muestra automática la llene sola. */
    function crecer(cuanto, tope = 1) {
        if (meta < tope) meta = Math.min(tope, meta + cuanto);
        if (quieto) {
            luna.fase = meta;
            if (meta >= 1 && !llena) celebrar();
            luna.dibujar();
            mostrarFase();
        }
    }

    /** Vacía la luna otra vez. */
    MC.vaciarLuna = () => {
        meta = INICIAL;
        llena = false;
        luna.fase = INICIAL;
        luna.escritas = [];
        luna.armar();
        document.documentElement.classList.remove("plenilunio");
        luna.dibujar();
        mostrarFase();
    };
    MC.llenarLuna = () => (llena ? MC.vaciarLuna() : crecer(1));

    // Letras: cada una vuela a un sitio de la luna, o a la luna pequeña si la portada no está a la vista.
    document.addEventListener("letra", ({ detail }) => {
        const tope = MC.escribiendoSola ? 0.55 : 1;
        if (!MC.escribiendoSola) MC.sonar?.("tecla");
        if (quieto || !aire || enVuelo.length > 160) {
            luna.poner(luna.libre(), detail.letra);
            return crecer(POR_LETRA, tope);
        }
        enVuelo.push({
            ...detail,
            tope,
            t: -Math.random() * 0.12,
            sitio: luna.libre(),
            arco: Math.random() - 0.5,
            sola: MC.escribiendoSola,
        });
        iniciar();
    });

    function volar(dt) {
        const escala = Math.min(devicePixelRatio || 1, 2);
        const [w, h] = [innerWidth * escala, innerHeight * escala];
        if (vuelos.width !== Math.round(w) || vuelos.height !== Math.round(h)) [vuelos.width, vuelos.height] = [w, h];
        aire.setTransform(escala, 0, 0, escala, 0, 0);
        aire.clearRect(0, 0, innerWidth, innerHeight);
        const caja = lienzo.getBoundingClientRect();
        const chica = document.getElementById("fase").getBoundingClientRect();
        const estilo = getComputedStyle(document.documentElement);
        aire.fillStyle = estilo.getPropertyValue("--brillante");
        aire.textAlign = "center";
        for (let i = enVuelo.length - 1; i >= 0; i--) {
            const v = enVuelo[i];
            v.t += dt / 0.95;
            if (v.t < 0) continue;
            let [x, y] = luna.donde(v.sitio.fila, v.sitio.letra);
            [x, y] = [x + caja.left, y + caja.top];
            if (!visible) [x, y] = [chica.left + 22, chica.top + 16];
            if (v.t >= 1) {
                enVuelo.splice(i, 1);
                luna.poner(v.sitio, v.letra);
                crecer(POR_LETRA, v.tope);
                if (!v.sola) MC.sonar?.("llegada");
                continue;
            }
            // Curva: sale hacia arriba, se abre un poco y termina en su sitio.
            const t = v.t * v.t * (3 - 2 * v.t);
            const cx = (v.x + x) / 2 + v.arco * 220;
            const cy = Math.min(v.y, y) - 90;
            const px = (1 - t) ** 2 * v.x + 2 * (1 - t) * t * cx + t * t * x;
            const py = (1 - t) ** 2 * v.y + 2 * (1 - t) * t * cy + t * t * y;
            aire.font = `700 ${22 + Math.sin(t * Math.PI) * 20 - t * 8}px Recursive, monospace`;
            aire.fillText(v.letra, px, py);
        }
    }

    let antes = 0;
    let marcha = false;
    function cuadro(ahora) {
        const dt = Math.min(0.05, (ahora - antes) / 1000);
        antes = ahora;
        if (visible) {
            if (!arrastre) luna.giro += dt * (0.045 + impulso);
            impulso *= 0.96;
            if (salto) {
                salto += dt / 2.2;
                luna.estallido = salto >= 1 ? 0 : Math.sin(Math.PI * salto) ** 2;
                if (salto >= 1) salto = 0;
            }
        }
        if (Math.abs(meta - luna.fase) > 0.0005) {
            luna.fase += (meta - luna.fase) * Math.min(1, dt * 3);
            mostrarFase();
        } else if (meta >= 1 && !llena) {
            luna.fase = 1;
            mostrarFase();
            celebrar();
        }
        if (visible) luna.dibujar(dt);
        const habia = enVuelo.length > 0;
        if (aire && (habia || conVuelos)) volar(dt);
        conVuelos = habia;
        const seguir =
            !document.hidden && (visible || habia || Math.abs(meta - luna.fase) > 0.0005 || (meta >= 1 && !llena));
        if (seguir) requestAnimationFrame(cuadro);
        else marcha = false;
    }
    let conVuelos = false;
    function iniciar() {
        if (marcha || quieto) return;
        marcha = true;
        antes = performance.now();
        requestAnimationFrame(cuadro);
    }

    // Puntero: empuja las letras; al arrastrar, gira la luna.
    let arrastre = null;
    let impulso = 0;
    const zona = lienzo.parentElement;
    const enLuna = (x, y) => Math.hypot(x - luna.x, y - luna.y) < luna.r;
    const punto = (e) => {
        const caja = lienzo.getBoundingClientRect();
        return [e.clientX - caja.left, e.clientY - caja.top];
    };
    if (!quieto) {
        zona.addEventListener("pointermove", (e) => {
            const p = punto(e);
            luna.puntero = p;
            zona.classList.toggle("sobre-luna", enLuna(...p) && !e.target.closest("a, button, .hoja, h1, p"));
            if (arrastre === null) return;
            impulso = Math.max(-3, Math.min(3, (p[0] - arrastre) / luna.r / 0.03));
            luna.giro += (p[0] - arrastre) / luna.r;
            arrastre = p[0];
        });
        zona.addEventListener("pointerdown", (e) => {
            const p = punto(e);
            if (e.pointerType === "mouse" && enLuna(...p) && !e.target.closest("a, button, .hoja, h1, p")) {
                e.preventDefault();
                arrastre = p[0];
            }
        });
        addEventListener("pointerup", () => (arrastre = null));
        zona.addEventListener("pointerleave", () => (luna.puntero = null));
    }

    new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
        if (visible) iniciar();
    }).observe(lienzo);
    document.addEventListener("visibilitychange", iniciar);
    document.addEventListener("tema", () => {
        luna.color();
        if (quieto) luna.dibujar();
    });
    let espera;
    addEventListener("resize", () => {
        clearTimeout(espera);
        espera = setTimeout(() => {
            luna.medir();
            luna.dibujar();
        }, 120);
    });
    document.fonts.load("600 20px Recursive").then(() => {
        luna.color();
        luna.dibujar();
        mostrarFase();
        iniciar();
        document.documentElement.classList.add("con-luna");
    });

    // Muestra: si nadie toca nada, el editor cambia «luna» por otra palabra con varios cursores, hasta tres veces.
    const editor = MC.editor;
    if (!editor || quieto) return;
    let tocado = false;
    const parar = () => (tocado = true);
    for (const tipo of ["pointerdown", "keydown", "touchstart"])
        addEventListener(tipo, parar, { once: true, capture: true });
    const pausa = (ms) => new Promise((listo) => setTimeout(listo, ms));
    (async () => {
        let actual = "luna";
        for (const nueva of ["moon", "selene", "luna"]) {
            await pausa(2200);
            while (!visible && !tocado) await pausa(500);
            if (tocado) break;
            const p = editor.texto.indexOf(actual);
            editor.cursores = [{ ancla: p, punta: p }];
            editor.dibujar();
            for (let i = 0; i < 6 && !tocado; i++) {
                await pausa(330);
                if (tocado || !editor.siguienteIgual()) break;
            }
            for (const letra of nueva) {
                await pausa(170);
                if (tocado) break;
                MC.escribiendoSola = true;
                editor.cambiar(letra);
                MC.escribiendoSola = false;
            }
            actual = nueva;
        }
    })();
})();
