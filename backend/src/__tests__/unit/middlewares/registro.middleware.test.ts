import express from 'express';
import pino from 'pino';
import request from 'supertest';
import { BadRequestError, errorHandler } from '../../../middlewares/error.middleware';
import { registrarPeticiones } from '../../../middlewares/registro.middleware';

describe('registrarPeticiones', () => {
  let lineas: Record<string, any>[];
  let app: express.Express;

  beforeEach(() => {
    lineas = [];
    const registro = pino({}, { write: (linea: string) => void lineas.push(JSON.parse(linea)) });
    app = express();
    app.use(registrarPeticiones(registro));
    app.patch('/api/citas/cancelar/:token', (_req, res) => void res.json({}));
    app.get('/api/clientes', (_req, res) => void res.json({}));
    app.get('/esperado', () => {
      throw new BadRequestError('El email laura@example.com no sirve');
    });
    app.get('/inesperado', () => {
      throw new Error('Algo se rompió');
    });
    app.use(errorHandler);
  });

  it('registra una línea por petición, con el id que recibe el cliente', async () => {
    const { headers } = await request(app).get('/api/clientes').expect(200);

    expect(lineas).toHaveLength(1);
    expect(lineas[0]).toMatchObject({
      id: headers['x-request-id'],
      metodo: 'GET',
      ruta: '/api/clientes',
      estado: 200,
      ms: expect.any(Number),
    });
  });

  it('no registra tokens, encabezados, búsquedas ni contenido', async () => {
    await request(app)
      .patch('/api/citas/cancelar/secreto-1?x=secreto-2')
      .set('Authorization', 'Bearer secreto-3')
      .send({ password: 'secreto-4' })
      .expect(200);
    await request(app).get('/api/clientes?q=secreto-5').expect(200);

    expect(lineas[0].ruta).toBe('/api/citas/cancelar/[oculto]');
    expect(JSON.stringify(lineas)).not.toContain('secreto');
  });

  it('de un error esperado registra el código, no el mensaje', async () => {
    await request(app).get('/esperado').expect(400);

    expect(lineas[0]).toMatchObject({ level: 30, estado: 400, codigo: 'BAD_REQUEST' });
    expect(JSON.stringify(lineas)).not.toContain('laura@example.com');
  });

  it('de un error inesperado registra el detalle', async () => {
    await request(app).get('/inesperado').expect(500);

    expect(lineas).toHaveLength(1);
    expect(lineas[0]).toMatchObject({
      level: 50,
      estado: 500,
      err: { message: 'Algo se rompió', stack: expect.any(String) },
    });
  });
});
