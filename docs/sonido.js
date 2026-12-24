/**
 * Sonidos hechos al momento con Web Audio, siempre como respuesta a algo que hace la persona. No hay música.
 * `MC.sonar(nombre)` acepta: tecla, llegada, elegir, plegar, tema y llena.
 */
(() => {
    const MC = (globalThis.MC ??= {});
    const ESCALA = [0, 2, 4, 7, 9];
    let contexto, salida, ruido;
    let paso = 0;
    MC.conSonido = true;

    /** Crea el audio en el primer uso; los navegadores no lo permiten antes de un gesto. */
    function preparar() {
        if (!contexto) {
            contexto = new AudioContext();
            salida = contexto.createGain();
            salida.gain.value = 0.4;
            salida.connect(contexto.createDynamicsCompressor()).connect(contexto.destination);
            ruido = contexto.createBuffer(1, contexto.sampleRate / 4, contexto.sampleRate);
            const datos = ruido.getChannelData(0);
            for (let i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1;
        }
        if (contexto.state === "suspended") contexto.resume();
        return contexto.currentTime;
    }

    /** Nota con ataque corto y caída; pasa por la salida general. */
    function nota(t, frecuencia, duracion, volumen, tipo = "sine") {
        const oscilador = contexto.createOscillator();
        const ganancia = contexto.createGain();
        oscilador.type = tipo;
        oscilador.frequency.value = frecuencia;
        ganancia.gain.setValueAtTime(0.0001, t);
        ganancia.gain.exponentialRampToValueAtTime(volumen, t + 0.006);
        ganancia.gain.exponentialRampToValueAtTime(0.0001, t + duracion);
        oscilador.connect(ganancia).connect(salida);
        oscilador.start(t);
        oscilador.stop(t + duracion + 0.02);
    }

    /** Golpe de ruido filtrado: el plástico de una tecla. */
    function golpe(t, frecuencia, volumen) {
        const fuente = contexto.createBufferSource();
        const filtro = contexto.createBiquadFilter();
        const ganancia = contexto.createGain();
        fuente.buffer = ruido;
        filtro.type = "bandpass";
        filtro.frequency.value = frecuencia;
        ganancia.gain.setValueAtTime(volumen, t);
        ganancia.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        fuente.connect(filtro).connect(ganancia).connect(salida);
        fuente.start(t, Math.random() * 0.15, 0.06);
    }

    const grado = (n) => 330 * 2 ** ((ESCALA[n % 5] + 12 * Math.floor(n / 5)) / 12);

    const SONIDOS = {
        tecla: (t) => golpe(t, 1500 + Math.random() * 900, 0.35),
        // Las llegadas suben por la escala: varios cursores suenan como un arpegio.
        llegada: (t) => nota(t, grado(paso++ % 10), 0.5, 0.09),
        elegir: (t) => nota(t, 520, 0.12, 0.12, "triangle"),
        plegar: (t) => nota(t, 260, 0.14, 0.14, "triangle"),
        tema: (t) => [0, 2, 4].forEach((g, i) => nota(t + i * 0.05, grado(g + 3), 0.6, 0.08)),
        llena: (t) => [0, 2, 3, 5, 7, 9, 12].forEach((g, i) => nota(t + i * 0.09, grado(g), 1.8, 0.12)),
    };

    /** Suena solo si está encendido y ya hubo un gesto de la persona. */
    MC.sonar = (nombre) => {
        if (!MC.conSonido || !navigator.userActivation?.hasBeenActive) return;
        SONIDOS[nombre](preparar());
    };
})();
