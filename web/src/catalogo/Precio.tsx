const formatoPesos = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
});

export function Precio({ valor }: { valor: number }) {
  return <span>{formatoPesos.format(valor)}</span>;
}
