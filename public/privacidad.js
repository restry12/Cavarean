// «No medir en este aparato», para quien entra sin cuenta (public/medicion.js lee la misma marca).
// Con cuenta se apaga en Configuración, que además borra lo ya medido.
(() => {
  const MARCA = 'saberes-medicion';
  const boton = document.querySelector('#no-medir'), dice = document.querySelector('#no-medir-dice');
  const apagada = () => { try { return localStorage.getItem(MARCA) === 'no'; } catch (e) { return false; } };
  const pintar = () => { boton.textContent = apagada() ? 'Volver a medir en este aparato' : 'No medir en este aparato'; };
  boton.onclick = () => {
    try { apagada() ? localStorage.removeItem(MARCA) : localStorage.setItem(MARCA, 'no'); } catch (e) {
      dice.textContent = 'Su navegador no deja guardar esta elección.';
      return;
    }
    pintar();
    dice.textContent = apagada() ? 'Listo: en este aparato ya no medimos a quien entra sin cuenta.' : 'Listo: volvemos a medir en este aparato.';
  };
  pintar();
  boton.hidden = false;
})();
