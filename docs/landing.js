/**
 * Lo que funciona en la página: editor de la portada, textos que se pueden editar, plegado, capturas, temas,
 * comandos, minimapa, números de línea y barra de estado. El movimiento está en `vida.js`.
 */
(() => {
    const MC = (globalThis.MC ??= {});
    const raiz = document.documentElement;
    const uno = (selector, dentro = document) => dentro.querySelector(selector);
    const todos = (selector, dentro = document) => [...dentro.querySelectorAll(selector)];
    const LINEA = 32;
    let espera;
    const suave = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

    /** Guarda una preferencia; sin almacenamiento, vale hasta cerrar la página. */
    function guardar(clave, valor) {
        try {
            localStorage.setItem(`moon-code:${clave}`, valor);
        } catch {
            // El navegador no deja guardar: no es necesario para usar la página.
        }
    }
    const anunciar = (texto) => (uno("#anuncio").textContent = texto);

    // 1. Editor de la portada, con botones para quien no tiene teclado.
    const editor = (MC.editor = new MC.Editor(uno("#hoja")));
    const mandos = document.createElement("div");
    mandos.className = "hoja__mandos";
    for (const [nombre, tecla, accion] of [
        ["Elegir la siguiente igual", "Ctrl D", () => editor.siguienteIgual()],
        ["Otro cursor abajo", "Ctrl Alt ↓", () => editor.otroCursor(1)],
        ["Deshacer", "Ctrl Z", () => editor.deshacer()],
    ]) {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "chico";
        boton.append(nombre, Object.assign(document.createElement("kbd"), { textContent: tecla }));
        boton.addEventListener("click", () => {
            accion();
            MC.sonar("elegir");
            editor.campo.focus({ preventScroll: true });
        });
        mandos.append(boton);
    }
    uno("#hoja").append(mandos);
    const aviso = uno("#hoja-aviso");
    editor.alDibujar = () => {
        const n = editor.cursores.length;
        aviso.textContent =
            n > 1
                ? `${n} cursores: cada tecla escribe ${n} letras a la vez.`
                : "Escribe aquí. Cada letra sube a la luna.";
    };

    // 2. El resto de los textos también se edita: con el ratón, un clic pone el cursor. Se restaura al recargar.
    const EDITABLES = "h1, h2, h3, .cuerpo p, dt, dd, figcaption, .pasos li, .lema, .pie p";
    document.addEventListener("pointerdown", (e) => {
        if (e.pointerType !== "mouse" || e.button || e.target.closest("a, button, summary, kbd, .hoja")) return;
        const texto = e.target.closest(EDITABLES);
        if (!texto || texto.isContentEditable) return;
        texto.contentEditable = "true";
        texto.spellcheck = false;
        texto.addEventListener("blur", () => texto.removeAttribute("contenteditable"), { once: true });
    });
    document.addEventListener("beforeinput", (e) => {
        // Solo texto simple: pegar con formato metería estilos ajenos en la página.
        if (!e.target.isContentEditable) return;
        if (/^(format|insertFromDrop)/.test(e.inputType)) return e.preventDefault();
        if (e.inputType !== "insertFromPaste") return;
        e.preventDefault();
        document.execCommand("insertText", false, e.dataTransfer?.getData("text/plain").replace(/\s+/g, " ") ?? "");
    });
    document.addEventListener("input", (e) => {
        if (!e.target.isContentEditable || !e.data?.trim() || e.isComposing) return;
        const caja = getSelection().getRangeAt(0).getBoundingClientRect();
        for (const letra of [...e.data].slice(0, 12)) if (letra.trim()) MC.avisarLetra(letra, caja.left, caja.top + 20);
        medirPronto();
    });

    // 3. Plegado: cada título lleva su flecha, como los bloques en el editor.
    const tramos = todos(".tramo");
    for (const tramo of tramos) {
        const boton = document.createElement("button");
        const cuerpo = uno(".cuerpo", tramo);
        cuerpo.id = `cuerpo-${tramo.id}`;
        boton.type = "button";
        boton.className = "plegar";
        boton.setAttribute("aria-controls", cuerpo.id);
        tramo.plegar = (plegado, callado) => {
            tramo.classList.toggle("plegado", plegado);
            cuerpo.hidden = plegado;
            boton.setAttribute("aria-expanded", String(!plegado));
            boton.setAttribute("aria-label", `${plegado ? "Desplegar" : "Plegar"} «${tramo.dataset.nombre}»`);
            if (!callado) MC.sonar("plegar");
            medirPronto();
        };
        boton.addEventListener("click", () => tramo.plegar(!cuerpo.hidden));
        tramo.prepend(boton);
        tramo.plegar(false, true);
    }
    /** Va a una sección o a una versión del historial, y abre lo que la esconda. */
    function irA(id) {
        const destino = document.getElementById(id);
        const tramo = destino?.closest(".tramo");
        if (tramo?.classList.contains("plegado")) tramo.plegar(false);
        if (destino?.matches(".versiones > li")) {
            destino.closest(".anteriores")?.setAttribute("open", "");
            uno("details", destino).open = true;
        }
        (id === "contenido" ? document.body : destino)?.scrollIntoView({ behavior: suave });
    }
    if (/^#v[\d-]+$/.test(location.hash)) irA(location.hash.slice(1));
    document.addEventListener("click", (e) => {
        const enlace = e.target.closest('a[href^="#"]:not(.saltar)');
        if (!enlace) return;
        e.preventDefault();
        irA(enlace.hash.slice(1));
        history.replaceState(null, "", enlace.hash);
    });

    // 4. Capturas como archivos abiertos: pestañas con flechas.
    const visor = uno(".visor");
    const vistas = todos("figure", visor);
    const tira = document.createElement("div");
    tira.className = "tira";
    tira.setAttribute("role", "tablist");
    tira.setAttribute("aria-label", "Capturas del editor");
    const NOMBRES = ["Pedido.tsx", "Cursores", "Búsqueda", "README.md"];
    const pestanas = vistas.map((vista, i) => {
        const pestana = document.createElement("button");
        Object.assign(pestana, { type: "button", textContent: NOMBRES[i], id: `p-${vista.id}` });
        pestana.setAttribute("role", "tab");
        pestana.setAttribute("aria-controls", vista.id);
        vista.setAttribute("role", "tabpanel");
        vista.setAttribute("aria-labelledby", pestana.id);
        pestana.addEventListener("click", () => abrir(i, true));
        pestana.addEventListener("keydown", (e) => {
            const paso = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
            if (!paso) return;
            const otra = (i + paso + vistas.length) % vistas.length;
            abrir(otra, true);
            pestanas[otra].focus();
        });
        tira.append(pestana);
        return pestana;
    });
    function abrir(cual, conSonido) {
        vistas.forEach((v, i) => (v.hidden = i !== cual));
        pestanas.forEach((p, i) => {
            p.setAttribute("aria-selected", String(i === cual));
            p.tabIndex = i === cual ? 0 : -1;
        });
        if (conSonido) MC.sonar("elegir");
        medirPronto();
    }
    visor.prepend(tira);
    abrir(0);

    // 5. Temas.
    const lunas = todos(".tema");
    const ultimo = { true: "papel", false: "ristretto" };
    function ponerTema(id, elegido) {
        const luna = lunas.find((l) => l.dataset.tema === id) ?? lunas[0];
        const claro = luna.dataset.claro === "true";
        raiz.dataset.tema = luna.dataset.tema;
        ultimo[claro] = luna.dataset.tema;
        for (const l of lunas) l.setAttribute("aria-pressed", String(l === luna));
        uno("#dia-noche").textContent = claro ? "Tema oscuro" : "Tema claro";
        uno('meta[name="theme-color"]').content = getComputedStyle(raiz).getPropertyValue("--panel").trim();
        if (elegido) {
            guardar("tema", luna.dataset.tema);
            MC.sonar("tema");
            anunciar(`Tema ${luna.textContent.trim()}`);
        }
        document.dispatchEvent(new CustomEvent("tema"));
        dibujarMinimapa();
    }
    for (const l of lunas) l.addEventListener("click", () => ponerTema(l.dataset.tema, true));
    const alternar = () => {
        const claro = lunas.find((l) => l.dataset.tema === raiz.dataset.tema)?.dataset.claro === "true";
        ponerTema(ultimo[!claro], true);
    };
    uno("#dia-noche").addEventListener("click", alternar);

    // 6. Sonido.
    const botonSonido = uno("#sonido");
    function ponerSonido(encendido) {
        MC.conSonido = encendido;
        botonSonido.setAttribute("aria-pressed", String(encendido));
        botonSonido.textContent = encendido ? "Sonido" : "Sin sonido";
        guardar("sonido", encendido ? "si" : "no");
        MC.sonar("elegir");
    }
    try {
        if (localStorage.getItem("moon-code:sonido") === "no") ponerSonido(false);
    } catch {
        // Sin almacenamiento, el sonido empieza encendido.
    }
    botonSonido.addEventListener("click", () => ponerSonido(!MC.conSonido));

    // 7. Luna de la barra: llenar o vaciar.
    const fase = uno("#fase");
    fase.addEventListener("click", () => MC.llenarLuna?.());
    document.addEventListener("plenilunio", () => (fase.title = "Vaciar la luna"));

    // 8. Paleta de comandos, con el mismo filtro de letras salteadas que usa el editor.
    const paleta = uno("#paleta");
    const campo = uno("#paleta-campo");
    const lista = uno("#paleta-lista");
    const COMANDOS = [
        ["Ir a: Inicio", () => irA("contenido")],
        ...tramos.map((t) => [`Ir a: ${t.dataset.nombre}`, () => irA(t.id)]),
        ["Descargar Moon Code para Windows", () => uno(".boton--grande").click()],
        ["Tema: alternar claro y oscuro", alternar],
        ...lunas.map((l) => [`Tema: ${l.textContent.trim()}`, () => ponerTema(l.dataset.tema, true)]),
        ["Plegar: todo", () => tramos.forEach((t, i) => t.plegar(true, i))],
        ["Plegar: desplegar todo", () => tramos.forEach((t, i) => t.plegar(false, i))],
        ["Luna: llenar o vaciar", () => MC.llenarLuna?.()],
        ["Sonido: encender o apagar", () => ponerSonido(!MC.conSonido)],
        ["Página: deshacer todo lo que escribí", () => location.reload()],
    ];
    const llano = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    let hallados = [];
    let elegido = 0;

    /** Posiciones de las letras buscadas dentro del nombre, o null si falta alguna. */
    function letrasSalteadas(nombre, buscado) {
        const texto = llano(nombre);
        const seguido = texto.indexOf(buscado);
        if (seguido >= 0) return [...buscado].map((_, i) => seguido + i);
        const puntos = [];
        let desde = 0;
        for (const c of buscado.replace(/\s/g, "")) {
            const p = texto.indexOf(c, desde);
            if (p < 0) return null;
            puntos.push(p);
            desde = p + 1;
        }
        return puntos;
    }
    function filtrar() {
        const buscado = llano(campo.value.trim());
        hallados = COMANDOS.map(([nombre, accion]) => ({ nombre, accion, puntos: letrasSalteadas(nombre, buscado) }))
            .filter((c) => c.puntos)
            .sort((a, b) => largo(a) - largo(b));
        elegido = 0;
        listar();
    }
    /** Cuánto se estira la coincidencia: cuanto más junta, más arriba. */
    const largo = ({ puntos }) => (puntos.length ? puntos.at(-1) - puntos[0] : 0);
    function listar() {
        lista.replaceChildren(
            ...hallados.map((c, i) => {
                const fila = document.createElement("li");
                fila.id = `comando-${i}`;
                fila.setAttribute("role", "option");
                fila.setAttribute("aria-selected", String(i === elegido));
                [...c.nombre].forEach((letra, k) => {
                    if (c.puntos.includes(k))
                        fila.append(Object.assign(document.createElement("mark"), { textContent: letra }));
                    else fila.append(letra);
                });
                fila.addEventListener("click", () => ejecutar(i));
                return fila;
            })
        );
        if (!hallados.length)
            lista.append(
                Object.assign(document.createElement("li"), { textContent: "No hay comandos con esas letras" })
            );
        campo.setAttribute("aria-activedescendant", hallados.length ? `comando-${elegido}` : "");
        lista.children[elegido]?.scrollIntoView({ block: "nearest" });
    }
    function ejecutar(i) {
        const comando = hallados[i];
        if (!comando) return;
        paleta.close();
        comando.accion();
    }
    function abrirPaleta() {
        if (paleta.open) return paleta.close();
        campo.value = "";
        filtrar();
        paleta.showModal();
        MC.sonar("elegir");
    }
    uno("#abrir-paleta").addEventListener("click", abrirPaleta);
    campo.addEventListener("input", filtrar);
    campo.addEventListener("keydown", (e) => {
        const paso = { ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (paso && hallados.length) elegido = (elegido + paso + hallados.length) % hallados.length;
        else if (e.key === "Enter") return ejecutar(elegido);
        else return;
        e.preventDefault();
        listar();
    });
    paleta.addEventListener("click", (e) => e.target === paleta && paleta.close());
    addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "p") {
            e.preventDefault();
            abrirPaleta();
        }
    });

    // 9. Números de línea y minimapa: salen de medir la página.
    const numeros = uno(".numeros");
    const minimapa = uno(".minimapa");
    const pincel = minimapa.getContext("2d");
    let trazos = [];
    function medirPronto() {
        clearTimeout(espera);
        espera = setTimeout(medir, 60);
    }
    function medir() {
        const alto = uno(".pie").getBoundingClientRect().bottom + scrollY;
        const cuantas = Math.floor((alto - numeros.offsetTop) / LINEA);
        if (numeros.childElementCount !== cuantas) {
            numeros.replaceChildren(
                ...Array.from({ length: cuantas }, (_, i) =>
                    Object.assign(document.createElement("span"), { textContent: i + 1 })
                )
            );
        }
        // Un trazo por renglón de texto y un bloque por captura, con el color de su tipo.
        trazos = [];
        const TIPOS = [
            ["h1, h2, h3", "acento"],
            [".cuerpo p, .lema, dd, dt, li, summary, figcaption, td, th, .pie p", "texto"],
            [".boton", "brillante"],
            [".tema svg", "tipo"],
            [".visor img", "superficie"],
            [".zona__lineas div", "funcion"],
        ];
        for (const [selector, color] of TIPOS) {
            for (const e of todos(selector)) {
                if (!e.offsetParent && !(e instanceof SVGElement)) continue;
                const rango = document.createRange();
                rango.selectNodeContents(e);
                const cajas = e.matches("img, svg, .boton") ? [e.getBoundingClientRect()] : [...rango.getClientRects()];
                for (const c of cajas)
                    if (c.width > 2) trazos.push([c.left, c.top + scrollY, c.width, c.height, color]);
            }
        }
        dibujarMinimapa();
    }
    let escalaMapa = 0.1;
    function dibujarMinimapa() {
        const caja = minimapa.getBoundingClientRect();
        if (!caja.width) return;
        const e = devicePixelRatio || 1;
        minimapa.width = caja.width * e;
        minimapa.height = caja.height * e;
        escalaMapa = Math.min(caja.width / innerWidth, caja.height / raiz.scrollHeight);
        const estilo = getComputedStyle(raiz);
        pincel.scale(e, e);
        pincel.globalAlpha = 0.16;
        pincel.fillStyle = estilo.getPropertyValue("--acento");
        pincel.fillRect(0, scrollY * escalaMapa, caja.width, innerHeight * escalaMapa);
        pincel.globalAlpha = 0.6;
        const x = caja.width / innerWidth;
        for (const [izquierda, arriba, ancho, alto, color] of trazos) {
            pincel.fillStyle = estilo.getPropertyValue(`--${color}`);
            pincel.fillRect(izquierda * x, arriba * escalaMapa, ancho * x, Math.max(1, alto * escalaMapa * 0.6));
        }
    }
    const irPorMapa = (e) =>
        scrollTo({ top: (e.clientY - minimapa.getBoundingClientRect().top) / escalaMapa - innerHeight / 2 });
    minimapa.addEventListener("pointerdown", (e) => {
        minimapa.setPointerCapture(e.pointerId);
        irPorMapa(e);
    });
    minimapa.addEventListener("pointermove", (e) => minimapa.hasPointerCapture(e.pointerId) && irPorMapa(e));

    // 10. Barra de estado: sección a la vista y línea bajo el puntero.
    const lugar = uno("#lugar");
    let pedido = false;
    let punteroY = 0;
    let marcada;
    function ubicar() {
        pedido = false;
        const centro = innerHeight * 0.4;
        const actual = todos("[data-nombre]").findLast((s) => s.getBoundingClientRect().top <= centro);
        const n = Math.max(1, Math.floor((punteroY + scrollY - numeros.offsetTop) / LINEA) + 1);
        lugar.textContent = `${actual?.dataset.nombre ?? "Inicio"}, línea ${Math.min(n, numeros.childElementCount || 1)}`;
        marcada?.classList.remove("actual");
        marcada = numeros.children[n - 1];
        marcada?.classList.add("actual");
        for (const a of todos(".barra nav a")) {
            if (actual && a.hash === `#${actual.id}`) a.setAttribute("aria-current", "true");
            else a.removeAttribute("aria-current");
        }
    }
    const pedir = () => {
        if (!pedido) requestAnimationFrame(ubicar);
        pedido = true;
    };
    addEventListener("pointermove", (e) => {
        punteroY = e.clientY;
        pedir();
    });
    addEventListener(
        "scroll",
        () => {
            pedir();
            dibujarMinimapa();
        },
        { passive: true }
    );
    new ResizeObserver(medirPronto).observe(document.body);
    todos("details").forEach((d) => d.addEventListener("toggle", medirPronto));
    document.fonts.ready.then(medir);

    // 11. Copiar la huella.
    const copiar = uno("#copiar");
    if (navigator.clipboard) {
        copiar.hidden = false;
        copiar.addEventListener("click", async () => {
            await navigator.clipboard.writeText(uno("#huella").textContent);
            copiar.textContent = "Copiada";
            anunciar("Huella copiada");
            setTimeout(() => (copiar.textContent = "Copiar"), 1600);
        });
    }

    ponerTema(raiz.dataset.tema);
    ubicar();
})();
