/** Pone el tema guardado antes de dibujar la página, para que no parpadee. */
(() => {
    const raiz = document.documentElement;
    raiz.classList.add("js");
    let guardado = null;
    try {
        guardado = localStorage.getItem("moon-code:tema");
    } catch {
        // Sin almacenamiento, la página usa el tema del sistema.
    }
    const claro = matchMedia("(prefers-color-scheme: light)").matches;
    raiz.dataset.tema = guardado ?? (claro ? "papel" : "ristretto");
})();
