# Ruta para reemplazar un POS gastronómico

Este plan sirve para desarrollar Paneto sin acceso a la cuenta de Fudo de Panetto. La aplicación puede prepararse como un POS independiente; la equivalencia con la operación concreta de Panetto solo se confirma cuando el restaurante revise los flujos y datos.

## Estado actual

- La demo local muestra carta, pedidos, cocina, salón, reparto y administración con datos de ejemplo.
- La carta de Panetto es una copia pública fija; no se sincroniza con Fudo.
- Los pedidos de la demo se guardan en el navegador.
- El proyecto tiene rutas y lógica para una instancia propia de Supabase, pero la configuración, permisos y flujos reales deben validarse en una instancia aislada.
- El pago online todavía no está desplegado; la carga de imágenes desde Supabase Storage tampoco está configurada.
- Los seeds antiguos contienen inventario y recetas ficticias. Están marcados como datos de desarrollo y no deben usarse en producción.
- Se preparó una [guía de descubrimiento](descubrimiento-panetto.md) para completar cuando Panetto pueda participar.

## Trabajo que se puede avanzar sin acceso a Panetto

### 1. Definir un alcance base de POS

Documentar qué debe soportar cualquier restaurante: mesa, mostrador, retiro, delivery, variantes y extras, descuentos, pagos, cierre de caja, cocina, permisos, stock y reportes. Marcar qué funciones están implementadas, cuáles son demo y cuáles faltan.

**Listo cuando:** cada función tiene flujo esperado y criterio de aceptación, sin presentar la demo como operación real.

### 2. Separar datos de demostración y datos de producción

Los seeds ya están en `supabase/demo/`, el README los identifica como datos de desarrollo y ambos abortan salvo que se habiliten explícitamente con `app.allow_demo_seed`. Falta documentar y automatizar una instalación vacía de producción.

**Listo cuando:** una instalación nueva no recibe productos, recetas ni stock falsos y el alta de producción no requiere copiar scripts de demo.

### 3. Preparar alta e importación de restaurantes

Permitir configurar restaurante, moneda, horarios, sucursales, usuarios, mesas, productos y opciones. Crear plantillas CSV con validación para importar carta, precios, categorías, modificadores, recetas y existencias iniciales.

**Listo cuando:** un restaurante de prueba se configura desde la app y se puede repetir la carga sin duplicar datos.

### 4. Completar pedidos y caja

Cubrir creación, cambios, cancelaciones, descuentos, propinas, cuenta dividida, métodos de pago, devolución y cierre de turno. Mantener un registro de quién hizo cada acción.

**Listo cuando:** se puede reconstruir cada venta desde apertura hasta cierre y conciliar los pagos.

### 5. Completar cocina e inventario

Validar comandas, asignaciones y estados en pantallas reales. Añadir recetas, compras, ajustes, desperdicios y conteos físicos como flujos configurables; usar datos ficticios solo en la demo.

**Listo cuando:** los cambios de pedidos y stock quedan registrados de forma consistente en la base.

### 6. Resolver pagos, comprobantes y dispositivos

Diseñar la integración con un proveedor de pagos, el flujo fiscal que corresponda en Argentina, y las impresoras o pantallas de cocina que se decida soportar. Probar errores, reintentos, anulaciones y devoluciones.

**Listo cuando:** el flujo funciona con cuentas y equipos de prueba, sin secretos guardados en el navegador.

### 7. Endurecer y operar el servicio

Validar permisos del backend, copias de seguridad y restauración, logs, monitoreo, límites de pedidos, manejo de cortes de internet y procedimiento de soporte.

**Listo cuando:** una instancia de prueba puede recuperarse y el personal tiene un procedimiento ante incidentes.

### 8. Probar la demo de venta

Recorrer pedidos de mesa y delivery, cocina, caja, inventario, permisos, reportes y fallos. Mantener el catálogo público de Panetto etiquetado como referencia.

**Listo cuando:** la demo completa puede presentarse sin afirmar que usa datos o credenciales reales de Panetto.

## Trabajo que requiere participación del restaurante

1. Confirmar qué funciones de Fudo usan y cuáles son imprescindibles.
2. Compartir exportaciones autorizadas y datos validados de carta, recetas, stock y usuarios.
3. Definir facturación, pagos, impresoras, integraciones y permisos de la cuenta real.
4. Revisar una matriz de equivalencias y aprobar el alcance del piloto.
5. Operar en paralelo, comparar ventas y existencias, y aprobar el corte.
6. Migrar los datos acordados y cancelar Fudo solo después de aceptar el nuevo flujo.

Sin esos pasos se puede terminar un producto genérico, pero no comprobar que reemplaza la configuración específica de Panetto ni calcular su ahorro real.
