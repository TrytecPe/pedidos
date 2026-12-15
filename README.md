# Trytec Pedidos

Pedidos desde la mesa con un toque NFC. El cliente toca el sticker de su mesa, ve la carta y pide; cada plato llega al instante a la pantalla de cocina o de barra.

- **Cliente:** `#mesa/5` (este es el link que se graba en el sticker de cada mesa).
- **Personal:** `#cocina` · `#barra` · `#caja` · `#carta`.

## Cómo funciona
- La página (`index.html`, `styles.css`, `app.js`) está en GitHub Pages.
- El servidor (`api/`) es un Worker de Cloudflare con un Durable Object por restaurante: guarda carta, mesas y pedidos, y los reparte en tiempo real por WebSocket.
- Publicar el servidor: `cd api` y `npx wrangler deploy`.

Restaurante ficticio de ejemplo («La Ola Cevichería»). Las pantallas del personal aún no tienen contraseña.
