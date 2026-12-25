import express from 'express';
import request from 'supertest';
import { errorHandler } from '../../../middlewares/error.middleware';
import { crearLimitador } from '../../../middlewares/rate-limit.middleware';

describe('crearLimitador', () => {
  it('responde 429 al superar el límite', async () => {
    const app = express();
    app.get('/', crearLimitador({ windowMs: 60_000, limit: 2 }), (_req, res) => {
      res.sendStatus(200);
    });
    app.use(errorHandler);

    await request(app).get('/').expect(200);
    await request(app).get('/').expect(200);
    const respuesta = await request(app).get('/').expect(429);

    expect(respuesta.body.error).toBe('RATE_LIMIT');
    expect(respuesta.headers['retry-after']).toBeDefined();
  });
});
