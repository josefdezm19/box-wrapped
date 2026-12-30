# Mi año en el box

Diario de entrenamientos para el móvil, con resumen anual en tarjetas para stories.

- `docs/`: la web que se publica (GitHub Pages).
- `src/cuenta.js`: acceso con Google y guardado en Firestore. Tras cambiarlo: `npm install && npm run build`.
- `firestore.rules`: reglas de seguridad. Copiarlas en la consola de Firebase si cambian.

`docs/config.js` contiene identificadores públicos de Firebase, no contraseñas. Cada persona solo puede leer y escribir sus propios entrenos.
