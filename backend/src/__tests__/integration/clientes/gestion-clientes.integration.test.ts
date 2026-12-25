import { randomUUID } from 'node:crypto';
import request from 'supertest';
import app from '../../../app';
import prisma from '../../../config/prisma';
import { crearCita, tokenDe } from '../../setup/test-helpers';

const RUTA = '/api/clientes';

describe('Gestión de clientes por el personal', () => {
  let personal: string;
  let laura: { id: string };

  beforeEach(async () => {
    personal = `Bearer ${await tokenDe('TRABAJADORA')}`;
    laura = await prisma.cliente.create({
      data: { nombre: 'Laura Gómez', telefono: '+573001112233', email: 'laura@example.com' },
    });
    await prisma.cliente.create({ data: { nombre: 'Ana Ruiz', telefono: '+573009998877' } });
  });

  const consultar = (ruta: string) => request(app).get(ruta).set('Authorization', personal);
  const editar = (datos: object, id = laura.id) =>
    request(app).patch(`${RUTA}/${id}`).set('Authorization', personal).send(datos);

  it('exige autenticación y rol de personal', async () => {
    const cliente = `Bearer ${await tokenDe('CLIENTE')}`;

    for (const ruta of [RUTA, `${RUTA}/${laura.id}`, `${RUTA}/${laura.id}/citas`]) {
      await request(app).get(ruta).expect(401);
      await request(app).get(ruta).set('Authorization', cliente).expect(403);
    }
    const datos = { nombre: 'Otro nombre' };
    await request(app).patch(`${RUTA}/${laura.id}`).send(datos).expect(401);
    await request(app)
      .patch(`${RUTA}/${laura.id}`)
      .set('Authorization', cliente)
      .send(datos)
      .expect(403);
  });

  it('lista los clientes por nombre con su cantidad de citas', async () => {
    await crearCita({ clienteId: laura.id });

    const { body } = await consultar(RUTA).expect(200);

    expect(body.data).toMatchObject({ total: 2, pagina: 1, limite: 20 });
    expect(body.data.clientes).toEqual([
      expect.objectContaining({ nombre: 'Ana Ruiz', totalCitas: 0 }),
      {
        id: laura.id,
        nombre: 'Laura Gómez',
        telefono: '+573001112233',
        email: 'laura@example.com',
        tieneCuenta: false,
        totalCitas: 1,
        createdAt: expect.any(String),
      },
    ]);
  });

  it.each([
    ['nombre', 'gómez', 1],
    ['email', 'LAURA@', 1],
    ['teléfono con espacios', '300 111 2233', 1],
    ['texto que no coincide', 'zzz', 0],
  ])('busca por %s', async (_campo, q, total) => {
    const { body } = await consultar(`${RUTA}?q=${encodeURIComponent(q)}`).expect(200);

    expect(body.data.total).toBe(total);
  });

  it('muestra el historial de un cliente, con lo más reciente primero', async () => {
    const pasada = await crearCita({ clienteId: laura.id, enHoras: -48, estado: 'COMPLETADA' });
    const futura = await crearCita({ clienteId: laura.id });
    await crearCita();

    const { body } = await consultar(`${RUTA}/${laura.id}/citas`).expect(200);

    expect(body.data.total).toBe(2);
    expect(body.data.citas.map((cita: { id: string }) => cita.id)).toEqual([futura.id, pasada.id]);
  });

  it('corrige los datos de contacto y permite borrar el email', async () => {
    const { body } = await editar({
      nombre: ' Laura Gómez Díaz ',
      telefono: '3005556677',
      email: null,
    }).expect(200);

    expect(body.data).toMatchObject({
      nombre: 'Laura Gómez Díaz',
      telefono: '+573005556677',
      email: null,
    });
  });

  it('no permite cambiar otros campos, como la cuenta vinculada', async () => {
    const { id: userId } = await prisma.user.create({
      data: { nombre: 'Otro', email: 'otro@example.com', password: 'hash', rol: 'CLIENTE' },
    });

    await editar({ userId }).expect(400);
    await editar({ nombre: 'Laura', userId }).expect(200);

    const cliente = await prisma.cliente.findUniqueOrThrow({ where: { id: laura.id } });
    expect(cliente).toMatchObject({ nombre: 'Laura', userId: null });
  });

  it('rechaza el teléfono de otro cliente, pero acepta el propio', async () => {
    const { body } = await editar({ telefono: '3009998877' }).expect(409);
    expect(body.error).toBe('CLIENTE_TELEFONO_DUPLICADO');

    await editar({ telefono: '+573001112233' }).expect(200);
  });

  it('rechaza datos inválidos y responde 404 si no existe', async () => {
    await editar({ telefono: '123' }).expect(400);
    await editar({ email: 'no-es-email' }).expect(400);
    await consultar(`${RUTA}/no-es-uuid`).expect(400);

    const otro = randomUUID();
    await consultar(`${RUTA}/${otro}`).expect(404);
    await consultar(`${RUTA}/${otro}/citas`).expect(404);
    await editar({ nombre: 'Nadie' }, otro).expect(404);
  });
});
