/**
 * Editor pequeño con varios cursores para la portada.
 *
 * El texto es una sola cadena y cada cursor un par { ancla, punta } de posiciones. Lo que se escribe entra por un
 * <textarea> invisible, así funcionan las tildes, el teclado del celular y pegar. Cada letra escrita avisa con el
 * evento `letra` del documento, que lleva la letra y su lugar en la pantalla.
 */
(() => {
    const MC = (globalThis.MC ??= {});
    const CENTINELA = "\u200b\u200b";
    const PARTES =
        /(\/\/.*)|("[^"\n]*"?)|\b(const|let|while|if|else|return|function|new|for|true|false)\b|\b(\d+(?:\.\d+)?)\b|([\p{L}_$][\p{L}\p{N}_$]*)(?=\s*\()|\.([\p{L}_$][\p{L}\p{N}_$]*)/gu;
    const CLASES = [, "comentario", "cadena", "clave", "numero", "funcion", "tipo"];
    const esLetra = (c) => !!c && /[\p{L}\p{N}_$]/u.test(c);

    /** Avisa que se escribió una letra en ese punto de la pantalla. */
    MC.avisarLetra = (letra, x, y) => document.dispatchEvent(new CustomEvent("letra", { detail: { letra, x, y } }));

    MC.Editor = class {
        constructor(hoja) {
            this.texto = hoja.querySelector("pre").textContent;
            this.inicial = this.texto;
            this.cursores = [{ ancla: 10, punta: 10 }];
            this.historia = [];
            this.compuesto = "";
            this.zona = document.createElement("div");
            this.zona.className = "zona";
            this.capas = ["marcas", "lineas", "cursores"].map((clase) => {
                const capa = document.createElement("div");
                capa.className = `zona__${clase}`;
                capa.setAttribute("aria-hidden", "true");
                this.zona.append(capa);
                return capa;
            });
            this.campo = document.createElement("textarea");
            Object.assign(this.campo, { className: "zona__campo", spellcheck: false, value: CENTINELA });
            this.campo.setAttribute("aria-label", "Editor de prueba con varios cursores. Tab sale del editor");
            this.campo.setAttribute("autocapitalize", "off");
            this.campo.setAttribute("autocomplete", "off");
            this.zona.append(this.campo);
            hoja.querySelector("pre").replaceWith(this.zona);
            this.escuchar();
            this.dibujar();
        }

        /** Cursores de arriba abajo, con su inicio y fin ya ordenados. */
        ordenados() {
            return this.cursores
                .map((c) => ({ desde: Math.min(c.ancla, c.punta), hasta: Math.max(c.ancla, c.punta), c }))
                .sort((a, b) => a.desde - b.desde);
        }

        /** Junta los cursores que quedaron en el mismo lugar. */
        unir() {
            const vistos = new Set();
            this.cursores = this.cursores.filter((c) => {
                const clave = `${c.ancla}:${c.punta}`;
                return !vistos.has(clave) && vistos.add(clave);
            });
        }

        /** Línea y columna de una posición. */
        lugar(posicion) {
            const antes = this.texto.slice(0, posicion).split("\n");
            return [antes.length - 1, [...antes.at(-1)].length];
        }

        /** Posición de una línea y columna, sin pasarse del final de la línea. */
        posicion(linea, columna) {
            const lineas = this.texto.split("\n");
            const l = Math.max(0, Math.min(linea, lineas.length - 1));
            const antes = lineas.slice(0, l).reduce((suma, x) => suma + x.length + 1, 0);
            return antes + Math.max(0, Math.min(columna, lineas[l].length));
        }

        /** Guarda el estado para Deshacer. */
        recordar() {
            this.historia.push([this.texto, this.cursores.map((c) => ({ ...c }))]);
            if (this.historia.length > 200) this.historia.shift();
        }

        /**
         * Reemplaza en todos los cursores a la vez. `quitar` da el tramo que se borra en cada uno.
         * Cada letra insertada avisa por separado: con cinco cursores, una tecla son cinco letras.
         */
        cambiar(nuevo, quitar = (t) => t) {
            this.recordar();
            let corrido = 0;
            const cursores = [];
            for (const tramo of this.ordenados()) {
                const { desde, hasta } = quitar(tramo);
                const a = Math.max(0, desde + corrido);
                this.texto = this.texto.slice(0, a) + nuevo + this.texto.slice(hasta + corrido);
                corrido += nuevo.length - (hasta - desde);
                cursores.push({ ancla: a + nuevo.length, punta: a + nuevo.length });
            }
            this.cursores = cursores;
            this.unir();
            this.dibujar();
            const letras = [...nuevo].filter((c) => c.trim()).slice(0, 12);
            if (!letras.length) return;
            const caja = this.zona.getBoundingClientRect();
            for (const c of this.cursores.slice(0, 12)) {
                const [linea, columna] = this.lugar(c.punta);
                const x = caja.left + this.margen + columna * this.ancho - this.zona.scrollLeft;
                for (const letra of letras) MC.avisarLetra(letra, x, caja.top + (linea + 0.7) * this.alto);
            }
        }

        borrar(adelante = false) {
            this.cambiar("", (t) => {
                if (t.desde !== t.hasta) return t;
                return adelante
                    ? { desde: t.desde, hasta: Math.min(this.texto.length, t.desde + 1) }
                    : { desde: Math.max(0, t.desde - 1), hasta: t.desde };
            });
        }

        deshacer() {
            const antes = this.historia.pop();
            if (antes) [this.texto, this.cursores] = antes;
            this.dibujar();
        }

        /** Elige la palabra del cursor y, en las siguientes llamadas, la próxima igual. */
        siguienteIgual() {
            const ultimo = this.cursores.at(-1);
            let [desde, hasta] = [ultimo.ancla, ultimo.punta].sort((a, b) => a - b);
            if (desde === hasta) {
                while (esLetra(this.texto[desde - 1])) desde--;
                while (esLetra(this.texto[hasta])) hasta++;
                if (desde === hasta) {
                    // Sin palabra bajo el cursor, toma la que sigue.
                    const palabra = /[\p{L}\p{N}_$]+/u.exec(this.texto.slice(hasta)) ?? null;
                    if (!palabra) return false;
                    desde += palabra.index;
                    hasta = desde + palabra[0].length;
                }
                this.cursores[this.cursores.length - 1] = { ancla: desde, punta: hasta };
            } else {
                const palabra = this.texto.slice(desde, hasta);
                const tomados = new Set(this.ordenados().map((t) => t.desde));
                let donde = this.texto.indexOf(palabra, hasta);
                if (donde < 0) donde = this.texto.indexOf(palabra);
                while (donde >= 0 && tomados.has(donde)) donde = this.texto.indexOf(palabra, donde + palabra.length);
                if (donde < 0) return false;
                this.cursores.push({ ancla: donde, punta: donde + palabra.length });
            }
            this.dibujar();
            return true;
        }

        /** Suma un cursor en la línea de al lado (`paso` = 1 abajo, -1 arriba). */
        otroCursor(paso) {
            const [linea, columna] = this.lugar(this.cursores.at(-1).punta);
            if (linea + paso < 0 || linea + paso >= this.texto.split("\n").length) return;
            const p = this.posicion(linea + paso, columna);
            this.cursores.push({ ancla: p, punta: p });
            this.unir();
            this.dibujar();
        }

        /** Mueve todos los cursores; con `elegir`, extiende la selección. */
        mover(tecla, elegir, porPalabra) {
            for (const c of this.cursores) {
                const [linea, columna] = this.lugar(c.punta);
                let p = c.punta;
                if (tecla === "ArrowLeft") {
                    p = Math.max(0, p - 1);
                    while (porPalabra && p > 0 && (esLetra(this.texto[p - 1]) || !esLetra(this.texto[p]))) p--;
                } else if (tecla === "ArrowRight") {
                    p = Math.min(this.texto.length, p + 1);
                    while (porPalabra && p < this.texto.length && esLetra(this.texto[p])) p++;
                } else if (tecla === "ArrowUp") p = this.posicion(linea - 1, columna);
                else if (tecla === "ArrowDown") p = this.posicion(linea + 1, columna);
                else if (tecla === "Home") p = this.posicion(linea, 0);
                else p = this.posicion(linea, Infinity);
                c.punta = p;
                if (!elegir) c.ancla = p;
            }
            this.unir();
            this.dibujar();
        }

        /** Letras del campo invisible: lo nuevo se inserta; si falta el centinela, se pidió borrar. */
        leerCampo(componiendo) {
            const valor = this.campo.value;
            const nuevo = valor.replaceAll("\u200b", "");
            if (!componiendo && !nuevo && valor.length < CENTINELA.length) this.borrar();
            else if (nuevo !== this.compuesto) {
                // Mientras se compone (tildes, teclado del celular) solo cambia la cola que es distinta.
                let igual = 0;
                while (igual < this.compuesto.length && this.compuesto[igual] === nuevo[igual]) igual++;
                for (let i = this.compuesto.length; i > igual; i--) this.borrar();
                if (nuevo.length > igual) this.cambiar(nuevo.slice(igual));
            }
            this.compuesto = componiendo ? nuevo : "";
            if (!componiendo) this.campo.value = CENTINELA;
        }

        /** Posición del texto bajo el puntero. */
        bajo(evento) {
            const caja = this.zona.getBoundingClientRect();
            const x = evento.clientX - caja.left + this.zona.scrollLeft - this.margen;
            return this.posicion(Math.floor((evento.clientY - caja.top) / this.alto), Math.round(x / this.ancho));
        }

        escuchar() {
            const { campo, zona } = this;
            campo.addEventListener("input", (e) => this.leerCampo(e.isComposing));
            campo.addEventListener("compositionend", () => this.leerCampo(false));
            campo.addEventListener("keydown", (e) => this.tecla(e));
            campo.addEventListener("focus", () => zona.classList.add("activa"));
            campo.addEventListener("blur", () => zona.classList.remove("activa"));
            for (const tipo of ["copy", "cut"]) {
                campo.addEventListener(tipo, (e) => {
                    const elegido = this.ordenados().map((t) => this.texto.slice(t.desde, t.hasta));
                    e.preventDefault();
                    if (!elegido.join("")) return;
                    e.clipboardData.setData("text/plain", elegido.join("\n"));
                    if (tipo === "cut") this.cambiar("");
                });
            }
            zona.addEventListener("pointerdown", (e) => {
                if (e.button) return;
                e.preventDefault();
                campo.focus({ preventScroll: true });
                const p = this.bajo(e);
                if (e.altKey) this.cursores.push({ ancla: p, punta: p });
                else if (e.shiftKey) this.cursores = [{ ancla: this.cursores.at(-1).ancla, punta: p }];
                else this.cursores = [{ ancla: p, punta: p }];
                this.unir();
                this.dibujar();
                if (e.pointerType !== "mouse") return;
                const arrastrar = (ev) => {
                    this.cursores.at(-1).punta = this.bajo(ev);
                    this.dibujar();
                };
                addEventListener("pointermove", arrastrar);
                addEventListener("pointerup", () => removeEventListener("pointermove", arrastrar), { once: true });
            });
            zona.addEventListener("dblclick", () => {
                this.cursores = [this.cursores.at(-1)];
                this.siguienteIgual();
            });
            addEventListener("resize", () => this.dibujar());
            document.fonts.ready.then(() => this.dibujar());
        }

        /** Atajos del editor. Tab no se captura: así se puede salir con el teclado. */
        tecla(e) {
            if (e.isComposing) return;
            const ctrl = e.ctrlKey || e.metaKey;
            const flecha = /^(Arrow(Left|Right|Up|Down)|Home|End)$/.test(e.key);
            if (ctrl && e.altKey && /^Arrow(Up|Down)$/.test(e.key)) this.otroCursor(e.key === "ArrowUp" ? -1 : 1);
            else if (flecha && !e.altKey) this.mover(e.key, e.shiftKey, ctrl);
            else if (ctrl && !e.altKey && e.key.toLowerCase() === "d") this.siguienteIgual();
            else if (ctrl && !e.altKey && e.key.toLowerCase() === "z") this.deshacer();
            else if (ctrl && !e.altKey && e.key.toLowerCase() === "a") {
                this.cursores = [{ ancla: 0, punta: this.texto.length }];
                this.dibujar();
            } else if (e.key === "Escape") {
                this.cursores = [{ ancla: this.cursores[0].punta, punta: this.cursores[0].punta }];
                this.dibujar();
            } else if (e.key === "Delete") this.borrar(true);
            else return;
            e.preventDefault();
            e.stopPropagation();
        }

        /** Un elemento de una línea de alto, colocado por fila y columna. */
        pieza(clase, linea, columna, largo = 0) {
            const e = document.createElement("i");
            e.className = clase;
            e.style.top = `${linea * this.alto}px`;
            e.style.left = `${this.margen + columna * this.ancho}px`;
            if (largo) e.style.width = `${largo * this.ancho}px`;
            return e;
        }

        dibujar() {
            const [marcas, lineas, cursores] = this.capas;
            // 1. Líneas con colores.
            lineas.replaceChildren(
                ...this.texto.split("\n").map((texto) => {
                    const linea = document.createElement("div");
                    let ultimo = 0;
                    for (const m of texto.matchAll(PARTES)) {
                        const grupo = m.findIndex((x, i) => i && x !== undefined);
                        const desde = m.index + (grupo === 6 ? 1 : 0);
                        const parte = document.createElement("span");
                        parte.className = `c-${CLASES[grupo]}`;
                        parte.textContent = m[grupo];
                        linea.append(texto.slice(ultimo, desde), parte);
                        ultimo = desde + m[grupo].length;
                    }
                    linea.append(texto.slice(ultimo) || "\u200b");
                    return linea;
                })
            );
            // 2. Medidas de la letra: una sola vez por dibujo.
            const estilo = getComputedStyle(this.zona);
            this.alto = parseFloat(estilo.lineHeight);
            this.margen = parseFloat(estilo.paddingLeft);
            const regla = document.createElement("span");
            regla.textContent = "0".repeat(50);
            lineas.firstChild.append(regla);
            this.ancho = regla.getBoundingClientRect().width / 50;
            regla.remove();
            // 3. Selecciones y cursores.
            const nuevasMarcas = [];
            for (const { desde, hasta } of this.ordenados()) {
                if (desde === hasta) continue;
                const [l1, c1] = this.lugar(desde);
                const [l2, c2] = this.lugar(hasta);
                for (let l = l1; l <= l2; l++) {
                    const inicio = l === l1 ? c1 : 0;
                    const fin = l === l2 ? c2 : this.lugar(this.posicion(l, Infinity))[1] + 0.5;
                    if (fin > inicio) nuevasMarcas.push(this.pieza("marca-elegida", l, inicio, fin - inicio));
                }
            }
            marcas.replaceChildren(...nuevasMarcas);
            cursores.replaceChildren(...this.cursores.map((c) => this.pieza("cursor", ...this.lugar(c.punta))));
            const [linea, columna] = this.lugar(this.cursores.at(-1).punta);
            this.campo.style.top = `${linea * this.alto}px`;
            this.campo.style.left = `${this.margen + columna * this.ancho}px`;
            this.alDibujar?.();
        }
    };
})();
