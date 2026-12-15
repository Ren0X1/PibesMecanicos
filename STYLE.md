# Libro (D1) — sistema de diseño

Pibes Mecánicos es un cuaderno de taller. Lo que se mira aquí son
cifras: kilómetros, fechas, euros. Todo lo demás está para que esas
cifras se lean rápido y sin ruido.

El sistema se llama **Libro**, como un buen libro de cuentas. Se
resume en una frase: *la interfaz va en tinta y el color es solo para
los datos.* Sustituye a «Acero» (grafito, esquinas rectas, rótulos en
mayúsculas).

---

## 1. La regla de oro

**Ningún valor de color, tipografía o medida se escribe suelto en
un componente.** Todo sale de `src/lib/theme.js`, que es la única
fuente. Si hace falta un color nuevo, se añade allí.

`theme` es un `Proxy`: al leer `theme.data` devuelve el color que
toca **en ese momento**. Por eso:

```js
// MAL: se congela el color del tema con el que arrancó la página
const PANEL = { background: theme.card }

// BIEN: se resuelve en cada pintado
const panel = () => ({ background: theme.card })
```

Lo mismo con los objetos de `css`: son *getters*, no constantes.

---

## 2. Color

### Tinta y datos, que no es lo mismo

| Campo | Qué es | Dónde |
|-------|--------|-------|
| `theme.accent` | la **tinta** de la interfaz: negro en claro, blanco en oscuro | botones, lo seleccionado, las pestañas |
| `theme.accentInk` | el texto que va encima de la tinta | dentro de esos botones |
| `theme.data` | el **color de los datos**, el que elige el usuario (azul de serie) | gráficas, «hoy» en la carretera, lo que viene |

Si dudas: ¿se pulsa? Tinta. ¿Es información? Color de datos. El
dinero va en tinta.

### Fondo y superficies

| Papel        | Claro     | Oscuro    | Para qué |
|--------------|-----------|-----------|----------|
| `bg`         | `#f2f4f7` | `#0f1113` | el fondo de todo |
| `card`       | `#ffffff` | `#17191c` | tarjetas |
| `raised`     | `#eef0f3` | `#1f2226` | botones secundarios, la fila elegida |
| `border`     | `#e3e6ea` | `#26292e` | el filete de siempre |
| `rule`       | `#d4d7dc` | `#3a3e44` | el filete que separa de verdad |
| `scrim`      | negro 42 % | negro 60 % | el velo detrás de un formulario |

### Texto

`white` para titulares y cifras, `text` para el cuerpo, `muted`
para lo secundario y `mutedLight` para lo que casi no importa.

### Estado

Verde, ámbar y rojo significan siempre lo mismo —al día, próximo,
vencido— y no se usan para decorar. Por eso entre los colores de
datos no hay ni verde menta ni rojo cereza. Sus nombres salen del
diccionario, con `t('accent.<id>')`.

---

## 3. Tipografía

| Familia         | Dónde |
|-----------------|-------|
| **Geist**       | todo el texto; los titulares, a peso 600 |
| **Geist Mono**  | las cifras (`css.num`), con `tabular-nums` |

- **Nada en mayúsculas**: los rótulos (`css.lbl`) son texto normal, en
  `muted`.
- Los iconos son de línea (lucide), del color del texto que los
  rodea. Los mantenimientos llevan el suyo en `src/lib/maintIcons.jsx`.
  **Nada de emojis** en pantalla, salvo el 🔧 de la aplicación.
- Lo que se ha pasado va con un menos: `−1.250 km`, con el «tocaba a»
  debajo.

---

## 4. Forma y movimiento

- Radio de 8 px en tarjetas, 6 en botones y campos, 10 en formularios.
- Sin degradados. Sombra solo en lo que flota de verdad: un menú o
  el panel de notificaciones.
- Un icono con su botón va centrado y con sitio para el dedo.

Las animaciones son de **Motion** (`motion/react-m`) y las curvas y
los tiempos salen de `MOTION`, en `theme.js`. Lo que entra frena al
llegar, lo que se va tarda menos, y nunca hay rebote. Las piezas
están en `Motion.jsx`: `Roll` (la cifra que rueda), `Entra` (la
pantalla que aparece), `Crece` (la barra) y `Pliega` (lo que se abre).

Con el «movimiento reducido» del sistema puesto, las cosas llegan a
su sitio sin viajar. Si no ves animaciones en Windows, mira primero
Accesibilidad → Efectos visuales.

---

## 5. Maqueta

Cuatro anchuras, y el corte es de **anchura, no de dispositivo**:
un iPad de lado tiene sitio para dos columnas aunque se maneje con
el dedo.

| Desde     | Qué pasa |
|-----------|----------|
| 0         | una columna, cabecera y barra de secciones abajo, gestos |
| **1024**  | dos columnas: contenido y columna fija de contexto (iPad mini de lado) |
| **1400**  | la columna de contexto se ensancha; los grupos pasan a tres columnas |
| **1800**  | el contenido se ensancha hasta 1760 px |

La anchura máxima del contenido vive en una variable de CSS,
`--pm-max`. En el ordenador la navegación es una **barra lateral**
fija de 240 px (`Nav.jsx`), que dice su ancho en `--pm-side`: todo
lo que vaya con `position: fixed` tiene que contar con ella.

### El lenguaje de dos columnas

Es el elegido para todas las pantallas anchas y vive en
`src/components/TwoColumn.jsx`:

- **Izquierda:** el contenido, lo que cambia.
- **Derecha:** lo que hay que mirar hoy. Se queda pegada al hacer
  scroll (`position: sticky`) y **no cambia al cambiar de
  pestaña**.

Piezas que aporta: `Panel`, `Figure` (una cifra grande con su
rótulo), `Row` (rótulo y cifra con filete) y `AttentionList` (lo
que reclama atención, con su filete de color al canto).

Cuando no hay sitio, la propiedad `narrow` decide: `below` (por
defecto), `above` o `hide`. Se usa `hide` para lo que en estrecho
ya está a un toque en otra pestaña; repetirlo solo alarga la
página.

### Lo que flota va en un portal

Los formularios (`Modal`) y las notificaciones se pintan con
`createPortal` en `body`. Las pantallas entran con un `transform`, y
dentro de algo transformado `position: fixed` deja de medirse contra
la ventana: los formularios salían por debajo de la pantalla del
móvil, tapados por la barra.

En el móvil suben desde abajo como una hoja; en el ordenador, los
formularios van centrados y las notificaciones al lado de la barra
lateral.

### El texto tiene que caber

Se prueba a **390 y a 360 px de verdad** y en los seis idiomas: el
alemán y el ruso son los que rompen las cajas. Antes que recortar con
puntos suspensivos, que el texto baje de línea; si lo que se corta es
el dato, siempre.

---

## 6. Gráficas

**Todas las series son de área**: `src/components/AreaChart.jsx`.
No queda ni una librería de gráficas en el proyecto.

Lo que no es una serie no lleva área. El reparto del gasto entre
vehículos (Resumen) es una **barra partida**: dos o tres `div` con
su anchura, en el color de datos cada vez más apagado. Antes era un área
entre dos matrículas, y la pendiente de en medio no significaba
nada. La barra de estado de la ficha (vencido · próximo · al día ·
sin apuntar) es lo mismo.

- Dos siluetas apiladas: abajo el combustible, arriba el total.
  La franja de en medio es el taller.
- El lienzo es `viewBox="0 0 100 100"` con
  `preserveAspectRatio="none"`: la misma gráfica sirve para una
  columna de 290 px y para un panel de 900. Los trazos no se
  estiran gracias a `vector-effect="non-scaling-stroke"`.
- **Nada que tenga forma o tamaño propio puede ir dentro del SVG**:
  un círculo saldría hecho un óvalo y el texto, deformado. El
  punto del mes y el rótulo van en HTML por encima.
- Al pasar el ratón o el dedo sale el mes y las cifras. El ancho
  se reparte en tantas franjas como datos, así que no hay que
  acertarle a la línea.

---

## 7. Texto

Todo lo que se lee pasa por `src/lib/strings.js`, en **seis
idiomas**: inglés (el de por defecto), español, chino, alemán,
francés y ruso. El diccionario está ordenado por clave, con los
seis idiomas en la misma línea, para que una traducción que falte
se vea de un vistazo.

Números, monedas y fechas se formatean con `fmtNum`, `fmtMoney`,
`fmtDate` y `fmtMonth`, que usan el `Intl` del idioma activo. No
se llama a `toLocaleString()` a pelo ni se fija un idioma.

Dos tests lo vigilan: uno comprueba que no haya claves repetidas
—la segunda pisa a la primera sin decir nada— y otro busca texto
en castellano metido directamente en las pantallas.

---

## 8. Lo que no se hace

- Escribir un color, una fuente o un texto a pelo en un componente.
- Usar el color de los datos en un botón, o la tinta en una gráfica.
- Declarar un objeto de estilo a nivel de módulo que lea `theme`.
- Poner degradados, mayúsculas o emojis.
- Usar una gráfica que no sea la de área.
- Pintar algo con `position: fixed` sin portal.
- Distinguir móvil de escritorio por el «user agent» o por el
  ancho de pantalla cuando lo que importa es cómo se apunta: para
  eso están `useIsTouch` y `useCanSwipe`.
