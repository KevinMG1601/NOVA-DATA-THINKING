# Base de caja y retiros entre arqueos

Propuesta. No está implementada. Hay que confirmar este diseño antes de escribir código.

## Qué hay hoy

- El efectivo que se reporta es solo el de las ventas. `createCash` rechaza una base distinta de cero: «Reporta el efectivo de ventas sin incluir la base de caja.»
- `opening` queda en 0. El recaudo es efectivo + datáfono + transferencias + gastos.
- Un día es la suma de sus arqueos. El supuesto vigente es que el efectivo del arqueo 1 sale de la caja antes del cierre, así que no se cuenta dos veces.
- La sede no tiene un monto de base en el modelo. `branches.treasury_discount_cents` existe solo en SQL y es otra cosa: el descuento de tesorería, no la base.

## Base de caja por sede

Un monto fijo, en centavos, por sede. Lo define un administrador. No entra en el recaudo ni en la diferencia.

Al contar el efectivo, el cajero ve la base aparte («la caja debe tener la base más el efectivo de ventas»). El valor que guarda el arqueo sigue siendo solo el de las ventas. `declared` no cambia.

Si la base cambia, vale para los cuadres nuevos. Los ya enviados conservan la base que estaba vigente, copiada en el cuadre, para que un cambio posterior no mueva diferencias viejas.

## Retiros entre arqueos

Un retiro es la entrega de efectivo de un arqueo a otra persona, antes del cierre. No es un gasto.

Cada retiro guarda:

- el arqueo del que sale;
- el monto en centavos;
- la foto del soporte;
- quién lo recibe (un usuario de la sede);
- la hora del servidor y quién lo registró.

El efectivo retirado ya está dentro del efectivo de ese arqueo. No se suma otra vez al día. El recaudo del arqueo no se resta: el dinero salió, pero se había contado. La suma del día sigue siendo la suma de los arqueos.

El cierre no puede enviarse si el efectivo del arqueo anterior no está cubierto por retiros. Con el supuesto actual, el arqueo 1 sale completo, así que la suma de sus retiros tiene que ser igual a su efectivo. Si más adelante se permite dejar plata en la caja, esa parte no retirada tendría que excluirse de la suma del día para no contarla de nuevo en el cierre. Eso no entra en esta propuesta.

## Fuera de este diseño

Nómina, organización, pedidos y cambiar la fórmula de `declared`. Un retiro no es un gasto y no modifica `expenses`.

## Para confirmar

1. La base es un solo monto por sede, no por cajero ni por jornada.
2. El efectivo guardado en el arqueo sigue siendo solo el de las ventas. La base se muestra y no entra en `declared`.
3. Entre el arqueo 1 y el cierre, el efectivo del primero sale completo mediante uno o más retiros, con foto y quien recibe.
4. Esos retiros no cambian el recaudo ni la suma del día.
