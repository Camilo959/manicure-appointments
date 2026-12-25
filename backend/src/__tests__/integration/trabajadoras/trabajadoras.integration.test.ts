import { randomUUID } from 'node:crypto';
import request from 'supertest';
import app from '../../../app';
import prisma from '../../../config/prisma';
import { crearCita, crearTrabajadora, tokenDe } from '../../setup/test-helpers';

const RUTA = '/api/trabajadoras';
const nueva = { nombre: 'Ana López', email: 'ana@example.com', password: 'Password123' };

describe('Trabajadoras', () => {
  let admin: string;

  beforeEach(async () => {
    admin = `Bearer ${await tokenDe('ADMIN')}`;
  });

  const enviar = (metodo: 'get' | 'post' | 'put' | 'patch' | 'delete', ruta: string, datos = {}) =>
    request(app)[metodo](ruta).set('Authorization', admin).send(datos);

  const estado = (id: string) =>
    prisma.trabajadora.findUniqueOrThrow({
      where: { id },
      select: { activa: true, user: { select: { activo: true } } },
    });

  it.each([
    ['post', RUTA],
    ['get', `${RUTA}/id`],
    ['put', `${RUTA}/id`],
    ['patch', `${RUTA}/id/estado`],
    ['delete', `${RUTA}/id`],
  ] as const)('solo el admin puede usar %s %s', async (metodo, ruta) => {
    const trabajadora = `Bearer ${await tokenDe('TRABAJADORA')}`;

    await request(app)[metodo](ruta).expect(401);
    await request(app)[metodo](ruta).set('Authorization', trabajadora).expect(403);
  });

  describe('crear', () => {
    it('le permite iniciar sesión, sin distinguir mayúsculas en el email', async () => {
      const datos = { ...nueva, email: 'Ana@Example.com' };
      const { body } = await enviar('post', RUTA, datos).expect(201);

      expect(body.trabajadora).toMatchObject({ nombre: nueva.nombre, activa: true });
      expect(body.trabajadora.user.email).toBe(nueva.email);
      expect(JSON.stringify(body)).not.toContain('password');

      const sesion = await request(app)
        .post('/api/auth/login')
        .send({ email: 'ANA@example.com', password: nueva.password })
        .expect(200);
      expect(sesion.body.data.user.rol).toBe('TRABAJADORA');
    });

    it('rechaza un email repetido', async () => {
      await enviar('post', RUTA, nueva).expect(201);

      const { body } = await enviar('post', RUTA, nueva).expect(409);
      expect(body.error).toBe('EMAIL_DUPLICATE');
    });

    it.each([
      { nombre: 'ab' },
      { email: 'no-es-email' },
      { password: 'corta1A' },
      { password: 'sinmayusculas1' },
      { password: 'SinNumeros' },
    ])('rechaza datos inválidos: %j', async (dato) => {
      const { body } = await enviar('post', RUTA, { ...nueva, ...dato }).expect(400);

      expect(body.errors).toEqual([
        expect.objectContaining({ field: `body.${Object.keys(dato)[0]}` }),
      ]);
    });
  });

  describe('consultar y actualizar', () => {
    it('indica si tiene citas agendadas', async () => {
      const { id } = await crearTrabajadora();
      const tieneCitas = async () =>
        (await enviar('get', `${RUTA}/${id}`).expect(200)).body.trabajadora.tieneCitasAgendadas;

      expect(await tieneCitas()).toBe(false);
      await crearCita({ trabajadoraId: id });
      expect(await tieneCitas()).toBe(true);
    });

    it('cambia solo los campos enviados', async () => {
      const { id, nombre } = await crearTrabajadora();

      const { body } = await enviar('put', `${RUTA}/${id}`, { email: nueva.email }).expect(200);

      expect(body.trabajadora).toMatchObject({ nombre, user: { email: nueva.email } });
    });

    it('rechaza el email de otro usuario y las peticiones sin cambios', async () => {
      await enviar('post', RUTA, nueva).expect(201);
      const { id } = await crearTrabajadora();

      await enviar('put', `${RUTA}/${id}`, { email: nueva.email }).expect(409);
      await enviar('put', `${RUTA}/${id}`, {}).expect(400);
    });

    it('responde 404 si no existe', async () => {
      const ruta = `${RUTA}/${randomUUID()}`;

      await enviar('get', ruta).expect(404);
      await enviar('put', ruta, { nombre: 'Otro nombre' }).expect(404);
      await enviar('patch', `${ruta}/estado`, { activa: false }).expect(404);
    });
  });

  describe('cambiar estado', () => {
    const cambiar = (id: string, activa: boolean) =>
      enviar('patch', `${RUTA}/${id}/estado`, { activa });

    it('desactiva y reactiva a la trabajadora junto con su usuario', async () => {
      await crearTrabajadora(); // El sistema no permite desactivar a la única activa
      const { id } = await crearTrabajadora();

      await cambiar(id, false).expect(200);
      expect(await estado(id)).toEqual({ activa: false, user: { activo: false } });

      await cambiar(id, true).expect(200);
      expect(await estado(id)).toEqual({ activa: true, user: { activo: true } });
    });

    it('eliminar solo la desactiva', async () => {
      await crearTrabajadora();
      const { id } = await crearTrabajadora();

      await enviar('delete', `${RUTA}/${id}`).expect(200);

      expect(await estado(id)).toEqual({ activa: false, user: { activo: false } });
    });

    it('no desactiva a la única trabajadora activa', async () => {
      const { id } = await crearTrabajadora();
      await crearTrabajadora({ activa: false });

      const { body } = await cambiar(id, false).expect(400);
      expect(body.error).toBe('LAST_ACTIVE_TRABAJADORA');
    });

    it('no desactiva a quien tiene citas futuras; las pasadas o canceladas no cuentan', async () => {
      await crearTrabajadora();
      const { id } = await crearTrabajadora();
      await crearCita({ trabajadoraId: id, enHoras: -48, estado: 'COMPLETADA' });
      await crearCita({ trabajadoraId: id, estado: 'CANCELADA' });
      const futura = await crearCita({ trabajadoraId: id });

      const { body } = await cambiar(id, false).expect(400);
      expect(body.error).toBe('HAS_APPOINTMENTS');

      await prisma.cita.update({ where: { id: futura.id }, data: { estado: 'CANCELADA' } });
      await cambiar(id, false).expect(200);
    });
  });
});
