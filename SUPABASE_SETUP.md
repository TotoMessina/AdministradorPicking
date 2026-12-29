# Supabase: instalación y actualización desde schema

El instalador completo es **[supabase/schema.sql](supabase/schema.sql)**. Contiene las **55 migraciones actuales**, en orden de nombre completo, y registra cada una en `retail_private.schema_migrations`. Para la instalación ya conciliada hasta la 003, también está disponible la [actualización en archivos individuales](#actualización-individual-después-de-conciliar-34-migraciones), con el mismo historial. Una instalación manual con historial desalineado requiere primero la conciliación específica descrita abajo.

## Proyecto y alcance

El proyecto de AdministradorKiosco documentado en este repositorio es **lkahqqsduatkhxruiolo**. Confirmar el destino en el [SQL Editor](https://supabase.com/dashboard/project/lkahqqsduatkhxruiolo/sql/new); no ejecutar sobre FilmTracker ni sobre otro proyecto. El SQL no puede comprobar por sí mismo el identificador que muestra el dashboard.

Schema incluye tablas, RLS, funciones, buckets y ajustes de datos de las migraciones. No conecta desde la app ni requiere copiar claves privadas. Quedan fuera:

- `supabase/maintenance/`: diagnóstico y reparación manual, incluidos scripts destructivos para otro proyecto.
- `supabase/updates/`: paquetes generados por paso como alternativa al instalador completo; no son migraciones nuevas ni se incluyen otra vez dentro de schema.
- `supabase/tests/`: datos y comprobaciones de prueba, no instalación.
- `supabase/push-schedule.sql`: requiere desplegar `push-dispatch` y configurar Vault; ver [PUSH_SETUP.md](PUSH_SETUP.md).

## Base actual: migraciones manuales ya ejecutadas

El responsable confirmó el **23/10/2026** que ejecutó todos los SQL actuales. Por eso el baseline del archivo queda fijado en **`202610230002_ingredients_and_composition_costs.sql`**.

Al ejecutar schema en una base retail existente sin su historial, registra como **`adopted`** los 30 archivos hasta ese punto, **sin volver a ejecutarlos**. Las migraciones posteriores de tickets/billetes, depósito opcional, alta atómica de combos, campos de facturación (`202610260003_billing_fields.sql`), árbol de listas (`202610260004_price_list_tree.sql`) y posteriores se aplican como pendientes, incluida Principal por porcentaje (`202610270002_primary_product_markup.sql`). No se aplicaron remotamente durante su preparación. La fecha de adopción no es la fecha histórica de ejecución. No se deduce el estado remoto por tener productos o una columna; tampoco se certifica que los cuerpos instalados coincidan con el repositorio.

Este baseline es una declaración para esa instalación confirmada. **Para otro entorno cuya instalación no esté confirmada, vaciar o corregir `retail.schema_baseline` antes de ejecutar.** Una base existente sin historial y sin baseline se detiene sin aplicar migraciones. La presencia de las nueve tablas base es una comprobación mínima adicional, no una auditoría de todos los objetos.

Si faltan migraciones intermedias o hubo una ejecución fallida, no declarar como completo un prefijo que no lo está. Revisar [el inventario de solo lectura](supabase/maintenance/check_kiosco_installation.sql), las definiciones y el historial real; ese inventario es parcial y no prueba la aplicación de todas las funciones/permisos. Resolver instalaciones parciales por separado, sin borrar tablas ni ignorar errores.

## Ejecutar el archivo completo

1. Hacer una [copia de seguridad](docs/respaldos.md) del entorno antes de aplicar cambios pendientes y confirmar proyecto/baseline.
2. Abrir `supabase/schema.sql`, copiar **todo** y ejecutar una sola vez en el SQL Editor con la cuenta administrativa del proyecto.
3. Revisar errores y el resultado final: `filename`, `origin` y `registered_at`. Un error revierte la transacción completa, incluido su historial; no continuar ejecutando fragmentos.
4. Actualizar la app y el catálogo en los dispositivos una vez confirmada la instalación.

En una **base nueva de Supabase**, sin objetos retail, el archivo ejecuta las 45 migraciones y registra `origin=schema`; el baseline de adopción no omite nada en ese caso. Se requieren los servicios habituales de Supabase Auth/Storage.

El depósito se instala **apagado** para todos los comercios, sin redistribuir existencias. La activación es posterior y voluntaria desde Mi comercio. El total sigue en productos; los balances y movimientos se protegen con RLS/RPC y un trigger de disponibilidad. No modifica las transferencias entre sucursales. Ver [alcance, permisos y pruebas](docs/productos-y-stock.md#deposito-opcional). Instalar SQL no certifica la operación offline, la concurrencia ni los permisos: validar en un entorno de prueba antes de usarlo.

En una **base con historial de schema**, comprueba nombres, orden y SHA-256 de los archivos registrados, y ejecuta solo los posteriores pendientes. Repetirlo sin archivos nuevos no vuelve a hacer backfills, renombrados o altas predeterminadas. Si hay checksums distintos, huecos o entradas desconocidas, se detiene. No es un reparador de objetos borrados o alterados manualmente después de instalar.

Manifiesto, comprobaciones y migraciones corren en **un único bloque `DO` atómico**, que toma un bloqueo para serializar ejecuciones concurrentes de este mismo instalador. Un error revierte todos los cambios de ese bloque, incluido el historial; no hay commits entre migraciones. El `SELECT` final solo muestra metadatos persistidos. Esto no coordina ejecuciones individuales por otros mecanismos: no combinar instalaciones simultáneas.

## Actualización individual después de conciliar 34 migraciones

Se prepararon siete archivos en `supabase/updates/`, con un paso por consulta. Esto reduce el SQL enviado en cada consulta, pero no demuestra que el tamaño causara `Failed to fetch`: si ni `select 1` responde, resolver primero la comunicación con el dashboard.

Estos paquetes requieren que el historial ya tenga registradas todas las migraciones hasta `202610260003_billing_fields.sql` (34 entradas), mediante la conciliación o una instalación normal. **No volver a ejecutar los archivos originales de migrations para este recorrido:** los paquetes conservan las fuentes, normalizan CRLF, validan dependencias y registran el checksum en la misma operación que aplica el cambio.

En el SQL Editor de AdministradorKiosco, ejecutar **un archivo completo por vez**, en este orden. Si la sesión está abortada (`25P02`), ejecutar primero `ROLLBACK;`. Esperar el resultado antes de abrir el siguiente:

| Orden | Archivo preparado | Cambio | Total esperado si se parte de 34 |
| --- | --- | --- | --- |
| 1 | [202610260004_price_list_tree.sql](supabase/updates/202610260004_price_list_tree.sql) | Árbol de listas y cálculo de precios heredados | 35 |
| 2 | [202610260005_delete_price_lists.sql](supabase/updates/202610260005_delete_price_lists.sql) | Eliminación de listas con conservación de historial | 36 |
| 3 | [202610260006_billing_update_robustness.sql](supabase/updates/202610260006_billing_update_robustness.sql) | Corrección de firma de la función de facturación | 37 |
| 4 | [202610270001_store_billing_credentials.sql](supabase/updates/202610270001_store_billing_credentials.sql) | Almacenamiento privado de credenciales fiscales por comercio | 38 |
| 5 | [202610270002_primary_product_markup.sql](supabase/updates/202610270002_primary_product_markup.sql) | Principal global, porcentaje por producto y recálculo de listas existentes | 39 |
| 6 | [202610270003_suppliers.sql](supabase/updates/202610270003_suppliers.sql) | Proveedores por comercio con su descuento; no modifica productos, costos ni alias | 40 |
| 7 | [202610270004_cost_price_lists.sql](supabase/updates/202610270004_cost_price_lists.sql) | Vuelve a permitir listas nuevas desde Costo (Costo +X%); no modifica listas, precios ni asignaciones existentes | 41 |
| 8 | [202610270005_supplier_invoice_formats.sql](supabase/updates/202610270005_supplier_invoice_formats.sql) | Memoria del formato de factura por proveedor (lectura sin IA); tabla nueva, no modifica proveedores, alias, productos ni costos | 42 |
| 9 | [202610280001_supplier_alias_usage_repair.sql](supabase/updates/202610280001_supplier_alias_usage_repair.sql) | Repara la memoria de alias cuando `202610200002_supplier_alias_usage.sql` quedó registrada sin efecto (función de 6 parámetros, error «Falta instalar la base de datos» al compartir vínculos). Idempotente; no modifica alias guardados | 43 |
| 10 | [202610280002_location_funds.sql](supabase/updates/202610280002_location_funds.sql) | Fondos e historial por ubicación; permiso explícito `manage_funds`, sin tocar turnos | 44 |
| 11 | [202610280003_location_inventory.sql](supabase/updates/202610280003_location_inventory.sql) | Inventario por sucursal optativo, distribución inicial explícita y traslados reales; total físico conservado | 45 |

**Si se ejecutó a mano una fuente de `migrations/`** (por ejemplo, existe `retail_supplier_invoice_formats` pero el historial termina antes de `202610270005`), el paquete correspondiente fallará porque el objeto ya existe. Comprobar primero con la consulta de historial. Si la 005 no está registrada y la tabla está vacía, retirar solo esos objetos con este bloque, que se detiene si hay datos o registro, y seguir con los paquetes en orden:

```sql
do $cleanup$
begin
  if exists(select 1 from retail_private.schema_migrations where filename = '202610270005_supplier_invoice_formats.sql') then
    raise exception '202610270005 está registrada: no retirar sus objetos';
  end if;
  if exists(select 1 from public.retail_supplier_invoice_formats) then
    raise exception 'Hay formatos guardados: no retirar la tabla';
  end if;
  drop function if exists public.retail_save_supplier_invoice_format(uuid,text,jsonb,integer,boolean);
  drop function if exists public.retail_delete_supplier_invoice_format(uuid,text);
  drop table public.retail_supplier_invoice_formats;
end $cleanup$;
```

Cada archivo incluye su manifiesto JSON en un solo `DO`, sin tablas temporales. Toma el mismo bloqueo que schema (espera máxima de bloqueo de 10 segundos), rechaza checksums distintos, entradas desconocidas, huecos o dependencias faltantes. **Si el archivo ya está registrado con el mismo checksum, lo omite**, incluso si el intento anterior perdió su respuesta. No adopta migraciones ni amplía el baseline. El `SELECT` final devuelve cantidad y última migración; si la instalación ya tiene las 43, permanecerá en 43 en cada paso.

Cada archivo confirma su propia transacción: si falla el segundo, el primero sigue registrado y el segundo no. No continuar con el siguiente hasta resolver el error. Tras perder una respuesta, consultar el historial antes de repetir; no ejecutar varios paquetes en paralelo ni mezclarlos con schema. Al terminar, el instalador completo también reconocerá estos pasos y no volverá a ejecutarlos. Completar el recorrido antes de usar las funciones nuevas.

Para regenerarlos desde las mismas fuentes: `node scripts/generate-schema.mjs --individual-updates`. Este comando solo empaqueta archivos locales. La frontera de esta actualización es la 003 ya conciliada; agregar una migración no amplía el baseline. No editar los paquetes ni las migraciones históricas para resolver un error de checksum.

Verificaciones ejecutadas: lectura de fuentes/dependencias y generación local de los once paquetes. La app pasó `npx tsc --noEmit -p tsconfig.app.json` tras integrar el porcentaje por producto. No se ejecutaron SQL remoto, builds ni otras pruebas automatizadas; TypeScript no valida estos paquetes SQL. Pendiente manual: comprobar conteos 35 → 36 → 37 → 38 → 39 (o salto de pasos ya aplicados), reejecución sin duplicados, validaciones de permisos y funcionamiento del backend. Guía en **http://localhost:3001/**, con datos de prueba: editar un porcentaje y recargar (persiste), cobrar con lista derivada y pago mixto (precio correcto y un ticket), eliminar una lista sin derivadas (conserva ventas) e intentar eliminar otra con derivadas (se bloquea). Consultar un cierre anterior (conserva conteo y billetes). No crear ventas ficticias en producción.

### Error: retail_schema_manifest no existe

`retail_schema_manifest` era una tabla temporal del instalador anterior, distinta del manifiesto temporal que usaba la recuperación. El error `42P01` indica que no estaba disponible al consultarla; puede ocurrir al ejecutar fragmentos, finalizar su transacción o cambiar de sesión. El mensaje aislado no confirma cuál fue el caso.

El schema actual **no crea ni consulta esa tabla**. El manifiesto JSON y todos los pasos se encuentran dentro del mismo `DO`, sin necesitar una tabla ni conservarla entre sentencias o sesiones. Se mantienen el baseline fijo, la validación de nombres/orden/SHA-256, los permisos del historial, la normalización CRLF y las comprobaciones de cierre/checkout/listas. Las migraciones originales y sus checksums no cambian.

Para continuar:

1. Si la sesión está abortada (`25P02`), ejecutar `ROLLBACK;`.
2. Vaciar la consulta anterior del SQL Editor y pegar **todo supabase/schema.sql actualizado**, sin mezclar fragmentos viejos ni ejecutar solo una selección. El comienzo declara `DO $retail_install$` y su manifiesto JSON; no debe contener `CREATE TEMPORARY TABLE retail_schema_manifest`.
3. Ejecutar completo. Si ya se conciliaron las 34 migraciones, no repetir la recuperación: schema debe omitirlas y terminar con las **39 entradas actuales**.
4. Repetir schema completo: debe conservar las mismas entradas sin duplicar operaciones. No crear la tabla faltante a mano ni borrar historial para avanzar. Si aparece otro error, detenerse y compartirlo completo.

Se revisó el generador y se empaquetó schema localmente. No se ejecutó SQL remoto ni se validaron estas ejecuciones en el backend. Guía manual posterior en **http://localhost:3001/**: abrir listas, editar un porcentaje y recargar (conserva el valor); eliminar una lista de prueba sin derivadas (desaparece sin cambiar ventas); consultar un cierre existente (conserva tickets y billetes). Los cobros de prueba deben hacerse en un comercio de pruebas, nunca creando ventas ficticias en producción.

### Error: Failed to fetch (api.supabase.com)

Este mensaje del dashboard no incluye un SQLSTATE ni confirma qué ocurrió en la base: puede haberse perdido la respuesta aunque la consulta haya llegado a ejecutarse. No concluir que schema falló o terminó, no borrar historial ni repetir reparaciones antes de consultar su estado.

1. Revisar [estado oficial de Supabase](https://status.supabase.com/). Un estado general operativo no descarta un problema de sesión, navegador, red o un proyecto concreto.
2. Recargar el dashboard y volver a ingresar si lo pide. Si persiste, probar una ventana privada sin extensiones habilitadas. Supabase documenta [extensiones como una posible causa de Failed to Fetch](https://supabase.com/kb/troubleshooting/failed-to-fetch-in-dashboard-and-other-areas----browser-extension-dyDTRU); eso no identifica por sí solo la causa de este incidente.
3. En el proyecto AdministradorKiosco, abrir una consulta nueva y ejecutar solo `select 1 as conexion;`: debe devolver `1`. Si falla con el mismo mensaje, continuar resolviendo el acceso al dashboard; no cambiar SQL, claves ni RLS para corregirlo.
4. Si funciona y la conciliación ya había creado el historial, ejecutar esta consulta de **solo lectura**:

```sql
select count(*) as migraciones,
       max(filename) as ultima_migracion
from retail_private.schema_migrations;
```

Con las fuentes actuales, 43 entradas y último archivo `202610280001_supplier_alias_usage_repair.sql` indican que todos los pasos están registrados; comprobar igualmente checksum/orden mediante schema y funcionamiento según las guías, sin repetir la recuperación manual. 34 entradas hasta `202610260003_billing_fields.sql` indican que no se ven cambios posteriores confirmados: la instalación puede no haber terminado o seguir ejecutándose. Compartir el resultado y revisar actividad antes de reenviarla. Si el historial no existe o hay otra cantidad/último archivo, compartir ese resultado; no inventar registros para completar el número esperado.

Si la consulta pequeña funciona pero schema vuelve a perder la respuesta, registrar cuánto tardó y el error completo. El SQL Editor tiene un [límite de un minuto para consultas largas](https://supabase.com/kb/troubleshooting/avoiding-timeouts-in-long-running-queries-6nmbdN); el mensaje de fetch aislado no demuestra que se alcanzó ese límite. Revisar actividad/logs y estado registrado antes de elegir otro método de aplicación autorizado. No aumentar timeouts ni cancelar consultas por iniciativa propia.

Procedimiento preparado desde documentación oficial y lectura local; no se ejecutó ninguna consulta contra el proyecto del usuario. Guía manual pendiente en **http://localhost:3001/**, cuando vuelva la conexión y se confirme la instalación: abrir Productos y listas (cargan sin errores de RPC), consultar ventas y un cierre existente (se conservan importes, tickets y billetes). No crear operaciones ficticias en producción para diagnosticar la conexión.

### Error: la definición de checkout no coincide

La migración `202610260004_price_list_tree.sql` reemplaza únicamente el cálculo de precio y agrega el bloqueo de listas en checkout. Exige encontrar el código anterior para conservar stock, componentes, caja, pagos, permisos e idempotencia. El texto anterior está presente en la fuente local de checkout y coincide con la versión informada en el diagnóstico; eso no prueba que la función remota siga igual después de ese diagnóstico.

Se identificó una fragilidad de formato: el parche elimina retornos de carro de `pg_get_functiondef`, pero su texto de comparación podía conservarlos si el portapapeles/editor convertía el schema a CRLF. El generador ahora ejecuta cada cuerpo SQL normalizando CRLF a LF, igual que las fuentes usadas para calcular checksums. **No modifica migraciones históricas, sus checksums, el baseline ni omite la validación de checkout**. Si la definición todavía no coincide, conserva el error y agrega la huella normalizada del cuerpo como detalle para distinguir otro estado instalado.

Después de este error, si la conciliación ya terminó con 34 entradas, no repetirla. Si la sesión está abortada (`25P02`), ejecutar `ROLLBACK;`. Reemplazar la consulta vieja por **todo schema.sql actualizado** y ejecutarlo completo: debe omitir lo registrado y terminar con las **39 entradas actuales**, incluidas las migraciones locales posteriores de facturación/credenciales que ya estaban en el repositorio. La transacción fallida no convierte la 004 en aplicada. No crear sus columnas a mano ni cambiar checksums para forzar el avance.

Si vuelve a fallar por checkout, compartir el error con su detalle y ejecutar [check_manual_schema_history.sql](supabase/maintenance/check_manual_schema_history.sql), de solo lectura. Revisar esa diferencia antes de reemplazar código remoto; no hacer sustituciones amplias ni quitar el bloqueo. Se revisaron las fuentes y se regeneró schema localmente; no se ejecutó SQL remoto ni se validó la hipótesis de formato en el SQL Editor del usuario.

Guía manual pendiente en **http://localhost:3001/**, con datos de prueba: consultar las listas y editar un porcentaje, recargar y comprobar persistencia; cobrar usando una lista derivada, verificar el total y una sola baja de stock, incluidos componentes y pago mixto; reintentar una operación según el flujo existente sin duplicar ticket; intentar eliminar una lista con derivadas (debe bloquearse) y una lista de prueba sin derivadas (debe desaparecer conservando ventas anteriores). Repetir schema debe omitir lo registrado. No crear ventas ficticias en producción.

### Error: no existe retail_save_price_list_tree

`202610260005_delete_price_lists.sql` necesita las funciones creadas por `202610260004_price_list_tree.sql`. Ejecutar únicamente el archivo de eliminación puede producir `42883` al buscar la función del árbol. No hay que crear una función vacía ni omitir ese bloqueo: también protege las relaciones y permisos de las listas eliminadas.

Si las migraciones previas están registradas correctamente o todavía no se instalaron, confirmar el proyecto/baseline y ejecutar **supabase/schema.sql completo y actualizado**, no fragmentos ni solo la migración 005. El instalador ejecuta la 004 antes de la 005 y omite archivos ya registrados. **Si se aplicaron archivos posteriores al baseline manualmente, conciliar primero su historial mediante el diagnóstico siguiente:** repetir schema puede intentar crear objetos que ya existen. Si la sesión quedó con error `25P02`, ejecutar `ROLLBACK;` antes de comenzar el diagnóstico. No registrar manualmente la migración fallida como realizada ni avanzar el baseline.

El schema generado comprueba las tres funciones del árbol antes de ejecutar el cuerpo de eliminación y devuelve un mensaje con la dependencia faltante. No repara automáticamente un historial que diga aplicada la 004 si sus funciones no existen: detenerse y consultar el [diagnóstico de solo lectura](supabase/maintenance/check_kiosco_installation.sql). Si aparecen columnas existentes, checksums distintos o huecos, no borrar datos/historial ni continuar con fragmentos; revisar qué se instaló manualmente.

Guía manual pendiente, después de conciliar el historial: ejecutar schema completo en el SQL Editor del proyecto confirmado; debe finalizar con el historial y las migraciones 004/005 registradas. En **http://localhost:3001/**, editar un porcentaje y guardar; luego eliminar una lista de prueba sin derivadas: debe desaparecer sin modificar tickets. Repetir schema sin cambios debe omitir los pasos ya registrados. Se regeneró el archivo localmente; no se ejecutó SQL remoto ni se validó la instalación/backend. Sin cambios de TypeScript, builds ni pruebas automatizadas.

### Error: closing_denominations ya existe

El error `42701` al ejecutar schema indica que intenta aplicar `202610240001_shift_closing_details.sql`, pero ya existe alguna de sus columnas. Esa presencia no acredita que también estén instalados sus funciones, trigger, permisos y sincronización. No eliminar las columnas ni agregar `IF NOT EXISTS` para saltar el problema: podría dejar una instalación parcial como si estuviera completa.

El 26/10/2026 el responsable indicó que el último archivo ejecutado completo y sin errores fue `202610260004_price_list_tree.sql`. Esa declaración ayuda a conciliar la instalación manual, pero no demuestra por sí sola que todos los archivos intermedios o sus versiones coincidan. El baseline general sigue fijo en los 30 archivos confirmados el 23/10; no se lo amplía automáticamente. El fallo previo de la 005 tampoco la convierte en aplicada.

1. Confirmar el proyecto correcto. Si la sesión sigue abortada (`25P02`), ejecutar `ROLLBACK;`.
2. Ejecutar completo [check_manual_schema_history.sql](supabase/maintenance/check_manual_schema_history.sql). Es de **solo lectura**: consulta historial, columnas, firmas y huellas de funciones, permisos, triggers, restricciones, índices y RLS; no lee ventas ni altera datos o historial.
3. Compartir el resultado `diagnostico_historial` y contrastarlo con las fuentes y las ejecuciones manuales confirmadas. No volver a ejecutar schema mientras persista este conflicto. Un inventario sin objetos faltantes tampoco certifica todos los cuerpos SQL: ante dudas, comparar las definiciones antes de adoptar una migración.
4. Preparar la conciliación para esta instalación una vez identificados los pasos completos y los pendientes. Registrar únicamente migraciones completas confirmadas con sus checksums exactos; resolver instalaciones parciales explícitamente. Luego aplicar schema y verificar su resultado. No borrar historial ni marcar la 005 como hecha para forzar el avance.

El instalador actualizado detecta las columnas del cierre sin historial antes de repetir su SQL y remite a este diagnóstico con un error accionable. Esta protección **no repara ni adopta** la instalación. Se preparó localmente; su ejecución y la conciliación remota siguen pendientes.

### Conciliación preparada para el diagnóstico del 27/10/2026

El resultado compartido por el responsable muestra **historial ausente**, cierre, depósito, alta de combos y campos de facturación presentes. Las huellas de las **13 funciones** definidas en las migraciones 31–34 coinciden con sus cuerpos locales normalizados a LF; también se revisaron los triggers y políticas informados. En cambio, no existen las cuatro columnas ni las funciones del árbol de listas, ni las columnas de eliminación. Por eso **no se adopta la 004**, aunque se recordara como última ejecución: el límite respaldado por este diagnóstico es `202610260003_billing_fields.sql` (34 archivos). Esto no es una auditoría integral del backend ni prueba que otro proyecto tenga el mismo estado.

Se preparó [adopt_manual_history_20261027.sql](supabase/maintenance/adopt_manual_history_20261027.sql) **para esta instalación**, separado del instalador habitual. Valida en vivo cuerpos, firmas, tipo de retorno, `search_path` y permisos de funciones; columnas, tipos, obligatoriedad y predeterminados; triggers habilitados, restricciones e índices presentes; RLS y permisos del depósito; ausencia de árbol/bajas e integridad de cualquier historial previo. Si algo cambió, se detiene y revierte la transacción. No ejecuta ninguna operación de venta, stock o caja. Solo crea/completa el historial privado como `adopted`, conservando sus entradas anteriores y fechas; no reescribe las migraciones ni cambia el baseline general.

Pasos manuales para este incidente:

1. Confirmar el proyecto AdministradorKiosco y conservar el respaldo correspondiente. Si la sesión está abortada, ejecutar `ROLLBACK;`.
2. Ejecutar **todo** `supabase/maintenance/adopt_manual_history_20261027.sql`. Resultado esperado: **34 entradas**, hasta `202610260003_billing_fields.sql`, sin repetir sus cuerpos SQL. La fecha registrada corresponde a la adopción. Repetir antes de schema no duplica entradas. Si falla una validación, detenerse y compartir el error; no quitar validaciones ni insertar filas a mano.
3. Solo si terminó correctamente, ejecutar **todo** `supabase/schema.sql` actualizado. Debe omitir esas 34 y aplicar las pendientes: árbol 004, eliminación 005, robustez de facturación 006 credenciales por comercio `202610270001_store_billing_credentials.sql`, Principal por porcentaje `202610270002_primary_product_markup.sql` proveedores `202610270003_suppliers.sql`, listas desde Costo `202610270004_cost_price_lists.sql` formato de factura por proveedor `202610270005_supplier_invoice_formats.sql` y reparación de alias `202610280001_supplier_alias_usage_repair.sql`. El archivo actual contiene **45 entradas**; se conservaron esas fuentes de facturación incorporadas por otro trabajo.
4. Revisar el resultado final y repetir schema: debe omitir todos los pasos registrados. Desde entonces usar schema, **no repetir el script específico de recuperación** después de instalar migraciones posteriores, porque rechaza historiales que exceden su límite fijo.
5. En **http://localhost:3001/**, abrir Productos → Listas de precios, editar un porcentaje de prueba y recargar: conserva el valor. Eliminar una lista de prueba sin derivadas: desaparece sin modificar tickets anteriores. Intentar eliminar una con derivadas: se bloquea y permite revisar el origen. Consultar un cierre existente: conserva conteo, tickets y billetes. No crear ventas ficticias en producción.

El manifiesto de recuperación se empaqueta explícitamente con `node scripts/generate-schema.mjs --manual-history-recovery-20261027`. El límite de 34 archivos está fijado y no crece al agregar migraciones. Se revisó el diagnóstico entregado y se generaron los archivos localmente; **no se ejecutó la conciliación ni SQL remoto**. La instalación y los recorridos de navegador/backend siguen pendientes de ejecución manual.

Si la recuperación informa que falta `retail_update_sale_billing(...,date,text)`, el diagnóstico anterior ya no coincide con la instalación. La migración 006 elimina esa firma y crea otra con `text` para el vencimiento. La recuperación actualizada acepta **una sola variante**: la original de la 003 o el reemplazo exacto de la 006, comprobando cuerpo, tipos y permisos. No basta con que exista una función del mismo nombre. Si faltan ambas, hay sobrecargas adicionales o no coincide la huella, se detiene y pide un diagnóstico actualizado.

Para este error, usar el archivo de recuperación actualizado completo (si aparece `25P02`, primero `ROLLBACK;`) y, solo si termina con 34 entradas, ejecutar schema completo. **No reinstalar manualmente la firma antigua ni registrar la 006 fuera de orden**. Si se reconoce el reemplazo, schema volverá a instalar esa función al llegar a la 006 después de aplicar las listas; el SQL de esa migración cambia funciones/permisos, sin actualizar filas de ventas. El baseline se conserva: la recuperación registra 34 entradas y el schema actual completa 39. Este reconocimiento se preparó desde la fuente local; aún requiere ejecución manual en la base.

El error `42P01: relation "retail_manual_recovery_manifest" does not exist` corresponde a la tabla temporal de una versión anterior de la recuperación. Podía faltar al ejecutar fragmentos, finalizar su transacción o cambiar de sesión; el error aislado no determina cuál de esos casos ocurrió. **La versión actual no crea ni usa esa tabla:** declara el manifiesto JSON dentro del único bloque `DO` que valida y registra el historial. Un error revierte ese bloque completo, sin depender de tablas entre sentencias o sesiones. El `SELECT` final solo muestra el historial persistido.

Para continuar tras ese error, reemplazar todo el contenido viejo del editor con el archivo de recuperación actualizado y ejecutarlo completo, sin seleccionar solo una parte. Si la sesión está abortada, ejecutar primero `ROLLBACK;`. Debe devolver las 34 entradas; recién entonces ejecutar schema completo, que actualmente debe terminar con 39. No crear la tabla temporal a mano ni ejecutar solo el `SELECT` final. El manifiesto, los checksums, los permisos y el límite de adopción se conservan; no se modifica información del comercio para resolver este error. Cambio preparado y empaquetado localmente, todavía sin validación SQL remota.

### Timeout de retail_sales al consultar pendientes fiscales

La URL `retail_sales?select=id&store_id=...&billing_status=in.(pending,retry)` corresponde a una consulta `HEAD` con conteo exacto del monitor de facturación de `BillingSettings`, filtrada por comercio. `net::ERR_TIMED_OUT` indica que el navegador no completó la solicitud; el mensaje aislado no prueba sobrecarga, permisos incorrectos ni migraciones faltantes. Todavía no se comprobó si también fallan productos/ventas en el proyecto afectado.

Se corrigió el monitor en el frontend: solo consulta en la sección visible, cancela sus solicitudes al salir y limita la espera de sus tres lecturas a 15 segundos. Revisa los errores de cada respuesta de Supabase antes de mostrar contadores y ofrece reintento explícito; ya no presenta respuestas fallidas como cero pendientes. La consulta de credenciales queda limitada a la sección activa. No cambia la emisión, la cola offline, los datos fiscales ni la autorización del backend; tampoco modifica SQL por este timeout.

Diagnóstico manual pendiente: comparar en la pestaña Red la carga de productos/ventas con la apertura de Mi comercio → Ventas y precios. Si fallan todas las solicitudes al dominio del proyecto, revisar conexión y salud del proyecto antes de tocar schema. Si únicamente fallan los conteos, revisar la solicitud, logs y el plan de consulta con el rol correspondiente; no desactivar RLS ni crear índices duplicados a ciegas. Un `select 1` correcto desde SQL Editor solo comprueba ese canal, no certifica el acceso REST del navegador.

Validación ejecutada: `npx tsc --noEmit -p tsconfig.app.json`, salida 0 después del ajuste. No se ejecutó SQL remoto, build ni otras pruebas automatizadas. Guía manual en **http://localhost:3001/**: permanecer en Vender (el monitor oculto no consulta); abrir Mi comercio → Ventas y precios (consulta una vez); simular falta de red (error sin métricas inventadas); salir/volver (borrador conservado); reconectar y usar Reintentar consulta (datos válidos sin emitir comprobantes). La conectividad real, RLS y navegador siguen pendientes.

## Principal por porcentaje: efectos de la actualización 202610270002

El quinto paquete individual requiere las 38 migraciones anteriores registradas. **Sincronizar pendientes de todos los dispositivos y revisar carritos antes de aplicarlo**: las listas existentes basadas en Costo o Catálogo pasarán a heredar Principal, conservando ajustes, fijos, ramas y sucursales. Esto cambia sus precios futuros, como se solicitó: costo $100, Principal $130, derivada +50% = $195. No modifica tickets anteriores ni stock. No se aplicó SQL remoto al preparar estos archivos.

Principal es única, global y no eliminable. Los productos existentes mantienen precio manual (`sale_markup = null`); el alta usa costo y porcentaje. Cambiar el costo recalcula productos automáticos, incluidos combos. Una modificación explícita de precio incompatible con su fórmula lo deja manual, manteniendo los flujos de precio delegado/importación. Los insumos no requieren precio. Se agregan validaciones de permisos y costo positivo, sin conceder administración a cajeros.

El árbol conserva su límite de 12 niveles: si incorporar Principal lo supera, el paquete revierte y pide revisar las ramas, sin aplanarlas. La creación de combos verifica la definición instalada antes de extender su alta atómica; una diferencia detiene la operación completa, sin omitirla ni registrar éxito. Reintentar el paquete ya registrado no crea otra Principal ni vuelve a recalcular relaciones. El baseline de adopción permanece en 30.

Guía manual en **http://localhost:3001/**: [producto/porcentaje, combos y offline](docs/productos-y-stock.md#precio-principal-por-porcentaje) y [listas/sucursales](docs/operacion-y-mercaderia.md#precios-por-sucursal). Pendiente validar SQL en backend, permisos, concurrencia, otro dispositivo y la interfaz móvil; TypeScript no certifica esos recorridos.

## Agregar un cambio futuro

1. Agregar una migración nueva en `supabase/migrations/`, con nombre completo único y transacción exterior `begin; ... commit;`.
2. Ejecutar localmente `node scripts/generate-schema.mjs` y revisar el cambio generado.
3. **No cambiar el baseline fijo al último archivo**: las migraciones nuevas deben ejecutarse como pendientes, no adoptarse como realizadas.
4. Revisar/aplicar el schema en el entorno correspondiente cuando el usuario lo decida. No modificar archivos históricos registrados: preparar otra migración para corregirlos.

Las migraciones originales se conservan como fuente, historial y referencia de herramientas existentes. El orden usa el nombre completo: hay dos archivos `202610190001_*`, por lo que la versión numérica sola no identifica cada cambio. Este historial privado no se importa automáticamente desde `supabase_migrations` ni reemplaza el historial de Supabase CLI. No alternar ambos mecanismos sin conciliar explícitamente sus registros.

## Auth, cuentas y configuración

- Habilitar email/contraseña y confirmación en Authentication. Configurar Site URL y Redirect URLs para desarrollo y producción; SMTP propio si corresponde.
- Completar únicamente variables públicas en `.env.local` desde `.env.example`. `service_role`, contraseñas de base y secretos de administración nunca van en `VITE_*`.
- El alta de colaboradores usa un cliente Auth separado y no reemplaza la sesión del propietario. Una cuenta existente conserva su contraseña; una autorización pendiente se acepta al ingresar con email confirmado. Crear/administrar accesos respeta los roles y perfiles descritos en [Administración](docs/administracion.md).
- Un error de RPC/columna ausente requiere revisar instalación, no inventar datos ni desactivar RLS. Un fallo de Groq no se arregla cambiando permisos de la base.
- Instalar SQL no despliega Edge Functions ni publica frontend. Push requiere los pasos adicionales de [su guía](PUSH_SETUP.md).

## Guía de Pruebas — manual pendiente

1. En una base Supabase desechable nueva, ejecutar schema completo: deben quedar las 39 entradas `schema` y los objetos de la app. Repetir: mismas entradas y sin recursos ni ajustes duplicados.
2. En una instalación manual que coincida exactamente con el baseline confirmado, ejecutar con su baseline: 30 entradas `adopted`, sin repetir sus cuerpos SQL, y las nueve posteriores como `schema`. **La instalación diagnosticada el 27/10 ya tiene cuatro posteriores:** seguir primero su conciliación específica; el resultado esperado es 34 `adopted` y cinco `schema`. Si ya hay historial, solo agrega las pendientes. Verificar tablas, RPC y RLS con las cuentas correspondientes; el historial por sí solo no certifica esos permisos.
3. En un entorno de pruebas existente sin historial, vaciar baseline: debe detenerse antes de aplicar cambios. Restaurarlo solo después de confirmar el estado de ese entorno.
4. Para ensayar una migración futura, usar una copia desechable: agregar un cambio después del baseline, regenerar y aplicar. Debe ejecutarse una vez como `schema`, sin adoptarse ni repetir lo anterior. No cambiar archivos históricos de producción para probar checksums.
5. Abrir http://localhost:3001/: ingresar, consultar catálogo, editar un producto y recorrer apertura → venta → cierre solo en datos de prueba. Repetir con cajero/administrador, insumos/combos y otro dispositivo según las guías.

Ejecutado durante la consolidación: generación local del archivo y revisión de fuentes/enlaces. No se ejecutó SQL en ningún entorno, no se verificó el backend y no se hicieron builds ni pruebas automatizadas. TypeScript no valida el SQL generado.

## Transferencias por ubicación y fondos

Preparado el 28/10/2026, **sin ejecutar SQL remoto**. El generador produjo 45 migraciones consolidadas y 11 paquetes individuales; esa generación no comprueba la sintaxis ni el comportamiento en PostgreSQL.

En una base con historial al día hasta `202610280001_supplier_alias_usage_repair.sql`, ejecutar completos y por separado:

1. [202610280002_location_funds.sql](supabase/updates/202610280002_location_funds.sql): agrega fondos/ledger por ubicación, RLS y `manage_funds`. Los saldos nacen en cero; no toma efectivo ni movimientos de turnos. Los perfiles existentes no reciben el permiso automáticamente.
2. [202610280003_location_inventory.sql](supabase/updates/202610280003_location_inventory.sql): agrega saldos por sucursal, auditoría de activación, traslados y contexto para las operaciones existentes. Conserva las validaciones de sus RPC mediante envoltorios; no elimina datos ni cambia el stock de un comercio al instalar.

Si faltan pasos anteriores, completar primero los paquetes de la tabla en orden; no saltar comprobaciones de historial ni usar migrations sueltas. Schema completo es la alternativa con el mismo historial, no otro procedimiento que deba ejecutarse adicionalmente. El historial impide repetir una migración ya registrada.

Actualizar el frontend y todos los dispositivos antes de activar inventario independiente. Sincronizar colas **en todos los equipos**, resolver conflictos y cerrar turnos. La activación en **Productos y stock → Mover mercadería** asigna el salón a una sucursal elegida, mantiene depósito y las demás sucursales empiezan en cero. Se bloquea con turnos abiertos o registros de traslado anteriores pendientes. No se puede detectar desde el servidor una cola que permanezca desconectada en otro equipo: coordinar esta preparación es necesario.

No se habilita un apagado que borre/redistribuya existencias; los clientes antiguos no pueden ajustar stock sin el contexto requerido después de activar. Los nuevos fondos no se vinculan a arqueos. [Guía de Pruebas en localhost:3001, saldos de ejemplo y permisos](docs/operacion-y-mercaderia.md#transferencias).

Pendiente: aplicar en base de prueba, comprobar RLS/RPC, concurrencia, respuesta perdida y reejecución del paquete; luego revisar navegador/móvil y venta offline preparada. TypeScript pasó sin errores, pero no valida SQL. No se ejecutaron builds ni pruebas adicionales.

## Mapa de sucursales y eliminación de sucursales

Preparado el 29/10/2026, **sin ejecutar SQL remoto**: [202610290001_branch_location_and_deletion.sql](supabase/migrations/202610290001_branch_location_and_deletion.sql), incluida en `supabase/schema.sql` (47 migraciones). No se generó paquete individual.

- Agrega `latitude`/`longitude` opcionales a `retail_branches` (ambas o ninguna) y `retail_set_branch_location`. Las sucursales existentes quedan sin ubicar y siguen operando igual.
- Agrega `retail_delete_branch`, con permiso `manage_locations`. Rechaza la sucursal principal, cajas activas, fondos, transferencias por ubicación y cualquier referencia histórica (ventas, turnos, stock, remitos, listas o personas asignadas), con un mensaje que indica qué resolver. Solo borra junto con la sucursal su botonera, saldos de stock en cero y cajas inactivas sin turnos. No reasigna personas ni listas.

Hasta aplicar la migración, guardar ubicación y eliminar sucursal fallan con un error de función inexistente; el resto de la pantalla funciona. El mapa usa teselas de OpenStreetMap y la búsqueda de dirección consulta Nominatim (OpenStreetMap) solo al pulsar **Buscar**; requiere conexión.

## Ficha fiscal de proveedores

Preparado el 29/10/2026, **sin ejecutar SQL remoto**: [202610290002_supplier_fiscal_profile.sql](supabase/migrations/202610290002_supplier_fiscal_profile.sql), incluida en `supabase/schema.sql` (48 migraciones). No se generó paquete individual.

- Agrega a `retail_suppliers` el `cuit` opcional (11 dígitos con dígito verificador válido, único por comercio) e `invoice_rules` (objeto con claves conocidas: `quantity_unit`, `amount_includes_vat`, `merge_repeated_codes`, `cost_column`).
- Reemplaza `retail_save_supplier` por la misma función con `p_cuit` y `p_rules` opcionales. Si se omiten, como hacen los clientes anteriores, se conservan los valores guardados; `p_cuit = ''` quita el CUIT.
- No cambia descuentos, costos, productos ni formatos aprendidos.

Antes de aplicarla, los proveedores se pueden seguir guardando mientras no se cargue CUIT ni reglas. Si se cargan, guardar falla con un error de función o columna inexistente.

## Comprobantes de compra

Preparado el 29/10/2026, **sin ejecutar SQL remoto**: [202610290003_purchase_invoices.sql](supabase/migrations/202610290003_purchase_invoices.sql), incluida en `supabase/schema.sql` (49 migraciones). Requiere la 202610290002 (usa `retail_private.valid_cuit`). No se generó paquete individual.

- Tabla `retail_purchase_invoices`: cabecera fiscal (CUIT emisor y receptor, tipo, punto de venta, número, fecha, CAE/CAEA) e importes del pie (neto e IVA por alícuota 21/10,5/27, no gravado, impuestos internos, percepciones de IVA e IIBB, otros, total). Única por comercio + CUIT emisor + tipo + punto de venta + número.
- Lectura con RLS y escritura por `retail_save_purchase_invoice` (idempotente por id) y `retail_delete_purchase_invoice`, ambas con `manage_products`, el mismo permiso que importar facturas.
- El servidor calcula `balanced` (IVA por alícuota y suma de conceptos contra el total, ±$0,05) y rechaza duplicados.
- No toca stock, costos, productos ni proveedores.

Hasta aplicarla, importar facturas funciona igual, pero registrar el comprobante falla y la reposición queda aplicada con el aviso «no se registró el comprobante»; se puede desmarcar «Registrar el comprobante».

## Costo final y ajuste de costos existentes

Preparado el 29/10/2026, **sin ejecutar SQL remoto**: [202610290004_landed_costs.sql](supabase/migrations/202610290004_landed_costs.sql), incluida en `supabase/schema.sql` (50 migraciones). Requiere la 202610290002. No se generó paquete individual.

- Reemplaza `retail_private.valid_supplier_invoice_rules` para aceptar la regla `price_basis` (`auto` o `final`).
- Agrega `retail_adjust_product_costs(p_store, p_changes)` con `manage_products`: ajusta costos de productos todo o nada, verificando que cada costo siga igual al de la vista previa; si alguno cambió, no ajusta ninguno, por lo que reintentar no suma el IVA dos veces. No ajusta combos. Los productos con precio por porcentaje recalculan su precio por el disparador existente.

Hasta aplicarla, la regla «Precios de la factura» no se puede guardar y **Ajustar costos existentes** falla; el costo final al importar facturas funciona igual, porque se calcula en la app.

## Avisos de conflicto sin reintentos

Preparado el 29/10/2026, **sin ejecutar SQL remoto**: [202610290005_conflict_errors_without_retry.sql](supabase/migrations/202610290005_conflict_errors_without_retry.sql), incluida en `supabase/schema.sql` (51 migraciones).

`retail_adjust_product_costs`, `retail_save_supplier` y `retail_delete_supplier` avisaban "el dato cambió" con SQLSTATE `40001` (serialization_failure). PostgREST reintenta automáticamente esas transacciones, así que el aviso no llegaba y la llamada quedaba colgada. Se detectó en la prueba del 29/10/2026 al ajustar un costo con una vista previa vieja: la llamada no respondía, aunque el costo no cambiaba. La migración redefine las tres funciones igual, con el error por defecto (`P0001`). Hasta aplicarla, evitar repetir **Ajustar costos existentes** con una vista previa desactualizada y guardar o eliminar un proveedor que otra persona esté editando.

Si quedaron llamadas colgadas, se ven en el SQL Editor con:

```sql
select pid, state, now() - query_start as duracion, left(query, 80)
from pg_stat_activity
where query ilike '%retail_adjust_product_costs%' and pid <> pg_backend_pid();
```

y se cancelan con `select pg_cancel_backend(<pid>);`.

## Ficha completa del proveedor (cuenta corriente, etapa A)

Preparado el 29/10/2026, **sin ejecutar SQL remoto**: [202610290006_supplier_contact_profile.sql](supabase/migrations/202610290006_supplier_contact_profile.sql), incluida en `supabase/schema.sql` (52 migraciones). Aplicar después de la 202610290005.

- Agrega a `retail_suppliers`, todos opcionales: razón social, condición frente al IVA (RI, MO, EX), domicilio fiscal y comercial, teléfono, correo, CBU (22 dígitos con sus dos dígitos verificadores), alias (6 a 20 letras, números, puntos o guiones), condiciones de pago, plazo de pago en días (0 a 365) y contactos de cobranzas y de compras.
- Reemplaza `retail_save_supplier` por la misma función con `p_profile`. Sin `p_profile` (clientes anteriores) conserva la ficha; con `p_profile` reemplaza todos sus campos. Mismo permiso (`manage_products`) y aviso de conflicto sin el código 40001.
- No cambia descuentos, costos, comprobantes ni reglas de lectura.

Hasta aplicarla, la ficha se ve vacía y guardar un proveedor funciona mientras no se cambien sus datos de ficha; si se cambian, guardar falla con un error de función inexistente.

## Vencimientos y estados de comprobantes (cuenta corriente, etapa B)

Preparado el 29/10/2026, **sin ejecutar SQL remoto**: [202610290007_purchase_invoice_tracking.sql](supabase/migrations/202610290007_purchase_invoice_tracking.sql), incluida en `supabase/schema.sql` (53 migraciones). Requiere la 202610290006 (usa el plazo de pago del proveedor).

- Agrega a `retail_purchase_invoices`: `due_date` (obligatorio, no anterior a la emisión), motivo y autor de revisión, aceptación de notas de débito y `applies_to` (nota de crédito o débito vinculada con una factura del mismo CUIT).
- Un disparador completa el vencimiento al registrar: emisión + plazo del proveedor (por id o por CUIT; sin plazo, la emisión). Los comprobantes existentes reciben el mismo cálculo al aplicar la migración.
- `retail_update_purchase_invoice_tracking` (con `manage_products`) cambia solo vencimiento, revisión, aceptación y vínculo; nunca los importes. Rechaza vincular notas de crédito que superen el total de la factura. Sin SQLSTATE 40001.
- El guardado de comprobantes (`retail_save_purchase_invoice`) no cambia.

Hasta aplicarla, Comprobantes de compra funciona como antes, la vista «Con saldo pendiente» pide aplicar la actualización y la carga manual registra el comprobante, pero falla al guardar vencimiento o vínculo (el comprobante igual queda registrado).

## Pagos a proveedores (cuenta corriente, etapa C)

Preparado el 30/10/2026, **sin ejecutar SQL remoto**: [202610300001_supplier_payments.sql](supabase/migrations/202610300001_supplier_payments.sql), incluida en `supabase/schema.sql` (54 migraciones). Requiere la 202610290007.

- Nuevo permiso `manage_supplier_accounts` (ver saldos y registrar pagos). Propietarios y administradores lo tienen; los perfiles existentes no lo reciben automáticamente. También habilita leer comprobantes de compra.
- Tablas `retail_supplier_payments` y `retail_supplier_payment_allocations`, con RLS de lectura por ese permiso. Escritura por RPC:
  - `retail_save_supplier_payment` (idempotente por id). En efectivo llama a `retail_add_movement` en la misma transacción, con sus validaciones de turno, comprobante y permiso de retiro.
  - `retail_apply_supplier_payment`: aplica lo que quedó a favor.
  - `retail_void_supplier_payment`: anula con motivo y conserva las aplicaciones como constancia. No revierte el retiro de caja.
- Una aplicación no puede superar el saldo del comprobante ni lo disponible del pago.
- Redefine `retail_delete_purchase_invoice` (rechaza comprobantes con pagos aplicados) y `retail_update_purchase_invoice_tracking` (una nota de crédito no puede dejar la factura por debajo de lo pagado).
- No cambia stock, costos, ventas ni arqueos; el efectivo sale de caja como cualquier retiro «Pago a proveedor».

Hasta aplicarla, la tarjeta Pagos a proveedores muestra el aviso y Comprobantes de compra sigue funcionando sin descontar pagos.

**Corrección posterior:** [202610300002_payment_apply_same_invoice.sql](supabase/migrations/202610300002_payment_apply_same_invoice.sql), aplicada por el usuario el 30/10/2026. Permite aplicar lo que quedó a favor a un comprobante que ese mismo pago ya cubrió en parte; las aplicaciones se acumulan.

## Stock por sucursal de base

Preparado el 30/10/2026, **sin ejecutar SQL remoto**: [202610300003_branch_inventory_by_default.sql](supabase/migrations/202610300003_branch_inventory_by_default.sql), incluida en `supabase/schema.sql`. Corrige el error `cannot execute SELECT FOR SHARE in a read-only transaction` del mapa de Transferencias, hace que los comercios nuevos nazcan con stock por sucursal y depósito, y activa los existentes con una sola sucursal, sin turnos abiertos ni traslados pendientes. Los demás siguen activándose desde Transferencias.

**Siempre activo:** [202610300004_branch_inventory_always.sql](supabase/migrations/202610300004_branch_inventory_always.sql), aplicada por el usuario el 30/10/2026. Activa todos los comercios restantes y asigna su salón a la sucursal principal, aunque tengan varias sucursales, turnos abiertos o traslados anteriores pendientes. Las demás sucursales empiezan en cero y se reparten con Transferencias.

## Ventas en los fondos de sucursal

Aplicada por el usuario el 30/10/2026: [202610300005_shift_cash_into_branch_funds.sql](supabase/migrations/202610300005_shift_cash_into_branch_funds.sql), incluida en `supabase/schema.sql`. Cada cierre de turno posterior suma al fondo de su sucursal el efectivo contado menos la apertura, y `retail_open_shift_cash` informa a administración el efectivo en cajas abiertas.

## Roles editables

Aplicada por el usuario el 30/10/2026: [202610300006_editable_role_permissions.sql](supabase/migrations/202610300006_editable_role_permissions.sql), incluida en `supabase/schema.sql`. Guarda por comercio qué puede hacer Cajero y Supervisor. Sin cambios guardados se conservan los permisos de siempre.

## Gastos y ganancia del mes

Aplicada por el usuario el 30/10/2026: [202610300007_expenses_and_month_result.sql](supabase/migrations/202610300007_expenses_and_month_result.sql), incluida en `supabase/schema.sql`. Agrega gastos y el cálculo mensual: ventas menos costo de lo vendido, guardado en cada ticket, menos gastos. Solo para dueños y administradores.

## Anular y devolver ventas

**Pendiente de aplicar:** [202611020001_sale_returns.sql](supabase/migrations/202611020001_sale_returns.sql), incluida en `supabase/schema.sql`. Agrega las devoluciones como registros propios, sin borrar ni reescribir la venta original. También suma el permiso `refund_sales`, que ningún perfil ni rol recibe automáticamente. El efectivo esperado de la caja, el cierre, el efectivo de cajas abiertas y Ganancias pasan a restar lo devuelto. No modifica ventas existentes: todas quedan con 0 devuelto. Aplicarla antes de publicar la versión de la app que muestra "Anular o devolver". Una app anterior sigue funcionando, pero no muestra el botón.

Comprobación en el SQL Editor, de solo lectura:

```sql
select count(*) as devoluciones, (select count(*) from public.retail_sales where return_status <> 'none') as ventas_con_devolucion
from public.retail_sale_returns;
```

Recién aplicada debe dar 0 y 0.

## Contar stock

**Pendiente de aplicar:** [202611020002_stock_counts.sql](supabase/migrations/202611020002_stock_counts.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611020001_sale_returns.sql`. Agrega conteos por sucursal o depósito con historial de quién contó y confirmó. Cada renglón guarda cuánto decía el sistema al cargarse lo contado. Al confirmar, se ajusta solo esa diferencia, así las ventas hechas durante el conteo no generan diferencias falsas. Suma `retail_month_stock_losses` para mostrar las pérdidas en Ganancias. No modifica stock ni datos existentes al aplicarla. No agrega permisos nuevos: cuentan quienes tienen `replenish_stock` o `manage_products`, y confirman los ajustes dueño, administrador o `manage_products`.

Comprobación en el SQL Editor, de solo lectura. Recién aplicada debe dar 0:

```sql
select count(*) as conteos from public.retail_stock_counts;
```

## Conteo por secciones

**Pendiente de aplicar:** [202611020003_stock_count_sections.sql](supabase/migrations/202611020003_stock_count_sections.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611020002_stock_counts.sql`. Permite contar por marca, sola o dentro de una categoría. Deja abiertas varias secciones del mismo lugar a la vez, con una condición: un producto solo puede estar en un conteo abierto por lugar, así no se ajusta dos veces. Los conteos existentes quedan sin marca, con el mismo alcance que tenían. No cambia stock.

## Clientes y cuenta corriente

**Pendiente de aplicar:** [202611020004_customer_accounts.sql](supabase/migrations/202611020004_customer_accounts.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611020003_stock_count_sections.sql`. Agrega clientes, su cuenta corriente y el pago «Fiado». La venta fiada se registra con el cobro existente y, en la misma transacción, se marca como Fiado, se controla el límite y se suma la deuda. Si algo falla no queda venta ni stock movido. Los cobros en efectivo entran al efectivo esperado de la caja de quien cobra. Anular o devolver una venta fiada descuenta de la cuenta del cliente. Suma el permiso `manage_customers`, que nadie recibe automáticamente: sirve para cargar y editar clientes y para fiar por encima del límite. Fiar dentro del límite y cobrar lo puede hacer quien vende. No modifica ventas existentes.

Comprobación en el SQL Editor, de solo lectura. Recién aplicada debe dar 0 y 0:

```sql
select (select count(*) from public.retail_customers) as clientes, (select count(*) from public.retail_sales where payment_method='Fiado') as ventas_fiadas;
```

## Datos fiscales y saldo a favor de clientes

**Pendiente de aplicar:** [202611020005_customer_billing_and_credit.sql](supabase/migrations/202611020005_customer_billing_and_credit.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611020004_customer_accounts.sql`. Agrega datos opcionales para facturar al cliente: razón social, CUIT/CUIL/DNI, condición frente al IVA, domicilio y email. Los cobros pueden superar la deuda, y lo que sobra queda a favor del cliente para usarlo en próximas compras con «Fiado». No cambia saldos ni ventas existentes. La emisión de facturas todavía no usa estos datos: sigue emitiendo a consumidor final.

## Fiado parcial

**Pendiente de aplicar:** [202611020006_partial_credit.sql](supabase/migrations/202611020006_partial_credit.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611020005_customer_billing_and_credit.sql`. Permite que un pago Mixto lleve una parte «Fiado»: el efectivo u otro medio queda en la venta y solo el resto va a la cuenta del cliente, en una sola transacción. El límite se controla sobre la parte fiada. Anular esa venta devuelve el efectivo desde la caja abierta y descuenta lo fiado de la cuenta. No cambia ventas existentes.

## Pedidos a proveedores

**Pendiente de aplicar:** [202611020007_purchase_orders.sql](supabase/migrations/202611020007_purchase_orders.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611020006_partial_credit.sql`. Agrega pedidos con sus renglones y el costo de cada producto al pedir. Suma `retail_product_sales_velocity`, que calcula lo vendido por producto y sucursal con los combos por sus componentes y sin las ventas anuladas. Al cargar una factura con el lector, guarda lo recibido en el pedido abierto más reciente del mismo proveedor y sucursal. No agrega permisos nuevos: arma pedidos quien puede editar productos o manejar cuentas de proveedores. No cambia stock ni datos existentes.

## Comparar sucursales

**Pendiente de aplicar:** [202611020008_branch_comparison.sql](supabase/migrations/202611020008_branch_comparison.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611020007_purchase_orders.sql`. El cálculo de ventas, devoluciones y costo de Ganancias pasa a una sola función interna por período (`retail_private.sales_period`), que usan el resultado del mes y el panel nuevo `retail_branch_comparison`. Lo mismo pasa con las unidades vendidas (`retail_private.units_sold`), que usan los pedidos y el panel. El resultado del mes devuelve los mismos datos que antes. Solo dueños y administradores, con períodos de hasta un año. No cambia datos.

## Actividad: quién hizo qué

**Pendiente de aplicar:** [202611020009_activity_log.sql](supabase/migrations/202611020009_activity_log.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611020008_branch_comparison.sql`. Agrega un registro de solo lectura (`retail_audit_log`) para lo que antes no quedaba registrado: precios, ediciones de productos, stock editado desde la ficha, personas con acceso, perfiles y permisos, y configuración del comercio, locales, cajas y registros. Cada tabla guarda solo las columnas listadas. Nunca se registran contraseñas, tokens ni certificados: las credenciales de ARCA están en otra tabla que no se registra. Suma `retail_activity`, que junta ese registro con los historiales que ya existían, solo para dueños y administradores. Nadie puede editar ni borrar el registro, ni desde la app ni desde funciones.

**Conservación:** el registro nuevo guarda 24 meses. Lo más antiguo se borra solo con `retail_private.purge_audit_log()`, que no se puede llamar desde la app. Las ventas, cajas, plata, stock y demás historiales operativos no se borran.

Para limpiar a mano, en el SQL Editor y una vez por mes:

```sql
select retail_private.purge_audit_log();
```

Opcional, si el proyecto tiene `pg_cron` habilitado, se puede programar el día 1 de cada mes:

```sql
select cron.schedule('retail-audit-purge', '0 4 1 * *', $$select retail_private.purge_audit_log()$$);
```

## Plata en camino y conciliación

**Pendiente de aplicar:** [202611030001_funds_in_transit_and_bank.sql](supabase/migrations/202611030001_funds_in_transit_and_bank.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611020009_activity_log.sql`.

- **Plata en camino:** un envío de plata entre dos ubicaciones sale del origen al enviarlo. Queda «en camino» y entra al destino cuando alguien confirma cuánto llegó. Si llegó menos, se pide una nota y la diferencia queda registrada como faltante. Si no llegó, vuelve entera al origen. Ingresos y salidas externas siguen siendo inmediatos, y los envíos anteriores quedan como estaban.
- **Liquidaciones:** agrega `retail_bank_deposits`, las liquidaciones de QR, débito, crédito y transferencias con lo acreditado, la comisión y las retenciones. Las compara con lo vendido por cada medio y resta las comisiones en Ganancias desde ahí, una sola vez.

Lo usan dueños, administradores y quienes tienen «Ver y mover la plata». El arqueo del cajero no cambia. No modifica saldos existentes.

## Facturación sin duplicados

**Pendiente de aplicar:** [202611030002_billing_safe_issue.sql](supabase/migrations/202611030002_billing_safe_issue.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611030001_funds_in_transit_and_bank.sql` y **antes** de publicar la nueva `billing-authorize`: la función nueva no anda con la base anterior, y la anterior no puede marcar ventas autorizadas con la base nueva. Hacer los dos pasos seguidos, fuera del horario de venta.

- **Requiere Vault** (`supabase_vault`), que Supabase trae activo. Si falta, la migración se detiene sin cambiar nada y pide activarlo en Database → Extensions.
- **Clave en Vault:** las claves ya cargadas pasan a Vault y la columna de texto queda vacía. El certificado público sigue en `retail_private.store_billing_credentials`.
- **Pedidos de CAE:** agrega `retail_billing_attempts`, con un solo pedido en curso por punto de venta, tipo y entorno, y el número anotado antes de mandarlo. Suma `retail_billing_begin`, que puede llamar quien vende o ve ventas, y cuatro funciones que solo usa el servidor (`retail_billing_mark_sent`, `retail_billing_finish`, `retail_billing_secrets`, `retail_billing_save_token`).
- **Permiso de ARCA:** se guarda en `retail_private.billing_wsaa_tokens` hasta que vence.
- **Certificados:** solo dueños y administradores. Al reemplazar el certificado se puede omitir la clave para conservar la actual.
- **`retail_update_sale_billing`:** ya no acepta «autorizada» ni cambia una venta autorizada.

Publicar la función, desde la carpeta del proyecto:

```bash
npx supabase functions deploy billing-authorize
```

Usa `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY`, que Supabase carga solo. Los secretos `ARCA_CERT`, `ARCA_KEY` y `ARCA_ENVIRONMENT` ya no se usan. Si estaban cargados, borrarlos en Edge Functions → Secrets después de comprobar que cada comercio tiene su certificado. Las ventas ya autorizadas no cambian.

## Factura A y notas de crédito

**Pendiente de aplicar:** [202611030003_billing_receptor_credit_notes.sql](supabase/migrations/202611030003_billing_receptor_credit_notes.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611030002_billing_safe_issue.sql` y volver a publicar `billing-authorize`.

- **Receptor:** la venta guarda a nombre de quién salió la factura (documento, nombre y condición frente al IVA) para el ticket y el QR. `retail_set_sale_receptor` elige el cliente antes de facturar, también en ventas que no son fiadas. En una venta fiada la factura va siempre al cliente de la cuenta.
- **Factura A:** en comercios Responsables Inscriptos, un cliente Responsable Inscripto o Monotributista con CUIT recibe Factura A. Sin CUIT, la venta queda con error hasta cargarlo. El resto recibe Factura B, con su documento si lo tiene.
- **Notas de crédito:** las devoluciones nuevas de ventas facturadas quedan «pendientes de nota de crédito». `retail_billing_begin_credit` la pide asociada a la factura original (A → 3, B → 8, C → 13), con el mismo receptor y el importe devuelto. Lo pueden hacer dueños, administradores y quienes devuelven ventas o asocian comprobantes. Al autorizarse, la devolución guarda el número («NC B 00003-00000012») y el CAE.
- **Devoluciones anteriores:** las que ya esperaban nota de crédito siguen con carga manual. La carga manual se rechaza mientras la app está emitiendo esa nota o si ya la emitió.
- No cambia ventas, facturas ni devoluciones existentes.

## Administrador de plataforma y catálogo global

**Pendiente de aplicar:** [202611030004_platform_admin_catalog.sql](supabase/migrations/202611030004_platform_admin_catalog.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611030003_billing_receptor_credit_notes.sql`.

- **Permiso aparte:** `retail_private.platform_admins` guarda quién administra el catálogo global (`retail_global_catalog`), que comparten todos los comercios. No depende de ser dueño ni administrador de un comercio. Solo se otorga desde el SQL Editor: la app no puede leer ni cambiar esa tabla.
- **Sin escritura directa:** se quitan las reglas que dejaban a cualquier usuario con sesión insertar o cambiar filas, incluidos el origen y la confianza. La lectura no cambia.
- **Aportes de los comercios:** siguen por `retail_contribute_catalog`, con la misma lógica. Un pedido con origen `verified` de quien no es administrador de plataforma queda como `community`.
- **Herramientas del administrador:** `retail_admin_save_catalog` crea o reemplaza los datos de un EAN y lo marca verificado o no. Verificado queda con confianza 1 y los comercios no pueden cambiarlo. Desverificado vuelve a comunitario, con confianza de hasta 0,89. `retail_admin_delete_catalog` borra un EAN. Los productos que los comercios ya cargaron no cambian. `retail_is_platform_admin` indica si mostrar estas herramientas, aunque cada función vuelve a validar el permiso.

Dar el permiso a una cuenta (SQL Editor, con el email de la cuenta):

```sql
insert into retail_private.platform_admins(user_id, note)
select id, 'Curador del catálogo' from auth.users where email = 'tu-email@ejemplo.com';
```

Quitarlo:

```sql
delete from retail_private.platform_admins
where user_id = (select id from auth.users where email = 'tu-email@ejemplo.com');
```

En la app, el administrador de plataforma lo ve en **Mi comercio → App y cuenta → Panel de plataforma → Catálogo global** ([guía](docs/administracion.md#catalogo-global)). El Table Editor y el SQL Editor siguen sirviendo y no pasan por estas reglas. Una carga en bloque por CSV desde el Table Editor entra tal como viene: revisar `source` y `confidence_score` antes de importar.

## Catálogo global desde Excel

**Pendiente de aplicar:** [202611030005_global_catalog_import.sql](supabase/migrations/202611030005_global_catalog_import.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611030004_platform_admin_catalog.sql`. Agrega `retail_admin_import_catalog`, que guarda hasta 1.000 filas por vez, solo para administradores de plataforma. Cada lote entra completo o no entra, y repetir el mismo archivo no duplica nada. Una columna que no está en la planilla conserva el dato actual. No cambia datos existentes al aplicarla.

## Alta de productos desde el catálogo global

**Pendiente de aplicar:** [202611030006_add_products_from_global_catalog.sql](supabase/migrations/202611030006_add_products_from_global_catalog.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611030005_global_catalog_import.sql`.

- **Sin precio:** agrega la columna `price_pending` a `retail_products`. Marca productos dados de alta sin precio: no a la venta y con precio 0. Se borra sola cuando el producto pasa a la venta. Los productos existentes quedan en `false` y no cambian.
- **Funciones:** `retail_global_catalog_facets` y `retail_global_catalog_matches` listan marcas, categorías y productos del catálogo global. `retail_add_from_global_catalog` da de alta hasta 500 productos por vez, con stock 0, y exige el permiso de crear y editar productos. Los códigos que el comercio ya tiene se omiten.
- **Versiones de la app:** la app de esta versión necesita la migración para usar la función nueva. Una app anterior muestra los productos «sin precio» como «Solo insumo».

## Precio por costo con redondeo

**Pendiente de aplicar:** [202611030007_cost_based_pricing.sql](supabase/migrations/202611030007_cost_based_pricing.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611030006_add_products_from_global_catalog.sql`. Sincronizar los dispositivos antes de aplicarla.

- **Columnas nuevas:** `retail_stores.price_rounding` (0, 1, 5, 10, 50 o 100) y `retail_stores.default_markup`, además de `retail_products.price_rounding` (null = el del comercio). Los comercios existentes quedan con redondeo 0, así **ningún precio cambia al aplicarla**. Los nuevos arrancan con $10.
- **Cálculo:** `retail_private.markup_price` redondea hacia arriba el precio por costo. Reemplaza `derive_product_markup_price` y `check_product_markup_price` con el redondeo, y `guard_product_capabilities` para que porcentaje y redondeo cuenten como precio, que alcanza con «editar precios».
- **Funciones:** `retail_update_product_pricing` edita porcentaje y redondeo de un producto. `retail_set_store_pricing` guarda la ganancia por defecto y el redondeo, y si el redondeo cambia recalcula en el momento los precios por costo que usan el del comercio. Reemplaza `retail_add_from_global_catalog` para aceptar porcentaje sobre costo.
- No cambia ventas, precios manuales ni listas derivadas.

## Ajuste masivo de ganancia

**Pendiente de aplicar:** [202611030008_bulk_markup_adjust.sql](supabase/migrations/202611030008_bulk_markup_adjust.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611030007_cost_based_pricing.sql`. Agrega `retail_bulk_update_pricing`, que cambia la ganancia sobre costo (y si se pide, el redondeo) de hasta 500 productos por vez, con el permiso de editar precios. La base recalcula cada precio. Se omiten, informándolos, los productos que cambiaron de precio en otro dispositivo, los que no tienen costo y los que ya no se venden. No cambia datos al aplicarla.

## Historial de precios

**Pendiente de aplicar:** [202611040001_product_price_history.sql](supabase/migrations/202611040001_product_price_history.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611030008_bulk_markup_adjust.sql`. Agrega `retail_product_price_history`, de solo lectura y de a un producto por vez, para quienes editan precios o productos. Junta los cambios de `retail_audit_log`, los costos de `retail_stock_movements` y, para el tiempo anterior al registro, el precio más cobrado por día en `retail_sales`. No cambia datos.

## Evolución de precios por grupo

**Pendiente de aplicar:** [202611040002_price_index_by_group.sql](supabase/migrations/202611040002_price_index_by_group.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611040001_product_price_history.sql`. Agrega `retail_price_index`, de solo lectura, para quienes editan precios o productos. Calcula índices de costo y precio (base 100) y la ganancia promedio por categoría, marca o proveedor, ponderados por unidades vendidas, a partir de `retail_audit_log`, `retail_stock_movements` y `retail_sales`. No cambia datos.

## Movimientos por medio en la conciliación

**Pendiente de aplicar:** [202611040003_reconciliation_sales_detail.sql](supabase/migrations/202611040003_reconciliation_sales_detail.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611040002_price_index_by_group.sql`. Agrega `retail_reconciliation_detail`, de solo lectura y con el mismo permiso que la conciliación. Devuelve las ventas, devoluciones y cobros de fiado de un medio en el período, con las mismas reglas que `retail_bank_reconciliation`, así la suma coincide con «Vendido». No cambia datos.

## Conciliación como informe para el contador

**Pendiente de aplicar:** [202611040004_reconciliation_totals.sql](supabase/migrations/202611040004_reconciliation_totals.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611040003_reconciliation_sales_detail.sql`. Reemplaza `retail_reconciliation_detail` para devolver los totales separados (ventas, devoluciones y cobros de fiado, con cantidades) y aceptar un límite de hasta 20.000 movimientos al exportar. La app ya no carga liquidaciones. `retail_bank_deposits` y sus funciones quedan en la base sin cambios, y las comisiones ya cargadas siguen contando en Ganancias. No cambia datos.

## Presentaciones de producto (display)

**Pendiente de aplicar:** [202611040005_product_presentations.sql](supabase/migrations/202611040005_product_presentations.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611040004_reconciliation_totals.sql`. Agrega `retail_products.display_size` (unidades por display, opcional), con la condición de que el bulto (`pack_size`) sea múltiplo del display. El stock y el costo siguen por unidad. Los productos existentes quedan sin display y no cambian.

## Cuentas de banco y billeteras

**Pendiente de aplicar:** [202611040006_money_accounts.sql](supabase/migrations/202611040006_money_accounts.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611040005_product_presentations.sql`.

- **Tablas:** `retail_money_accounts`, con las cuentas, y `retail_money_account_methods`, con qué medio de pago cae en qué cuenta y desde cuándo.
- **Saldo de cada cuenta:** usa `retail_location_funds`, igual que sucursales y depósito, más lo cobrado por sus medios. Lo cobrado lo calcula `retail_private.money_account_inflow`, con las mismas reglas que la conciliación.
- **Funciones:** reemplaza `retail_move_location_funds` para aceptar cuentas y controlar su saldo disponible. Agrega `retail_money_accounts_summary`, `retail_save_money_account` y `retail_archive_money_account`, con el permiso `manage_funds`.
- No cambia ventas, turnos, arqueos ni saldos existentes.

## Retiros con su origen en la conciliación

**Pendiente de aplicar:** [202611040007_money_movements_report.sql](supabase/migrations/202611040007_money_movements_report.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611040006_money_accounts.sql`. Agrega `retail_money_movements_report`, de solo lectura y con el mismo permiso que la conciliación. Devuelve las cuentas, con lo cobrado en el período y su saldo, y los retiros e ingresos de las cajas junto con los movimientos de sucursales, depósito y cuentas, con su origen y su destino. No cambia datos.

## Panel de plataforma y uso de IA

**Pendiente de aplicar:** [202611060001_platform_admin_panel.sql](supabase/migrations/202611060001_platform_admin_panel.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611040007_money_movements_report.sql`.

- **Tablas privadas, sin acceso desde la API:** `retail_private.ai_usage`, con el uso de IA que informa cada dispositivo (comercio, usuario, pantalla, modelo, tokens y error), y `retail_private.platform_store_notes`, con el estado y la nota interna de cada comercio.
- **Registro de IA:** `retail_log_ai_usage` lo llama la app después de cada consulta a Groq. Solo atribuye el uso a un comercio del que la persona es miembro y descarta más de 60 registros por minuto y usuario. Es orientativo: Groq se llama desde el navegador.
- **Lectura del panel:** `retail_admin_overview`, `retail_admin_stores`, `retail_admin_store_detail`, `retail_admin_users`, `retail_admin_ai_usage` y `retail_admin_platform_admins`, de solo lectura. `retail_admin_save_store_note` guarda el seguimiento. Todas exigen estar en `retail_private.platform_admins`; ninguna agrega ni quita administradores.
- No cambia ventas, productos, permisos ni datos existentes.

## Suspensión de comercios

**Pendiente de aplicar:** [202611060002_store_suspension.sql](supabase/migrations/202611060002_store_suspension.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611060001_platform_admin_panel.sql`.

- **Tablas privadas:** `retail_private.store_suspensions` (comercios suspendidos, con motivo) y `retail_private.store_suspension_log` (historial).
- **Bloqueo efectivo:** reemplaza `retail_private.role_for`, `retail_private.has_permission` y `retail_private.require_permission` con la condición `retail_private.store_suspended`. Con ellas dejan de valer las políticas RLS y las funciones que dependen de esos permisos. También reemplaza `retail_private.can_read_voucher` y agrega una política restrictiva en `retail_branches`, que miraban la membresía directo. Los administradores de plataforma quedan exceptuados.
- **Sin conexión:** `retail_sync_operation` (mismo cuerpo de `202610280003`) responde primero con el código `RS001`. La app deja esas operaciones pendientes, sin error, y las reenvía al reactivar.
- **Funciones nuevas:** `retail_my_suspended_stores` (la app explica el bloqueo), `retail_admin_suspend_store` y `retail_admin_reactivate_store`, solo para administradores de plataforma. Reemplaza `retail_admin_overview`, `retail_admin_stores` y `retail_admin_store_detail` para mostrar la suspensión.
- No cambia datos al aplicarla: ningún comercio queda suspendido. Los avisos push programados no consultan la suspensión.

## IA desde el servidor

**Pendiente de aplicar:** [202611060003_ai_server_limits.sql](supabase/migrations/202611060003_ai_server_limits.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611060002_store_suspension.sql`. Después desplegar [supabase/functions/ai-proxy](supabase/functions/ai-proxy/index.ts).

- **Por qué:** con `VITE_GROQ_API_KEY` la clave viaja dentro de la app y cualquiera puede copiarla. Con `ai-proxy`, la clave queda como secreto de Supabase y la base decide cada consulta.
- **Autorización:** `retail_ai_authorize` (con la sesión de la persona) revisa acceso al comercio y suspensión, el corte general, la configuración del comercio, el cupo diario de tokens y un freno de 30 consultas por minuto y persona. El cupo se controla antes de cada consulta, así que una consulta en curso puede pasarlo por poco.
- **Registro:** `retail_ai_record`, solo con la clave de servicio, guarda en `retail_private.ai_usage` los tokens que informa Groq, también en las respuestas por eventos.
- **Panel:** `retail_admin_ai_settings`, `retail_admin_save_ai_settings`, `retail_admin_store_ai_limit` y `retail_admin_save_store_ai_limit`. Al aplicarla la IA queda activa y sin límite, igual que antes.

Pasos, en este orden (no se ejecutaron desde este repositorio):

1. Aplicar la migración en el proyecto correcto.
2. Guardar el secreto: `supabase secrets set GROQ_API_KEY=...`. Opcional: `AI_ALLOWED_MODELS` (por defecto `llama-3.1-8b-instant,qwen/qwen3.8-27b`). Si `VITE_GROQ_MODEL` usa otro modelo, agregarlo ahí.
3. Desplegar: `supabase functions deploy ai-proxy`.
4. Quitar `VITE_GROQ_API_KEY` del entorno de la app publicada y volver a publicar. Sin esa variable, la app manda la IA al servidor; con ella, sigue llamando a Groq directo.
5. Cambiar la clave de Groq en su consola: la anterior estuvo visible en la app publicada.

## Planes y abonos

**Pendiente de aplicar:** [202611060004_plans_and_subscriptions.sql](supabase/migrations/202611060004_plans_and_subscriptions.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611060003_ai_server_limits.sql`.

- **Tablas privadas:** `retail_private.plans`, `retail_private.billing_settings` (plan y prueba para comercios nuevos, gracia), `retail_private.store_subscriptions` y `retail_private.subscription_payments` (ID de pedido como clave: un reintento no duplica).
- **Bloqueo automático sin tareas programadas:** reemplaza `retail_private.store_suspended` para que también bloquee un abono vencido pasada la gracia. Rige igual que la suspensión manual, incluida la cola sin conexión (`RS001`). `retail_my_suspended_stores` explica el vencimiento.
- **Límites:** triggers en `retail_branches`, `retail_registers` (cajas activas), `retail_members` y `retail_invitations`. Solo frenan altas nuevas; no cambian lo existente.
- **IA:** reemplaza `retail_ai_authorize`: manda la configuración propia del comercio, después el plan y por último la general. Corrige que una configuración propia sin cupo signifique sin límite.
- **Funciones:** `retail_my_subscription` (aviso al dueño) y, para administradores de plataforma, `retail_admin_plans`, `retail_admin_save_plan`, `retail_admin_billing_settings`, `retail_admin_save_billing_settings`, `retail_admin_store_subscription`, `retail_admin_set_store_plan`, `retail_admin_record_payment` y `retail_admin_billing_summary`. Reemplaza `retail_admin_stores` para mostrar plan y estado.
- **Al aplicarla no cambia nada para los comercios:** ninguno tiene abono y los comercios nuevos tampoco reciben uno hasta elegir un plan en la configuración.
- **Cobro automático:** todavía no. Los pagos se registran desde el panel; conectar Mercado Pago es un paso aparte.

## Avisos de la plataforma

**Pendiente de aplicar:** [202611060005_platform_announcements.sql](supabase/migrations/202611060005_platform_announcements.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611060004_plans_and_subscriptions.sql`.

- **Tablas privadas:** `retail_private.platform_announcements` (ID de pedido como clave: reintentar no duplica) y `retail_private.announcement_reads`.
- **Usuarios:** `retail_my_announcements` devuelve hasta 5 avisos vigentes y no leídos, según la membresía directa (también con el comercio suspendido). `retail_dismiss_announcement` lo marca como leído.
- **Push:** agrega el tipo `platform` y la columna `announcement_id` a `retail_push_deliveries`. Reemplaza `retail_claim_push` (misma lógica de `202610140001`) para entregar lotes de 100 y el título y texto del aviso; un aviso cancelado o vencido se omite.
- **Panel:** `retail_admin_announcement_reach`, `retail_admin_send_announcement`, `retail_admin_announcements` y `retail_admin_cancel_announcement`, solo para administradores de plataforma.
- **Despliegue aparte:** volver a desplegar `push-dispatch` (`supabase functions deploy push-dispatch`): ahora repite lotes durante hasta 40 segundos por minuto. El service worker acepta abrir Inicio desde un aviso; llega a los dispositivos al publicar la app.

## Push para todas las personas del comercio

**Pendiente de aplicar:** [202611060006_push_for_all_members.sql](supabase/migrations/202611060006_push_for_all_members.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611060005_platform_announcements.sql`.

- Reemplaza `retail_save_push` (misma definición de `202610140001`): cualquier miembro registra su dispositivo; para cajeros y supervisores se guardan desactivados stock bajo y cierres de caja.
- La política `own_device` deja ver la suscripción propia a cualquier miembro. `retail_request_push_test` admite la prueba para cualquier miembro.
- Reemplaza `retail_claim_push` (definición de `202611060005`): la prueba vale para cualquier miembro; stock bajo y cierres de caja siguen exigiendo dueño o administrador. `enqueue_push` no cambia.

## Publicidad

**Pendiente de aplicar:** [202611060007_advertising.sql](supabase/migrations/202611060007_advertising.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611060006_push_for_all_members.sql`.

- **Tablas privadas:** `retail_private.ad_advertisers`, `ad_campaigns` (lugar, textos, contacto, imagen, fechas, segmentación, topes y precio acordado), `ad_items` (códigos de barras), `ad_daily` (vistas y contactos por campaña, comercio y día) y `ad_leads` (un contacto por campaña, comercio, producto y día).
- **Imágenes:** bucket público `retail-ads` (1 MB; JPG, PNG o WEBP). Solo administradores de plataforma suben o borran.
- **App:** `retail_ads` (solo lectura) devuelve la publicidad de un lugar para un comercio; Inicio solo a dueños y administradores. `retail_ad_track` registra vistas (hasta 1.000 por campaña, comercio y día) y contactos.
- **Planes:** agrega `ads_free` y reemplaza `retail_admin_plans` y `retail_admin_save_plan` (nuevo parámetro `p_ads_free`).
- **Panel:** `retail_admin_advertisers`, `retail_admin_save_advertiser`, `retail_admin_campaigns`, `retail_admin_campaign`, `retail_admin_save_campaign` y `retail_admin_set_campaign_paused`.
- No muestra nada hasta crear una campaña.

## Eliminar campañas y avisos

**Pendiente de aplicar:** [202611060008_delete_campaigns_and_notices.sql](supabase/migrations/202611060008_delete_campaigns_and_notices.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611060007_advertising.sql`.

- `retail_admin_delete_campaign` y `retail_admin_delete_announcement` borran uno; `retail_admin_purge_ended` cuenta (`p_preview`) o borra las campañas terminadas o los avisos vencidos o cancelados hace más de N días. Solo administradores de plataforma.
- Lo asociado se borra por cascada: productos, vistas y contactos de la campaña; lecturas y entregas push del aviso. Devuelven las imágenes sin uso y el panel las quita del bucket `retail-ads`.
- No borra nada al aplicarla.

## Códigos por presentación

**Pendiente de aplicar:** [202611060009_product_presentation_codes.sql](supabase/migrations/202611060009_product_presentation_codes.sql), incluida en `supabase/schema.sql`. Aplicarla después de `202611060008_delete_campaigns_and_notices.sql`.

- Agrega a `retail_products` `display_code` (EAN-13 del display), `pack_code` (DUN-14 del bulto) y `pallet_packs`, con permiso de edición. Un trigger impide repetir un código de display o bulto entre productos activos o entre presentaciones; los códigos de unidad ya cargados no se revisan.
- Reemplaza `retail_save_product_at_branch_before_audit` para admitir también `display_size`, los códigos, `pallet_packs`, `price_rounding` y `price_pending` con inventario por sucursal.

## Recibos de movimientos

**Pendiente de aplicar:** [202611060010_movement_receipts.sql](supabase/migrations/202611060010_movement_receipts.sql), después de `202611060009_product_presentation_codes.sql`.

- Tabla privada `retail_receipt_counters` (por comercio y serie `income`/`payment`/`transfer`) y columna `receipt_number` en `retail_movements` y `retail_fund_transfers`, asignada por triggers al insertar. Los cierres automáticos de caja (`shift_id`) y las filas anteriores quedan sin número.
- Reemplaza `retail_movement_details` (DROP + CREATE) para devolver además `receipt_number` y `actor_email`.

## Permiso para editar el vencimiento

**Pendiente de aplicar:** [202611100001_product_expiry_grant.sql](supabase/migrations/202611100001_product_expiry_grant.sql), después de `202611060010_movement_receipts.sql`.

- `grant update(expiry_date)` en `retail_products`: la columna (202610200003) nunca tuvo permiso de edición y cambiar el vencimiento de un producto existente daba «permission denied». La app ya manda el vencimiento solo cuando cambia, así que guardar sin tocarlo funciona antes de aplicarla.

## Cuentas visibles en Plata

**Pendiente de aplicar:** [202611100002_money_accounts_summary_volatile.sql](supabase/migrations/202611100002_money_accounts_summary_volatile.sql), después de `202611100001_product_expiry_grant.sql`.

- `retail_money_accounts_summary` pasa de STABLE a VOLATILE. Siendo STABLE, PostgREST la corría en solo lectura y `require_permission` (que usa FOR SHARE) la hacía fallar siempre: las cuentas de banco y billetera no aparecían en Plata ni en sus selectores. No cambia el cálculo ni los permisos.

## Medio de cobro «Link de pago»

**Pendiente de aplicar:** [202611100003_payment_link_method.sql](supabase/migrations/202611100003_payment_link_method.sql), después de `202611100002_money_accounts_summary_volatile.sql`. **Aplicarla antes de cobrar con «Link de pago»**: sin ella el servidor rechaza esas ventas («Medio de pago inválido») y quedan como conflicto en la cola.

- Agrega `'Link'` a las restricciones CHECK que listan medios de pago (ventas, registros de ventas, movimientos de clientes, liquidaciones y cuentas) y a las listas escritas en las funciones vigentes (cobro, sincronización, devoluciones, fiado, registros, conciliación y cuentas). Lo hace sobre la definición actual de cada una, reemplazando solo esas listas exactas; el resto de cada función no cambia. Al aplicarla informa cuántas funciones actualizó.
- Link se comporta como QR o transferencia: no es efectivo, no toca la caja, se concilia aparte y puede asignarse a una cuenta.

## Altas rechazadas por el control de límites de plan

**Aplicada el 28/12/2026** (confirmado por el responsable: 101 migraciones): [202612280001_plan_limits_active_field.sql](supabase/migrations/202612280001_plan_limits_active_field.sql), después de `202611190001_tax_summary.sql`. Usar el paquete de `supabase/updates/`.

- Corrige `retail_private.enforce_plan_limits` (202611060004): leía `new.active` en sucursales, personas e invitaciones, que no tienen ese campo. Crear un comercio o sumar cualquiera de ellas fallaba con «record "new" has no field "active"». Solo cambia esa función; no modifica datos, permisos, límites ni mensajes.

## Migraciones aplicadas a mano después del 28/10 sin registrar

Consulta del responsable el 28/12/2026: el historial tiene 46 migraciones, hasta `202610280004_permanent_product_deletion.sql`, pero existen objetos de pasos posteriores (hasta `202611180001`). Los paquetes individuales se rechazan con «Falta registrar la migración anterior» y no cambian nada. **No insertar historial a mano ni ampliar el baseline.**

- [check_unregistered_migrations.sql](supabase/maintenance/check_unregistered_migrations.sql) es de solo lectura: compara estructura, permisos y pasos de datos con lo que deja cada migración, hasta `202612280001`. Informa pasos incompletos; no adopta nada.
- Resultado del 28/12/2026: todo coincide salvo `202611060008_delete_campaigns_and_notices.sql` (ausente) y `202612280001` (nueva). Las tablas de `retail_private` tienen RLS activado de más; no afecta, porque solo acceden funciones `security definer` del dueño.
- **Aplicado el 28/12/2026** (confirmado por el responsable: 100 migraciones): [adopt_unregistered_migrations_20261228.sql](supabase/maintenance/adopt_unregistered_migrations_20261228.sql). Vuelve a comparar todo en una transacción y se detiene sin cambios ante cualquier diferencia; aplica `202611060008` y registra las otras 53 como `adopted`. No hace falta repetirlo.
- Después se aplicó `202612280001` y el historial quedó en 101, completo. Las migraciones nuevas se aplican con su paquete de `supabase/updates/`, sin pegar el SQL suelto de `migrations/`. Los «Pendiente de aplicar» anteriores a esta fecha en este documento ya están aplicados.
