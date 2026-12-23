# Sesión: operación del hotel (2026-12-23)

Pedido de Franco: las 10 mejoras propuestas para Hostelar («hace todas»). Detalle en [OPERACION.md](OPERACION.md).

## Qué se hizo
Seña con Mercado Pago, avisos, calendario con arrastre, iCal, tarifas, reseñas verificadas, limpieza y arreglos, cuenta y
caja con FacturAR, portal del huésped, botón para la web propia. Además: roles Recepción y Limpieza, y pantalla Equipo.

## Decisiones
- La plata va directo a la cuenta de Mercado Pago de cada hotel; Hostelar no intermedia.
- WhatsApp por link, sin API paga. Sincronización por iCal, sin channel manager.
- Las reseñas no se pueden borrar desde el panel.
- Los precios ya reservados no cambian al tocar una tarifa.

## Falta
- Probar con cuentas reales de Mercado Pago, FacturAR, Booking y Airbnb (acá se probó con respuestas simuladas).
- Desplegar: variables nuevas del `.env`, migraciones y cron (deploy/DEPLOY.md, «Actualizar»).
- FacturAR tiene que estar en la versión que reconoce el sistema `hostelar`.
