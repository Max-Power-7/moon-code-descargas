# Moon Code

Editor de código **nativo para Windows**, escrito en Rust. Un solo `.exe`, sin instalación y sin extensiones que agregar.

> **Versión temprana.** Todavía no tiene autocompletado, formateo con Prettier ni acciones de Git. Este repositorio solo publica las versiones compiladas y su página; el código fuente es privado.

**[Página de presentación](https://max-power-7.github.io/moon-code-descargas/)** · **[Descargar la última versión](../../releases/latest)**

![Moon Code con un componente de React, el árbol de archivos y la terminal](docs/imagenes/editor.webp)

## Descargar

1. Entra a [**Releases**](../../releases/latest) y descarga `MoonCode.exe` (Windows 10 u 11 de 64 bits).
2. Ábrelo. Como todavía no lleva firma digital, Windows puede mostrar un aviso: elige «Más información» y «Ejecutar de todas formas».
3. Abre una carpeta con `Ctrl+K Ctrl+O`.

Si tienes VSCode, la primera vez trae su letra, su tema y sus atajos. Los ajustes y la sesión quedan en `%APPDATA%\MoonCode\`.

## Qué hace

- **Editor:** varios cursores, plegado, minimapa, buscar y reemplazar en el archivo, comentarios destacados, pares y sangrías de colores.
- **203 lenguajes coloreados**, incluidos Astro, TSX, Python y Handlebars.
- **Carpetas:** varias a la vez, con la rama y los cambios de Git en el árbol y en el margen.
- **Búsqueda** en todos los archivos, ir a un archivo (`Ctrl+P`) y paleta de comandos (`Ctrl+Shift+P`).
- **Terminal integrada** con Git Bash, PowerShell o cmd.
- **Paneles** que se dividen arrastrando pestañas y vista previa de Markdown.
- **20 temas** de interfaz y 11 para el código.
- **Sesión:** al volver a abrirlo está todo como lo dejaste, también los textos sin guardar.

## Créditos

Idea y desarrollo: [Jean Paul Luna Flores](https://portafolio-jean-paul.onrender.com/). Creado con Claude Code · Claude Opus 5.6 (Anthropic).
