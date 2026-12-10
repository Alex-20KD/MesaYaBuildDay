# MesaYa 🍽️

**El menú que toma tu pedido.** El cliente escanea un QR en su mesa, pide desde el móvil y la cocina recibe la comanda en tiempo real.

- **Demo:** https://mesaya-brown.vercel.app
- **Menú (mesa 1):** https://mesaya-brown.vercel.app/menu.html?mesa=1
- **Cocina:** https://mesaya-brown.vercel.app/kitchen.html

## Demo en 30 segundos

1. Abre el menú en el móvil: `menu.html?mesa=1`
2. Escribe tu nombre, agrega platos y envía el pedido.
3. Abre la cocina en otra pantalla: `kitchen.html`
4. Entra con las credenciales demo:
   - **Email:** `cocina@mesaya.app`
   - **Password:** `mesaya2026`
5. Cambia el estado de la comanda y mira cómo el cliente se actualiza solo.

## Stack

- **Frontend:** HTML + CSS + JavaScript vanilla, sin build step. Desplegado en Vercel.
- **Backend:** Supabase (Postgres + RLS + Auth + Realtime + Storage).
- **Sin servidor propio:** el navegador habla directo con la API de Supabase usando la `anon key`; la seguridad la aplica RLS.

## Estructura

```
.
├── web/                     # Landing + app cliente + cocina (lo que se despliega)
│   ├── index.html           # Landing
│   ├── menu.html            # Experiencia del cliente
│   ├── kitchen.html         # Tablero de cocina
│   └── assets/
│       ├── css/styles.css
│       └── js/{config,core,landing,menu,kitchen}.js
├── supabase/                # Configuración del proyecto Supabase CLI
│   └── config.jsonc
└── README.md
```

## Modelo de datos

- `restaurants`, `staff`, `categories`, `menu_items`, `restaurant_tables`
- `orders`, `order_items`, `order_events`
- Vista `order_totals`, funciones `place_order`, `get_order_status`, `set_order_status`
- Buckets públicos: `menu-images` y `restaurant-assets`

## Desarrollo local

```bash
cd web
python3 -m http.server 8080
# abre http://localhost:8080
```

## Deploy

```bash
cd web
vercel --prod
```

## Seguridad

- La `anon key` es pública por diseño; la `service_role` **nunca** se usa en el frontend.
- RLS activo en todas las tablas.
- Los pedidos se crean solo por el RPC `place_order`, que calcula precios en el servidor.
- El cliente consulta su pedido por `get_order_status` con un UUID no adivinable.
