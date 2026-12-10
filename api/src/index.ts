import express from 'express';
import { rutasProductos } from './productos.ts';

const app = express();
const puerto = 3000;

app.use(express.json());
app.use('/productos', rutasProductos);

app.listen(puerto, () => {
  console.log(`API de Feria Andina en http://localhost:${puerto}`);
});
