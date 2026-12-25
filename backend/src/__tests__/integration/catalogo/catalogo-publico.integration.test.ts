import request from 'supertest';
import app from '../../../app';
import { crearServicio, crearTrabajadora, tokenDe } from '../../setup/test-helpers';

describe('Catálogo público', () => {
  it('muestra a un visitante solo los servicios activos', async () => {
    const activo = await crearServicio();
    await crearServicio({ activo: false });

    const publico = await request(app).get('/api/servicios').expect(200);
    const admin = await request(app)
      .get('/api/servicios')
      .set('Authorization', `Bearer ${await tokenDe('ADMIN')}`)
      .expect(200);

    expect(publico.body.servicios.map((s: { id: string }) => s.id)).toEqual([activo.id]);
    expect(admin.body.total).toBe(2);
  });

  it.each([undefined, 'CLIENTE'] as const)(
    'muestra solo id y nombre de las trabajadoras activas (rol: %s)',
    async (rol) => {
      const activa = await crearTrabajadora();
      await crearTrabajadora({ activa: false });

      const peticion = request(app).get('/api/trabajadoras');
      if (rol) peticion.set('Authorization', `Bearer ${await tokenDe(rol)}`);
      const respuesta = await peticion.expect(200);

      expect(respuesta.body.trabajadoras).toEqual([{ id: activa.id, nombre: activa.nombre }]);
    }
  );

  it('mantiene los datos de contacto para el personal', async () => {
    await crearTrabajadora();

    const respuesta = await request(app)
      .get('/api/trabajadoras')
      .set('Authorization', `Bearer ${await tokenDe('TRABAJADORA')}`)
      .expect(200);

    expect(respuesta.body.trabajadoras[0].email).toEqual(expect.any(String));
  });

  it('responde 401 si se envía un token inválido', async () => {
    await request(app).get('/api/servicios').set('Authorization', 'Bearer invalido').expect(401);
  });
});
