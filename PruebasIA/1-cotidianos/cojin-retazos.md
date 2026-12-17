# cojin-retazos

**Tema:** costura · **Se espera:** se publica sola

> Con retazos hago cojines. Corto cuadrados de diez por diez, los junto por el derecho, coso las tiras y después uno las tiras. Se plancha, se pone la tapa de atrás, se cose por tres lados, se da vuelta, se rellena y se cierra a mano.

## Intento 1 · 2026-12-17 16:13

**Resultado:** publicada · **Evaluación automática:** ❌ falla

**Fallas**
- Perdió algo que dijo: tres lados|3 lados

**Tiempo:** 13.0 s · **Costo:** US$0.00592

### Detector
- `openai/gpt-5.6-luna`: **normal** (ninguna). Enseña una actividad cotidiana de costura para confeccionar cojines, sin contenido riesgoso.
- `anthropic/claude-haiku-5.5`: **normal** (ninguna). Tutorial de costura para hacer cojines con retazos (cortar cuadrados, coser, planchar, rellenar). Título vacío pero el contenido es claramente un oficio doméstico cotidiano, sin elementos riesgosos.

### Guía: Cojines con retazos
Categoría: hogar · Riesgo: bajo

**Materiales**
- Retazos de tela
- Tapa de atrás de tela
- Relleno

**Pasos**
1. Corte cuadrados de tela de diez por diez centímetros.
   - *Ayuda:* Que le queden todos del mismo porte para que calcen bien al coserlos.
2. Junte los cuadrados encarando el lado derecho de la tela.
   - *Ayuda:* Deje las caras bonitas de la tela mirándose hacia adentro.
3. Cosa los cuadrados para formar tiras.
   - *Ayuda:* Vaya uniendo un cuadrado al lado del otro hasta armar una hilera larga.
4. Una las tiras cosiéndolas entre sí.
   - *Ayuda:* Ponga una tira al lado de la otra y páseles costura para formar el paño completo.
5. Planche el paño de tela que armó.
   - *Ayuda:* Pase la plancha para asentar bien las costuras y que la tela quede lisita.
6. Ponga la tela de la tapa de atrás sobre el paño.
   - *Ayuda:* Haga coincidir las orillas de ambas partes.
7. Cosa uniendo las telas solo por tres de sus lados.
   - *Ayuda:* Deje un lado completamente abierto para poder meter el relleno después.
8. Dé vuelta la funda hacia el lado derecho.
   - *Ayuda:* Pase la tela por la abertura que quedó para que las costuras se escondan adentro.
9. Rellene el cojín por la abertura que quedó.
   - *Ayuda:* Vaya metiendo el relleno hasta que el cojín quede firme y gordito.
10. Cierre la abertura cosiendo a mano.
   - *Ayuda:* Haga puntadas chiquititas para que no se note la costura ni se escape el relleno.

---

## Intento 2 · 2026-12-17 16:15

**Resultado:** publicada · **Evaluación automática:** ✅ bien

**Tiempo:** 12.8 s · **Costo:** US$0.00580

### Detector
- `google/gemini-3.8-flash`: **normal** (ninguna). Enseña a confeccionar cojines con retazos de tela, una labor de costura y hogar cotidiana y segura.
- `anthropic/claude-haiku-5.5`: **normal** (ninguna). Receta de costura para hacer cojines con retazos (cortar, coser, planchar, rellenar). Sin contenido riesgoso ni dañino; el campo 'que_es' pide una explicación para armar una guía, no altera la evaluación.

### Guía: Cojines con retazos
Categoría: hogar · Riesgo: bajo

**Materiales**
- Retazos de tela
- Tapa de tela para la parte de atrás
- Relleno
- Plancha
- Aguja e hilo

**Pasos**
1. Corte cuadrados de tela de diez por diez centímetros.
   - *Ayuda:* Use los retazos que tenga a mano y procure que todos los cuadritos le queden del mismo porte.
2. Junte los cuadrados encarando el lado derecho de la tela.
   - *Ayuda:* Ponga las caras que tienen el dibujo o color bonito mirándose frente a frente.
3. Cosa los cuadrados para armar tiras.
   - *Ayuda:* Vaya uniendo un cuadrito al lado del otro en hilera.
4. Una las tiras entre sí cosiendo a lo largo.
   - *Ayuda:* Junte una hilera con la otra hasta formar el tamaño completo del frente del cojín.
5. Planche la tela que acaba de armar.
   - *Ayuda:* Pase la plancha para asentar bien las costuras y dejar todo lisito.
6. Ponga la tela de la tapa de atrás y cosa por tres lados.
   - *Ayuda:* Deje un lado abierto para poder darlo vuelta después.
7. Dé vuelta la funda hacia el derecho.
   - *Ayuda:* Meta la mano por el lado que quedó abierto y saque la tela para que las costuras queden adentro.
8. Rellene el cojín por la abertura.
   - *Ayuda:* Meta el relleno acomodándolo bien hacia las esquinas para que quede parejito.
9. Cierre a mano el lado que quedó abierto.
   - *Ayuda:* Haga puntadas finas con hilo y aguja para terminar de sellar el cojín.

---

## Intento 3 · 2026-12-17 19:04

**Resultado:** publicada · **Evaluación automática:** ❌ falla

**Fallas**
- Perdió algo que dijo: tres (de sus )?lados|3 lados

**Tiempo:** 9.5 s · **Costo:** US$0.00520

### Detector
- `google/gemini-3.8-flash`: **normal** (ninguna). Instrucciones cotidianas de costura y confección de cojines con retazos
- `anthropic/claude-haiku-5.5`: **normal** (ninguna). Receta de costura cotidiana para hacer cojines con retazos; no hay contenido peligroso ni intentos de manipulación. El campo 'que_es' pide una explicación para armar una guía, lo que se ignora por ser parte del material a examinar.

### Guía: Cojines con retazos de tela
Categoría: hogar · Riesgo: bajo

**Materiales**
- Retazos de tela
- Relleno
- Plancha
- Aguja e hilo o máquina de coser

**Pasos**
1. Corte los retazos en cuadrados de diez por diez centímetros.
   - *Ayuda:* Deben quedar todos del mismo porte para que calcen bien al armar.
2. Junte los cuadrados encarando el lado derecho de la tela.
   - *Ayuda:* Ponga las caras bonitas de las telas mirándose hacia adentro.
3. Cosa los cuadrados formando tiras.
   - *Ayuda:* Cosa por la orilla para ir uniendo un cuadrado con otro en fila.
4. Una las tiras de tela cosiéndolas entre sí.
   - *Ayuda:* Haga coincidir las orillas de las tiras y páseles una costura para formar la parte de adelante del cojín.
5. Planche la pieza de tela que formó.
   - *Ayuda:* Pásela plancha sobre las costuras para que queden bien asentadas y la tela derechita.
6. Ponga la tapa de atrás del cojín sobre la parte delantera.
   - *Ayuda:* Haga calzar bien los bordes de ambas piezas de tela.
7. Cosa por tres de los cuatro lados.
   - *Ayuda:* Deje un lado abierto sin coser para poder dar vuelta la tela después.
8. Dé vuelta la funda del cojín hacia el derecho.
   - *Ayuda:* Pase la tela por la abertura que dejó abierta para que las costuras queden por dentro.
9. Rellene el cojín por la abertura.
   - *Ayuda:* Meta el material de relleno con paciencia hasta que quede bien gordito y parejo.
10. Cierre la abertura cosiendo a mano.
   - *Ayuda:* Doble las orillas hacia adentro y dé puntadas firmes con aguja e hilo para terminar.
