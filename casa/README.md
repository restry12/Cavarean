# Tu hogar

La página `/hogar`: una casa 3D donde aparece, como un objeto, cada cosa que la persona enseñó, aprendió o contó. Lo nuevo trae un círculo rojo. Al tocarlo, la casa se acerca y lo dice: «¡Gracias a Elena aprendiste a hacer pan amasado!».

- Los datos vienen de `GET /api/hogar` con la sesión de siempre. Nadie agrega nada a mano.
- Qué objeto toca lo decide `src/elegir.js` con el título y la categoría, sin IA. La misma guía da el mismo objeto a quien enseña y a quien aprende.
- Qué ya se vio se guarda en el aparato (`saberes-hogar:<persona>`).
- La casa muestra hasta 6 cosas por habitación, primero las nuevas. El resto está en `/hogar/?lista`, que también es lo que ven los celulares sin 3D.
- `/hogar/?mock=1` muestra el ejemplo de Rosa, sin cuenta ni backend.

`public/hogar/` es lo armado y va en el repo, porque Vercel publica `public/` tal cual. Después de cambiar algo aquí:

```
cd casa && npm install && npm test && npm run armar
```
