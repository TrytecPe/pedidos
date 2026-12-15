# Trytec Pedidos

Pedidos desde la mesa con un toque NFC. El cliente toca el sticker de su mesa, ve la carta y pide; cada plato llega al instante a la pantalla de cocina o de barra.

- **Cliente:** `#mesa/5` (este es el link que se graba en el sticker de cada mesa).
- **Personal:** `#cocina` · `#barra` · `#caja` · `#carta`.

## Cómo funciona
- La página (`index.html`, `styles.css`, `app.js`) está en GitHub Pages.
- El servidor (`api/`) es un Worker de Cloudflare con un Durable Object por restaurante: guarda carta, mesas y pedidos, y los reparte en tiempo real por WebSocket.
- Publicar el servidor: `cd api` y `npx wrangler deploy`.

- **Panel de Trytec:** `admin.html`. Solo el dueño de Trytec (clave secreta `ADMIN_CLAVE` en Cloudflare) crea restaurantes, cambia su contraseña, los pausa o los borra.
- Cada restaurante tiene su código en el link: `?r=codigo#mesa/5`. El personal entra con la contraseña que le da Trytec; el cliente solo ve la carta y los pedidos de su mesa.
