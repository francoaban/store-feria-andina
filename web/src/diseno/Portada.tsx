export function Portada() {
  return (
    <section id="inicio" className="portada" aria-labelledby="titulo-portada">
      <p className="portada__antetitulo">Hecho a mano en los Andes</p>
      <h1 id="titulo-portada" className="portada__titulo">
        Artesanías y sabores de la Puna, directo de quien los hace
      </h1>
      <p className="portada__texto">
        Textiles de llama, cerámica de barro y dulces regionales de productores del norte argentino.
      </p>
      <a href="#productos" className="boton-principal portada__accion">
        Ver productos
      </a>
    </section>
  );
}
