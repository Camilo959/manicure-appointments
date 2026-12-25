import { randomUUID } from 'node:crypto';
import request from 'supertest';
import app from '../../../app';
import prisma from '../../../config/prisma';
import { crearCita, crearServicio, tokenDe } from '../../setup/test-helpers';

const RUTA = '/api/servicios';
const nuevo = { nombre: 'Manicure', duracionMinutos: 60, precio: 30000 };

describe('Servicios', () => {
  let admin: string;

  beforeEach(async () => {
    admin = `Bearer ${await tokenDe('ADMIN')}`;
  });

  const enviar = (metodo: 'post' | 'put' | 'patch', ruta: string, datos: object) =>
    request(app)[metodo](ruta).set('Authorization', admin).send(datos);

  describe('permisos', () => {
    it.each([
      ['post', RUTA],
      ['put', `${RUTA}/id`],
      ['patch', `${RUTA}/id/estado`],
    ] as const)('solo el admin puede usar %s %s', async (metodo, ruta) => {
      const trabajadora = `Bearer ${await tokenDe('TRABAJADORA')}`;

      await request(app)[metodo](ruta).send(nuevo).expect(401);
      await request(app)[metodo](ruta).set('Authorization', trabajadora).send(nuevo).expect(403);
    });

    it('el personal consulta un servicio, el cliente no', async () => {
      const { id } = await crearServicio();
      const consultar = async (rol: 'TRABAJADORA' | 'CLIENTE') =>
        request(app)
          .get(`${RUTA}/${id}`)
          .set('Authorization', `Bearer ${await tokenDe(rol)}`);

      expect((await consultar('TRABAJADORA')).body.servicio.id).toBe(id);
      expect((await consultar('CLIENTE')).status).toBe(403);
    });
  });

  describe('crear', () => {
    it('crea el servicio activo', async () => {
      const { body } = await enviar('post', RUTA, nuevo).expect(201);

      expect(body.servicio).toMatchObject({ ...nuevo, activo: true });
    });

    it('rechaza un nombre repetido, sin distinguir mayúsculas ni espacios', async () => {
      await enviar('post', RUTA, nuevo).expect(201);

      const { body } = await enviar('post', RUTA, { ...nuevo, nombre: ' MANICURE ' }).expect(409);
      expect(body.error).toBe('NOMBRE_DUPLICADO');
    });

    it.each([
      { nombre: 'ab' },
      { duracionMinutos: 0 },
      { duracionMinutos: 481 },
      { precio: 0 },
      { precio: 1000.5 },
    ])('rechaza datos inválidos: %j', async (dato) => {
      const { body } = await enviar('post', RUTA, { ...nuevo, ...dato }).expect(400);

      expect(body.errors).toEqual([
        expect.objectContaining({ field: `body.${Object.keys(dato)[0]}` }),
      ]);
    });
  });

  describe('actualizar', () => {
    it('cambia solo los campos enviados', async () => {
      const { id, nombre } = await crearServicio();

      const { body } = await enviar('put', `${RUTA}/${id}`, { precio: 45000 }).expect(200);

      expect(body.servicio).toMatchObject({ nombre, precio: 45000, duracionMinutos: 60 });
    });

    it('no permite desactivar el servicio saltándose las reglas', async () => {
      const { id } = await crearServicio();

      await enviar('put', `${RUTA}/${id}`, { precio: 45000, activo: false }).expect(200);

      const servicio = await prisma.servicio.findUniqueOrThrow({ where: { id } });
      expect(servicio).toMatchObject({ precio: 45000, activo: true });
    });

    it('rechaza el nombre de otro servicio, pero acepta el propio', async () => {
      const uno = await crearServicio();
      const otro = await crearServicio();

      await enviar('put', `${RUTA}/${uno.id}`, { nombre: otro.nombre }).expect(409);
      await enviar('put', `${RUTA}/${uno.id}`, { nombre: uno.nombre.toUpperCase() }).expect(200);
    });

    it('responde 404 si no existe', async () => {
      await enviar('put', `${RUTA}/${randomUUID()}`, { precio: 1 }).expect(404);
    });
  });

  describe('cambiar estado', () => {
    const cambiar = (id: string, activo: boolean) =>
      enviar('patch', `${RUTA}/${id}/estado`, { activo });

    it('desactiva y reactiva', async () => {
      await crearServicio(); // El sistema no permite desactivar el único activo
      const { id } = await crearServicio();

      expect((await cambiar(id, false).expect(200)).body.servicio.activo).toBe(false);
      expect((await cambiar(id, true).expect(200)).body.servicio.activo).toBe(true);
    });

    it('no desactiva el único servicio activo', async () => {
      const { id } = await crearServicio();
      await crearServicio({ activo: false });

      const { body } = await cambiar(id, false).expect(400);
      expect(body.error).toBe('UNICO_SERVICIO_ACTIVO');
    });

    it('no desactiva uno con citas futuras; las pasadas o canceladas no cuentan', async () => {
      await crearServicio();
      const { id } = await crearServicio();
      await crearCita({ servicioId: id, enHoras: -48, estado: 'COMPLETADA' });
      await crearCita({ servicioId: id, estado: 'CANCELADA' });
      const futura = await crearCita({ servicioId: id });

      const { body } = await cambiar(id, false).expect(409);
      expect(body.error).toBe('SERVICIO_CON_CITAS_FUTURAS');

      await prisma.cita.update({ where: { id: futura.id }, data: { estado: 'CANCELADA' } });
      await cambiar(id, false).expect(200);
    });
  });
});
