/**
 * La luna de la portada: una esfera cubierta de letras, dibujada en un canvas.
 *
 * Cada fila es una vuelta de texto. La luz viene de un lado según la fase, y los cráteres apagan sus letras. Las
 * letras se dibujan una vez en una lámina (una por letra y brillo) y después solo se copian: son unas 3.000.
 */
(() => {
    const MC = (globalThis.MC ??= {});
    const BRILLOS = 9;
    const INCLINACION = -0.32;
    /** Cráteres: longitud, latitud y radio en radianes. */
    const CRATERES = [
        [-0.5, -0.4, 0.3],
        [0.35, 0.1, 0.36],
        [-0.15, 0.55, 0.24],
        [0.9, -0.5, 0.26],
        [-1.2, 0.15, 0.24],
        [1.4, 0.5, 0.32],
        [2.2, -0.2, 0.36],
        [2.9, 0.4, 0.26],
        [-2.2, -0.45, 0.32],
        [-1.8, 0.6, 0.22],
        [0.2, -0.85, 0.2],
    ];

    /** Mezcla de dos colores «#rrggbb». */
    function mezclar(a, b, t) {
        const canal = (c, i) => parseInt(c.slice(i, i + 2), 16);
        return `rgb(${[1, 3, 5].map((i) => Math.round(canal(a, i) + (canal(b, i) - canal(a, i)) * t)).join()})`;
    }

    MC.Luna = class {
        constructor(lienzo, texto, fase) {
            this.lienzo = lienzo;
            this.pincel = lienzo.getContext("2d");
            this.texto = [...texto.replace(/\s+/g, "")];
            this.fase = fase;
            this.giro = 0;
            this.estallido = 0;
            this.puntero = null;
            this.medir();
        }

        /** Recalcula tamaños y filas. El lugar de la luna lo dan las variables CSS --x, --y y --r. */
        medir() {
            const caja = this.lienzo.getBoundingClientRect();
            const estilo = getComputedStyle(this.lienzo);
            const de = (nombre) => parseFloat(estilo.getPropertyValue(nombre));
            this.escala = Math.min(devicePixelRatio || 1, 2);
            this.lienzo.width = caja.width * this.escala;
            this.lienzo.height = caja.height * this.escala;
            this.r = Math.max(110, Math.min((caja.width * de("--r")) / 100, caja.height * 0.43));
            this.x = (caja.width * de("--x")) / 100;
            this.y = (caja.height * de("--y")) / 100;
            this.celda = Math.max(8, this.r / 27);
            this.color();
            this.armar();
        }

        /** Reparte las letras en filas y calcula lo que no cambia de cada una. */
        armar() {
            const antes = this.escritas ?? [];
            const alto = this.celda * 1.5;
            const cantidad = Math.floor((this.r * 2) / alto);
            let i = 0;
            this.filas = Array.from({ length: cantidad }, (_, f) => {
                const v = ((f + 0.5) / cantidad) * 2 - 1;
                const radio = Math.sqrt(1 - v * v);
                const largo = Math.max(6, Math.round((2 * Math.PI * radio * this.r) / this.celda));
                const latitud = Math.asin(v);
                const letras = Array.from({ length: largo }, (_, k) => {
                    const longitud = (k / largo) * 2 * Math.PI;
                    let relieve = 1;
                    for (const [lon, lat, tam] of CRATERES) {
                        const d = Math.acos(
                            Math.min(
                                1,
                                Math.sin(latitud) * Math.sin(lat) + radio * Math.cos(lat) * Math.cos(longitud - lon)
                            )
                        );
                        if (d < tam) relieve = d > tam * 0.8 ? 1.25 : 0.28;
                    }
                    return {
                        letra: this.texto[i++ % this.texto.length],
                        longitud,
                        relieve,
                        azar: Math.random(),
                        luz: 0,
                    };
                });
                return { v, radio, letras };
            });
            // Lo que ya escribió la persona se queda, aunque la ventana cambie de tamaño.
            this.escritas = [];
            for (const e of antes) this.poner(this.libre(), e, 1);
        }

        /** Colores del tema: la lámina se rehace. */
        color() {
            const estilo = getComputedStyle(document.documentElement);
            const de = (n) => estilo.getPropertyValue(`--${n}`).trim();
            const [fondo, tenue, acento, brillante] = ["fondo", "tenue", "acento", "brillante"].map(de);
            this.tonos = Array.from({ length: BRILLOS }, (_, i) => {
                const t = i / (BRILLOS - 1);
                return t < 0.5
                    ? mezclar(mezclarHex(fondo, tenue, 0.3), acento, t * 1.5)
                    : mezclar(acento, brillante, t * 2 - 1);
            });
            this.lugares = new Map();
            this.lamina = document.createElement("canvas");
            this.lado = Math.ceil(this.celda * 1.7 * this.escala);
            this.lamina.width = this.lado * 200;
            this.lamina.height = this.lado * BRILLOS;
            this.tinta = this.lamina.getContext("2d");
            this.tinta.font = `600 ${this.celda * 1.45 * this.escala}px Recursive, Consolas, monospace`;
            this.tinta.textAlign = "center";
            this.tinta.textBaseline = "middle";
        }

        /** Columna de una letra en la lámina; la dibuja la primera vez. */
        columna(letra) {
            let c = this.lugares.get(letra);
            if (c === undefined) {
                c = this.lugares.size % 200;
                this.lugares.set(letra, c);
                this.tinta.clearRect(c * this.lado, 0, this.lado, this.lamina.height);
                this.tonos.forEach((tono, i) => {
                    this.tinta.fillStyle = tono;
                    this.tinta.fillText(letra, (c + 0.5) * this.lado, (i + 0.5) * this.lado);
                });
            }
            return c;
        }

        /** Dirección del sol: con fase 0 está detrás y con fase 1, de frente. */
        sol() {
            const angulo = Math.acos(Math.max(-1, Math.min(1, this.fase * 2 - 1)));
            return [-Math.sin(angulo), Math.cos(angulo)];
        }

        /** Lugar en el canvas de una letra de la esfera. */
        donde(fila, letra) {
            const a = letra.longitud + this.giro;
            const x = Math.sin(a) * fila.radio * this.r;
            const y = fila.v * this.r;
            const [c, s] = [Math.cos(INCLINACION), Math.sin(INCLINACION)];
            return [this.x + x * c - y * s, this.y + x * s + y * c, Math.cos(a) * fila.radio];
        }

        /** Un sitio visible y todavía a oscuras para una letra nueva, cerca del borde de la luz. */
        libre() {
            const [sx, sz] = this.sol();
            let mejor;
            for (let i = 0; i < 60; i++) {
                const fila = this.filas[Math.floor(Math.random() * this.filas.length)];
                const letra = fila.letras[Math.floor(Math.random() * fila.letras.length)];
                const a = letra.longitud + this.giro;
                const z = Math.cos(a) * fila.radio;
                if (z < 0.3 || letra.escrita) continue;
                const luz = Math.sin(a) * fila.radio * sx + z * sz;
                const puntaje = Math.abs(luz + 0.12) + Math.random() * 0.15;
                if (!mejor || puntaje < mejor.puntaje) mejor = { fila, letra, puntaje };
            }
            return mejor ?? { fila: this.filas[0], letra: this.filas[0].letras[0] };
        }

        /** Deja una letra escrita por la persona en su sitio. */
        poner(sitio, letra, luz = 3) {
            Object.assign(sitio.letra, { letra, escrita: true, luz });
            this.escritas.push(letra);
            if (this.escritas.length > 400) this.escritas.shift();
        }

        dibujar(dt = 0) {
            const { pincel: p, escala, r } = this;
            const [sx, sz] = this.sol();
            const [c, s] = [Math.cos(INCLINACION), Math.sin(INCLINACION)];
            p.setTransform(1, 0, 0, 1, 0, 0);
            p.clearRect(0, 0, this.lienzo.width, this.lienzo.height);
            const tam = this.celda * 1.7;
            for (const fila of this.filas) {
                for (const l of fila.letras) {
                    // 1. Solo la mitad de adelante, salvo que la luna esté estallando.
                    const a = l.longitud + this.giro;
                    const z = Math.cos(a) * fila.radio;
                    if (z < 0.02) continue;
                    const lado = Math.sin(a) * fila.radio;

                    // 2. Brillo: sol, relieve y destello de lo recién escrito.
                    const luz = Math.max(0, Math.min(1, (lado * sx + z * sz) * 1.7 + 0.08));
                    let brillo = 0.04 + luz * 0.72 * l.relieve;
                    if (l.escrita) brillo = Math.max(brillo, 0.62) + l.luz * 0.4;
                    if (l.luz > 0) l.luz = Math.max(0, l.luz - dt * 1.5);
                    const tono = Math.max(0, Math.min(BRILLOS - 1, Math.round(brillo * (BRILLOS - 1))));

                    // 3. Lugar, con el empujón del puntero y el estallido.
                    const y0 = fila.v * r;
                    let x = this.x + lado * r * c - y0 * s;
                    let y = this.y + lado * r * s + y0 * c;
                    if (this.puntero) {
                        const [dx, dy] = [x - this.puntero[0], y - this.puntero[1]];
                        const d = Math.hypot(dx, dy) || 1;
                        if (d < 90) {
                            const empuje = (1 - d / 90) ** 2 * 34;
                            x += (dx / d) * empuje;
                            y += (dy / d) * empuje;
                        }
                    }
                    if (this.estallido) {
                        const fuerza = this.estallido * (0.4 + l.azar * 2.2);
                        x += (x - this.x) * fuerza;
                        y += (y - this.y) * fuerza;
                    }

                    // 4. Las letras se angostan hacia el borde de la esfera.
                    const ancho = tam * Math.min(1, 0.25 + z / Math.max(0.2, fila.radio));
                    p.setTransform(escala * c, escala * s, -escala * s, escala * c, x * escala, y * escala);
                    p.drawImage(
                        this.lamina,
                        this.columna(l.letra) * this.lado,
                        tono * this.lado,
                        this.lado,
                        this.lado,
                        -ancho / 2,
                        -tam / 2,
                        ancho,
                        tam
                    );
                }
            }
        }
    };

    /** Igual que `mezclar`, pero devuelve «#rrggbb» para poder mezclar de nuevo. */
    function mezclarHex(a, b, t) {
        const partes = mezclar(a, b, t).match(/\d+/g);
        return `#${partes.map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`;
    }
})();
